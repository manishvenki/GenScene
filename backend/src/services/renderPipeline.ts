import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { promisify } from "util";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderMedia, selectComposition } from "@remotion/renderer";
import { env } from "../config/env";
import { storageDir } from "../config/storage";
import { Export } from "../models/Export";
import { Project } from "../models/Project";
import { IRenderStageTimings, RenderJob } from "../models/RenderJob";
import { Scene } from "../models/Scene";
import { Subtitle } from "../models/Subtitle";
import { aiService } from "./aiServiceClient";
import { generateAmbientMusic } from "./music";
import {
  computeAudioCacheKey,
  computeSceneCacheKey,
  getCachedSceneSegmentPath,
  hasValidCachedScene,
  readAudioCache,
  runWithConcurrency,
  writeAudioCache,
} from "./renderCache";
import { buildCuesFromWords, estimateWordsForText, writeSubtitleFiles } from "./subtitle";
import {
  detectHardwareEncoders,
  detectSystemResources,
  normalizeQualityProfile,
} from "./videoEncoder";

import { getWebsiteAssetCacheDir } from "./assetDownloader";

const execFileAsync = promisify(execFile);

function resolveRenderImageUrl(rawUrl?: string): string {
  if (!rawUrl) return "";
  if (rawUrl.startsWith("/api/websites/assets/")) {
    const filename = path.basename(rawUrl);
    const full = path.join(getWebsiteAssetCacheDir(), filename);
    if (fs.existsSync(full)) {
      const ext = path.extname(filename).toLowerCase();
      const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : "image/jpeg";
      const buf = fs.readFileSync(full);
      if (buf.byteLength <= 4 * 1024 * 1024) {
        return `data:${mime};base64,${buf.toString("base64")}`;
      }
      return `http://127.0.0.1:${env.API_PORT}${rawUrl}`;
    }
  }
  return rawUrl;
}

let cachedBundleUrl: string | null = null;
const cancelledJobs = new Set<string>();

export function cancelRenderJob(jobId: string): void {
  cancelledJobs.add(jobId);
}

export async function getRemotionBundle(): Promise<string> {
  if (cachedBundleUrl && fs.existsSync(cachedBundleUrl)) {
    return cachedBundleUrl;
  }
  const candidates = [
    path.resolve(__dirname, "../remotion/index.ts"),
    path.resolve(__dirname, "../../src/remotion/index.ts"),
    path.resolve(__dirname, "../remotion/index.js"),
  ];
  const entryPoint = candidates.find((p) => fs.existsSync(p));
  if (!entryPoint) {
    throw new Error("Remotion entry point not found.");
  }
  cachedBundleUrl = await bundle({
    entryPoint,
    onProgress: () => {},
  });
  return cachedBundleUrl;
}

export async function runFfprobe(filePath: string): Promise<Record<string, unknown>> {
  const { stdout } = await execFileAsync(
    "ffprobe",
    ["-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", filePath],
    { timeout: 30_000 }
  );
  return JSON.parse(stdout) as Record<string, unknown>;
}

function parseResolution(res: string): { width: number; height: number } {
  const [w, h] = res.split("x").map(Number);
  if (w > 0 && h > 0) return { width: w, height: h };
  return { width: 1920, height: 1080 };
}

function getFileDurationSec(probe: Record<string, unknown>): number {
  const fmt = probe.format as { duration?: string } | undefined;
  return fmt?.duration ? Number(parseFloat(fmt.duration).toFixed(3)) : 0;
}

export async function executeRenderJob(jobId: string): Promise<void> {
  const startedMs = Date.now();
  const stageTimings: IRenderStageTimings = {};
  const cacheStats = { sceneHits: 0, sceneMisses: 0, audioHits: 0, audioMisses: 0 };

  const job = await RenderJob.findById(jobId);
  if (!job) return;

  const project = await Project.findById(job.projectId);
  if (!project) {
    job.status = "failed";
    job.errorMessage = "Project not found.";
    await job.save();
    return;
  }

  let lastProgressPushMs = 0;
  let lastProgressPct = -1;

  const updateJob = async (
    status: typeof job.status,
    progress: number,
    stageMessage: string,
    extra: Record<string, unknown> = {},
    force = true
  ) => {
    if (cancelledJobs.has(jobId)) {
      throw new Error("Render cancelled by user.");
    }
    const now = Date.now();
    if (!force && now - lastProgressPushMs < 2000 && Math.abs(progress - lastProgressPct) < 5) {
      return;
    }
    lastProgressPushMs = now;
    lastProgressPct = progress;
    await RenderJob.findByIdAndUpdate(jobId, { status, progress, stageMessage, ...extra });
  };

  const workDir = path.join(storageDir("renders"), jobId);

  try {
    const tPrepStart = Date.now();
    project.status = "Rendering";
    await project.save();

    const profile = normalizeQualityProfile(job.quality);
    const resources = detectSystemResources();
    const hwEnc = await detectHardwareEncoders();
    const useIncremental = job.incrementalEnabled !== false;

    await updateJob(
      "preparing",
      5,
      `Preparing scenes (${profile.label} profile · concurrency ${resources.recommendedConcurrency})...`,
      {
        startedAt: new Date(),
        encoderUsed: `libx264 (${profile.x264Preset}, CRF ${profile.crf}) / concat stream-copy${hwEnc.hardwareAccelerated ? ` [HW detected: ${hwEnc.preferred}]` : ""}`,
        concurrencyUsed: resources.recommendedConcurrency,
      }
    );

    const scenes = await Scene.find({ projectId: project._id }).sort({ order: 1 });
    if (!scenes.length) {
      throw new Error("Cannot render a project with no scenes. Generate a storyboard first.");
    }

    const audioDir = path.join(storageDir("audio"), project._id.toString());
    const subDir = path.join(storageDir("subtitles"), project._id.toString());
    const exportDir = path.join(storageDir("exports"), project._id.toString());
    fs.mkdirSync(workDir, { recursive: true });
    fs.mkdirSync(audioDir, { recursive: true });
    fs.mkdirSync(subDir, { recursive: true });
    fs.mkdirSync(exportDir, { recursive: true });
    stageTimings.preparingMs = Date.now() - tPrepStart;

    // 1. Bounded parallel TTS narration with content-hash audio cache
    const tNarrStart = Date.now();
    await updateJob("narrating", 12, `Synthesizing & caching narration (${scenes.length} scenes)...`);

    const voiceProvider = project.voiceProvider || env.TTS_PROVIDER;
    const voiceId = project.voiceId || "en-IN-PrabhatNeural";
    const voiceRate = project.voiceRate || 1.0;
    const voicePitch = project.voicePitch || 0;

    let completedAudio = 0;
    const preparedAudio = await runWithConcurrency(scenes, resources.audioConcurrency, async (sc, i) => {
      if (cancelledJobs.has(jobId)) throw new Error("Render cancelled by user.");

      const text = sc.narration.trim();
      let audioPath = sc.audioPath && fs.existsSync(sc.audioPath) ? sc.audioPath : "";
      let audioDur = sc.audioDurationSec || 0;
      let sceneWords = sc.wordTimestamps || [];

      if (text) {
        const audioKey = computeAudioCacheKey({
          text,
          provider: voiceProvider,
          voice: voiceId,
          rate: voiceRate,
          pitch: voicePitch,
        });
        const cached = readAudioCache(audioKey);
        if (cached) {
          audioPath = cached.audioPath;
          audioDur = cached.duration;
          sceneWords = cached.words;
          cacheStats.audioHits++;
        } else if (!audioPath || audioDur <= 0) {
          // Gentle stagger avoids burst WebSocket drops
          if (i > 0) await new Promise((r) => setTimeout(r, 250 * (i % resources.audioConcurrency + 1)));
          const outAudio = path.join(audioDir, `scene-${sc.order}-${Date.now()}.mp3`);
          const ttsRes = await aiService.synthesizeSpeech({
            text,
            outputPath: outAudio,
            provider: voiceProvider,
            voice: voiceId,
            rate: voiceRate,
            pitch: voicePitch,
          });
          const savedCache = writeAudioCache(audioKey, ttsRes.audioPath, ttsRes.duration, ttsRes.words || []);
          audioPath = savedCache.audioPath;
          audioDur = savedCache.duration;
          sceneWords = savedCache.words;
          cacheStats.audioMisses++;
          project.aiUsage.ttsCalls = (project.aiUsage.ttsCalls || 0) + 1;
        } else {
          writeAudioCache(audioKey, audioPath, audioDur, sceneWords);
          cacheStats.audioHits++;
        }
      }

      const paddedDur = Math.max(
        sc.trimEndSec > sc.trimStartSec ? sc.trimEndSec - sc.trimStartSec : 0,
        audioDur > 0 ? audioDur + 0.9 : sc.durationSec,
        4.0
      );
      const finalDur = Number(paddedDur.toFixed(3));
      sc.audioPath = audioPath;
      sc.audioDurationSec = audioDur;
      sc.wordTimestamps = sceneWords;
      sc.durationSec = finalDur;
      await sc.save();

      completedAudio++;
      await updateJob(
        "narrating",
        12 + Math.round((completedAudio / scenes.length) * 16),
        `Prepared narration ${completedAudio}/${scenes.length} (${cacheStats.audioHits} cached)`,
        {},
        false
      );

      return { sc, i, audioPath, audioDur, sceneWords, finalDur };
    });

    // Build per-scene padded WAV clips in parallel (bounded)
    const sceneAudioFiles = await runWithConcurrency(preparedAudio, resources.ffmpegThreads, async (item) => {
      const clipWav = path.join(workDir, `clip-${String(item.i).padStart(3, "0")}.wav`);
      if (item.audioPath && fs.existsSync(item.audioPath)) {
        await execFileAsync(
          "ffmpeg",
          [
            "-y",
            "-threads",
            "1",
            "-i",
            item.audioPath,
            "-af",
            `adelay=300|300,volume=${item.sc.volume ?? 1},apad=whole_dur=${item.finalDur}`,
            "-t",
            String(item.finalDur),
            "-ar",
            "44100",
            "-ac",
            "2",
            clipWav,
          ],
          { timeout: 60_000 }
        );
      } else {
        await execFileAsync(
          "ffmpeg",
          ["-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", String(item.finalDur), clipWav],
          { timeout: 30_000 }
        );
      }
      return clipWav;
    });

    stageTimings.narratingMs = Date.now() - tNarrStart;

    // 2. Build synchronized subtitles (global + per-scene local cues for incremental caching!)
    const tSubStart = Date.now();
    const timelineScenes: Array<{
      sceneData: Record<string, unknown>;
      localCues: Array<{ id: number; start: number; end: number; text: string; words?: Array<{ word: string; start: number; end: number }> }>;
      durationSec: number;
      startSec: number;
    }> = [];
    const allWordTimestamps: Array<{ word: string; start: number; end: number }> = [];
    let cursorSec = 0;

    for (const item of preparedAudio) {
      const { sc, audioDur, sceneWords, finalDur } = item;
      const localWords =
        sceneWords.length > 0
          ? sceneWords.map((w) => ({
              word: w.word,
              start: Number((0.3 + w.start).toFixed(3)),
              end: Number((0.3 + Math.max(w.end, w.start + 0.05)).toFixed(3)),
            }))
          : estimateWordsForText(sc.narration, 0.3, Math.max(1, audioDur || finalDur - 0.8));

      const localCues = buildCuesFromWords(localWords, 9, 58);
      allWordTimestamps.push(
        ...localWords.map((w) => ({
          word: w.word,
          start: Number((cursorSec + w.start).toFixed(3)),
          end: Number((cursorSec + w.end).toFixed(3)),
        }))
      );

      timelineScenes.push({
        sceneData: {
          id: sc._id.toString(),
          order: sc.order,
          title: sc.title,
          subtitle: sc.subtitle,
          layout: sc.layout,
          bullets: sc.bullets,
          narration: sc.narration,
          badge: sc.badge,
          lowerThird: sc.lowerThird,
          logoText: sc.logoText || "GenScene",
          transition: sc.transition,
          animation: sc.animation,
          durationSec: finalDur,
          startSec: Number(cursorSec.toFixed(3)),
          accentColor: sc.accentColor || "",
          backgroundColor: sc.backgroundColor || "",
          textColor: sc.textColor || "",
          chartData: sc.chartData || [],
          processSteps: sc.processSteps || [],
          checklistItems: sc.checklistItems || [],
          warningText: sc.warningText || "",
          imageUrl: resolveRenderImageUrl(sc.imageUrl),
          productMeta: sc.productMeta || undefined,
        },
        localCues,
        durationSec: finalDur,
        startSec: Number(cursorSec.toFixed(3)),
      });
      cursorSec += finalDur;
    }

    const totalDurationSec = Number(cursorSec.toFixed(3));
    const globalCues = buildCuesFromWords(allWordTimestamps, 9, 58);
    const { srtPath, vttPath } = writeSubtitleFiles(subDir, `export-${jobId}`, globalCues);
    await Subtitle.findOneAndUpdate(
      { projectId: project._id },
      {
        ownerId: project.ownerId,
        projectId: project._id,
        language: project.language || "en",
        source: "tts",
        cues: globalCues,
        srtPath,
        vttPath,
      },
      { upsert: true, new: true }
    );
    stageTimings.subtitlesMs = Date.now() - tSubStart;

    // 3. Concatenate narration audio & mix cached royalty-free ambient corporate bed
    const tAudioStart = Date.now();
    await updateJob("composing", 32, "Mixing narration and cached ambient music...");
    const concatListPath = path.join(workDir, "audio_list.txt");
    fs.writeFileSync(
      concatListPath,
      sceneAudioFiles.map((f) => `file '${f.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"),
      "utf-8"
    );
    const narrationWav = path.join(workDir, "narration_full.wav");
    await execFileAsync(
      "ffmpeg",
      ["-y", "-f", "concat", "-safe", "0", "-i", concatListPath, "-c:a", "pcm_s16le", narrationWav],
      { timeout: 120_000 }
    );

    let finalAudioWav = narrationWav;
    if (job.includeMusic && project.musicEnabled) {
      const musicWav = path.join(workDir, "bg_music.wav");
      await generateAmbientMusic(musicWav, totalDurationSec);
      const mixedWav = path.join(workDir, "final_mix.wav");
      const musicVol = project.musicVolume ?? 0.14;
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-threads",
          String(resources.ffmpegThreads),
          "-i",
          narrationWav,
          "-i",
          musicWav,
          "-filter_complex",
          `[1:a]volume=${musicVol}[bg];[0:a][bg]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-16:TP=-1.5:LRA=11[aout]`,
          "-map",
          "[aout]",
          "-ar",
          "44100",
          "-ac",
          "2",
          mixedWav,
        ],
        { timeout: 120_000 }
      );
      finalAudioWav = mixedWav;
    }
    stageTimings.audioMixMs = Date.now() - tAudioStart;

    // 4. Incremental Per-Scene Remotion Rendering (SINGLE reused browser instance + JPEG frames + SHA-256 cache!)
    const tRenderStart = Date.now();
    await updateJob("composing", 38, "Checking scene render cache & bundling Remotion...");
    const serveUrl = await getRemotionBundle();
    const { width, height } = parseResolution(job.resolution || project.resolution);
    const fps = job.fps || project.fps || 24;

    const segmentPaths: string[] = [];
    const scenesToRender: Array<{ idx: number; cacheKey: string; outPath: string; entry: (typeof timelineScenes)[number] }> = [];

    for (let idx = 0; idx < timelineScenes.length; idx++) {
      const entry = timelineScenes[idx];
      const cacheKey = computeSceneCacheKey({
        scene: entry.sceneData,
        cues: entry.localCues as unknown as Array<Record<string, unknown>>,
        sceneIndex: idx,
        totalScenes: timelineScenes.length,
        themeId: project.theme || "midnight-purple",
        width,
        height,
        fps,
        profileId: profile.id,
        crf: profile.crf,
        subtitleStyle: project.subtitleStyle,
        burnSubtitles: job.burnSubtitles,
      });
      const cachedPath = getCachedSceneSegmentPath(cacheKey);
      if (useIncremental && hasValidCachedScene(cacheKey)) {
        cacheStats.sceneHits++;
        segmentPaths.push(cachedPath);
      } else {
        cacheStats.sceneMisses++;
        segmentPaths.push(cachedPath);
        scenesToRender.push({ idx, cacheKey, outPath: cachedPath, entry });
      }
    }

    if (scenesToRender.length > 0) {
      const browser = await openBrowser("chrome");
      try {
        for (let rIdx = 0; rIdx < scenesToRender.length; rIdx++) {
          if (cancelledJobs.has(jobId)) throw new Error("Render cancelled by user.");
          const item = scenesToRender[rIdx];
          const segFrames = Math.max(fps * 2, Math.round(item.entry.durationSec * fps));

          const inputProps = {
            projectTitle: project.title,
            themeId: project.theme || "midnight-purple",
            width,
            height,
            fps,
            durationInFrames: segFrames,
            scenes: [{ ...item.entry.sceneData, startSec: 0 }],
            cues: job.burnSubtitles ? item.entry.localCues : [],
            subtitleStyle: project.subtitleStyle,
            disclaimer: project.disclaimer || "",
            sceneIndexOffset: item.idx,
            totalSceneCount: timelineScenes.length,
          };

          const composition = await selectComposition({
            serveUrl,
            id: "GenSceneVideo",
            inputProps,
            puppeteerInstance: browser,
          });

          const tmpSeg = path.join(workDir, `seg-${String(item.idx).padStart(3, "0")}.mp4`);
          await renderMedia({
            composition: { ...composition, width, height, fps, durationInFrames: segFrames },
            serveUrl,
            codec: "h264",
            outputLocation: tmpSeg,
            inputProps,
            puppeteerInstance: browser,
            concurrency: resources.recommendedConcurrency,
            crf: profile.crf,
            x264Preset: profile.x264Preset,
            imageFormat: profile.imageFormat,
            jpegQuality: profile.imageFormat === "jpeg" ? profile.jpegQuality : undefined,
            onProgress: ({ progress }) => {
              const overallSceneProg = (rIdx + progress) / scenesToRender.length;
              const mapped = 40 + Math.round(overallSceneProg * 45);
              void updateJob(
                "composing",
                Math.min(85, mapped),
                `Rendering scene ${rIdx + 1}/${scenesToRender.length} (${cacheStats.sceneHits} cached) — ${Math.round(progress * 100)}%`,
                {},
                false
              );
            },
          });

          // Move atomically into scene cache after successful render
          fs.copyFileSync(tmpSeg, item.outPath);
        }
      } finally {
        await browser.close({ silent: true });
      }
    }
    stageTimings.renderingMs = Date.now() - tRenderStart;

    // 5. FAST Stream-Copy Concat + Single AAC Audio Mux (eliminates the old double H.264 re-encode!!)
    const tEncStart = Date.now();
    await updateJob("encoding", 88, "Assembling scenes (stream-copy H.264) & muxing AAC audio...");
    const safeTitle =
      project.title.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_|_$/g, "").slice(0, 48) || "genscene_video";
    const finalMp4 = path.join(exportDir, `${safeTitle}-${jobId.slice(-6)}.mp4`);

    const videoListPath = path.join(workDir, "video_list.txt");
    fs.writeFileSync(
      videoListPath,
      segmentPaths.map((f) => `file '${f.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"),
      "utf-8"
    );

    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        videoListPath,
        "-i",
        finalAudioWav,
        "-c:v",
        "copy",
        "-movflags",
        "+faststart",
        "-c:a",
        "aac",
        "-b:a",
        profile.audioBitrate,
        "-shortest",
        finalMp4,
      ],
      { timeout: 120_000 }
    );

    // Extract thumbnail rapidly
    const thumbPath = path.join(exportDir, `${safeTitle}-${jobId.slice(-6)}.jpg`);
    try {
      await execFileAsync(
        "ffmpeg",
        ["-y", "-ss", "1.5", "-i", finalMp4, "-frames:v", "1", "-q:v", "3", thumbPath],
        { timeout: 30_000 }
      );
    } catch {
      // thumbnail optional
    }
    stageTimings.encodingMs = Date.now() - tEncStart;

    // 6. Strict FFprobe Verification BEFORE marking completed
    const tVerifyStart = Date.now();
    await updateJob("verifying", 95, "Verifying MP4 streams with FFprobe...");
    if (!fs.existsSync(finalMp4)) throw new Error("Export MP4 file was not created.");
    const stat = fs.statSync(finalMp4);
    if (stat.size <= 0) throw new Error("Export MP4 file is empty.");

    const probe = await runFfprobe(finalMp4);
    const streams = (probe.streams as Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number }>) || [];
    const videoStream = streams.find((s) => s.codec_type === "video");
    const audioStream = streams.find((s) => s.codec_type === "audio");
    if (!videoStream || videoStream.codec_name !== "h264") {
      throw new Error(`Invalid video stream codec: ${videoStream?.codec_name || "missing"}`);
    }
    if (!audioStream) {
      throw new Error("Expected audio stream is missing in exported MP4.");
    }
    const verifiedDuration = getFileDurationSec(probe);
    if (verifiedDuration < 1) {
      throw new Error("Exported MP4 duration is invalid.");
    }
    stageTimings.verifyingMs = Date.now() - tVerifyStart;
    stageTimings.totalMs = Date.now() - startedMs;

    const renderTimeSec = Number((stageTimings.totalMs / 1000).toFixed(2));
    const ffprobeSummary = {
      videoCodec: videoStream.codec_name,
      audioCodec: audioStream.codec_name,
      width: videoStream.width,
      height: videoStream.height,
      durationSec: verifiedDuration,
      fileSizeBytes: stat.size,
      streamCount: streams.length,
    };

    const exportDoc = await Export.create({
      ownerId: project.ownerId,
      projectId: project._id,
      renderJobId: job._id,
      projectTitle: project.title,
      mp4Path: finalMp4,
      srtPath,
      vttPath,
      thumbnailPath: fs.existsSync(thumbPath) ? thumbPath : "",
      resolution: `${videoStream.width}x${videoStream.height}`,
      aspectRatio: project.aspectRatio,
      fps,
      durationSec: verifiedDuration,
      fileSizeBytes: stat.size,
      videoCodec: videoStream.codec_name,
      audioCodec: audioStream.codec_name,
      verified: true,
      ffprobeSummary,
      status: "completed",
    });

    await RenderJob.findByIdAndUpdate(jobId, {
      status: "completed",
      progress: 100,
      stageMessage: `Completed in ${renderTimeSec}s (${cacheStats.sceneHits}/${scenes.length} scenes cached)`,
      outputPath: finalMp4,
      srtPath,
      vttPath,
      thumbnailPath: exportDoc.thumbnailPath,
      durationSec: verifiedDuration,
      fileSizeBytes: stat.size,
      renderTimeSec,
      stageTimings,
      cacheStats,
      ffprobeSummary,
      completedAt: new Date(),
    });

    project.status = "Completed";
    project.actualDurationSec = verifiedDuration;
    project.renderTimeSec = Number(((project.renderTimeSec || 0) + renderTimeSec).toFixed(2));
    project.thumbnailPath = exportDoc.thumbnailPath || project.thumbnailPath;
    project.lastError = "";
    await project.save();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isCancelled = cancelledJobs.has(jobId) || msg.toLowerCase().includes("cancelled");
    cancelledJobs.delete(jobId);

    await RenderJob.findByIdAndUpdate(jobId, {
      status: isCancelled ? "cancelled" : "failed",
      stageMessage: isCancelled ? "Render cancelled" : "Render failed",
      errorMessage: msg,
      cancelled: isCancelled,
      stageTimings,
      cacheStats,
      completedAt: new Date(),
    });
    project.status = isCancelled ? "Script Ready" : "Failed";
    project.lastError = msg;
    await project.save();
  } finally {
    // Always clean temporary per-job directory (preserves reusable scene-cache!)
    try {
      if (fs.existsSync(workDir)) {
        fs.rmSync(workDir, { recursive: true, force: true });
      }
    } catch {
      // ignore cleanup failures
    }
  }
}
