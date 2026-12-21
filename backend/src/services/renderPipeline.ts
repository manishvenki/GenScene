import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { promisify } from "util";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { env } from "../config/env";
import { storageDir } from "../config/storage";
import { Export } from "../models/Export";
import { Project } from "../models/Project";
import { RenderJob } from "../models/RenderJob";
import { Scene } from "../models/Scene";
import { Subtitle } from "../models/Subtitle";
import { aiService } from "./aiServiceClient";
import { generateAmbientMusic } from "./music";
import { buildCuesFromWords, estimateWordsForText, writeSubtitleFiles } from "./subtitle";

const execFileAsync = promisify(execFile);

let cachedBundleUrl: string | null = null;
const cancelledJobs = new Set<string>();

export function cancelRenderJob(jobId: string): void {
  cancelledJobs.add(jobId);
}

async function getRemotionBundle(): Promise<string> {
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
    [
      "-v",
      "quiet",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      filePath,
    ],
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
  const job = await RenderJob.findById(jobId);
  if (!job) return;

  const project = await Project.findById(job.projectId);
  if (!project) {
    job.status = "failed";
    job.errorMessage = "Project not found.";
    await job.save();
    return;
  }

  const updateJob = async (
    status: typeof job.status,
    progress: number,
    stageMessage: string,
    extra: Record<string, unknown> = {}
  ) => {
    if (cancelledJobs.has(jobId)) {
      throw new Error("Render cancelled by user.");
    }
    await RenderJob.findByIdAndUpdate(jobId, { status, progress, stageMessage, ...extra });
  };

  try {
    project.status = "Rendering";
    await project.save();
    await updateJob("preparing", 5, "Validating storyboard and preparing scenes...", { startedAt: new Date() });

    const scenes = await Scene.find({ projectId: project._id }).sort({ order: 1 });
    if (!scenes.length) {
      throw new Error("Cannot render a project with no scenes. Generate a storyboard first.");
    }

    const workDir = path.join(storageDir("renders"), jobId);
    const audioDir = path.join(storageDir("audio"), project._id.toString());
    const subDir = path.join(storageDir("subtitles"), project._id.toString());
    const exportDir = path.join(storageDir("exports"), project._id.toString());
    fs.mkdirSync(workDir, { recursive: true });
    fs.mkdirSync(audioDir, { recursive: true });
    fs.mkdirSync(subDir, { recursive: true });
    fs.mkdirSync(exportDir, { recursive: true });

    // 1. Generate narration per scene (reuse existing audio if already synthesized for unchanged text? Always verify file exists)
    await updateJob("narrating", 15, "Synthesizing scene narration...");
    const sceneAudioFiles: string[] = [];
    const timelineScenes: Array<Record<string, unknown>> = [];
    const allWordTimestamps: Array<{ word: string; start: number; end: number }> = [];
    let cursorSec = 0;

    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i];
      if (cancelledJobs.has(jobId)) throw new Error("Render cancelled by user.");

      let audioPath = sc.audioPath && fs.existsSync(sc.audioPath) ? sc.audioPath : "";
      let audioDur = sc.audioDurationSec || 0;
      let sceneWords = sc.wordTimestamps || [];

      if (sc.narration.trim() && (!audioPath || audioDur <= 0)) {
        const outAudio = path.join(audioDir, `scene-${sc.order}-${Date.now()}.mp3`);
        const ttsRes = await aiService.synthesizeSpeech({
          text: sc.narration,
          outputPath: outAudio,
          provider: project.voiceProvider || env.TTS_PROVIDER,
          voice: project.voiceId || "en-IN-PrabhatNeural",
          rate: project.voiceRate || 1.0,
          pitch: project.voicePitch || 0,
        });
        audioPath = ttsRes.audioPath;
        audioDur = ttsRes.duration;
        sceneWords = ttsRes.words || [];
        sc.audioPath = audioPath;
        sc.audioDurationSec = audioDur;
        sc.wordTimestamps = sceneWords;
        project.aiUsage.ttsCalls = (project.aiUsage.ttsCalls || 0) + 1;
        // Brief pause between consecutive TTS requests to reduce rate-limiting / 1006 drops
        await new Promise((r) => setTimeout(r, 350));
      }

      // Scene duration adapts smoothly to narration length + small breathing pad
      const paddedDur = Math.max(
        sc.trimEndSec > sc.trimStartSec ? sc.trimEndSec - sc.trimStartSec : 0,
        audioDur > 0 ? audioDur + 0.9 : sc.durationSec,
        4.0
      );
      const finalDur = Number(paddedDur.toFixed(3));
      sc.durationSec = finalDur;
      await sc.save();

      // Build padded per-scene WAV clip (exact finalDur) so FFmpeg concat matches Remotion frames to the millisecond!
      const clipWav = path.join(workDir, `clip-${String(i).padStart(3, "0")}.wav`);
      if (audioPath && fs.existsSync(audioPath)) {
        await execFileAsync(
          "ffmpeg",
          [
            "-y",
            "-i",
            audioPath,
            "-af",
            `adelay=300|300,volume=${sc.volume ?? 1},apad=whole_dur=${finalDur}`,
            "-t",
            String(finalDur),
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
          ["-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", String(finalDur), clipWav],
          { timeout: 30_000 }
        );
      }
      sceneAudioFiles.push(clipWav);

      // Offset word timestamps by 0.3s delay + cursorSec
      const offsetWords =
        sceneWords.length > 0
          ? sceneWords.map((w) => ({
              word: w.word,
              start: Number((cursorSec + 0.3 + w.start).toFixed(3)),
              end: Number((cursorSec + 0.3 + Math.max(w.end, w.start + 0.05)).toFixed(3)),
            }))
          : estimateWordsForText(sc.narration, cursorSec + 0.3, Math.max(1, audioDur || finalDur - 0.8));

      allWordTimestamps.push(...offsetWords);

      timelineScenes.push({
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
      });

      cursorSec += finalDur;
      const pct = 15 + Math.round(((i + 1) / scenes.length) * 20);
      await updateJob("narrating", pct, `Prepared scene ${i + 1} of ${scenes.length} audio & timing`);
    }

    const totalDurationSec = Number(cursorSec.toFixed(3));

    // 2. Build synchronized subtitles (SRT + VTT + DB record)
    const cues = buildCuesFromWords(allWordTimestamps, 9, 58);
    const { srtPath, vttPath } = writeSubtitleFiles(subDir, `export-${jobId}`, cues);
    await Subtitle.findOneAndUpdate(
      { projectId: project._id },
      {
        ownerId: project.ownerId,
        projectId: project._id,
        language: project.language || "en",
        source: "tts",
        cues,
        srtPath,
        vttPath,
      },
      { upsert: true, new: true }
    );

    // 3. Concatenate narration audio clips into one seamless WAV
    await updateJob("composing", 40, "Mixing narration and background music...");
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

    // 4. Render visual video via Remotion!
    await updateJob("composing", 48, "Bundling Remotion video composition...");
    const serveUrl = await getRemotionBundle();
    const { width, height } = parseResolution(job.resolution || project.resolution);
    const fps = job.fps || project.fps || 30;
    const totalFrames = Math.max(fps * 2, Math.ceil(totalDurationSec * fps));

    const inputProps = {
      projectTitle: project.title,
      themeId: project.theme || "midnight-purple",
      width,
      height,
      fps,
      durationInFrames: totalFrames,
      scenes: timelineScenes,
      cues: job.burnSubtitles ? cues : [],
      subtitleStyle: project.subtitleStyle,
      disclaimer: project.disclaimer || "",
    };

    const composition = await selectComposition({
      serveUrl,
      id: "GenSceneVideo",
      inputProps,
    });

    const silentVideoPath = path.join(workDir, "video_silent.mp4");
    const crf = job.quality === "high" ? 18 : job.quality === "draft" ? 28 : 22;

    await renderMedia({
      composition: { ...composition, width, height, fps, durationInFrames: totalFrames },
      serveUrl,
      codec: "h264",
      outputLocation: silentVideoPath,
      inputProps,
      crf,
      onProgress: async ({ progress }) => {
        const mapped = 50 + Math.round(progress * 35);
        await RenderJob.findByIdAndUpdate(jobId, {
          status: "composing",
          progress: Math.min(85, mapped),
          stageMessage: `Rendering video frames (${Math.round(progress * 100)}%)...`,
        });
      },
    });

    // 5. Mux Remotion H.264 video + AAC final audio mix via FFmpeg
    await updateJob("encoding", 88, "Encoding final MP4 (H.264 + AAC)...");
    const safeTitle = project.title.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_|_$/g, "").slice(0, 48) || "genscene_video";
    const finalMp4 = path.join(exportDir, `${safeTitle}-${jobId.slice(-6)}.mp4`);

    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i",
        silentVideoPath,
        "-i",
        finalAudioWav,
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-shortest",
        finalMp4,
      ],
      { timeout: 180_000 }
    );

    // 6. Generate thumbnail image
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

    // 7. Strict verification via FFprobe BEFORE marking completed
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

    const renderTimeSec = Number(((Date.now() - startedMs) / 1000).toFixed(2));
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
      stageMessage: "Completed and verified with FFprobe",
      outputPath: finalMp4,
      srtPath,
      vttPath,
      thumbnailPath: exportDoc.thumbnailPath,
      durationSec: verifiedDuration,
      fileSizeBytes: stat.size,
      renderTimeSec,
      ffprobeSummary,
      completedAt: new Date(),
    });

    project.status = "Completed";
    project.actualDurationSec = verifiedDuration;
    project.renderTimeSec = Number(((project.renderTimeSec || 0) + renderTimeSec).toFixed(2));
    project.thumbnailPath = exportDoc.thumbnailPath || project.thumbnailPath;
    project.lastError = "";
    await project.save();

    // Clean up large temp wavs
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup failures
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isCancelled = cancelledJobs.has(jobId) || msg.toLowerCase().includes("cancelled");
    cancelledJobs.delete(jobId);

    await RenderJob.findByIdAndUpdate(jobId, {
      status: isCancelled ? "cancelled" : "failed",
      stageMessage: isCancelled ? "Render cancelled" : "Render failed",
      errorMessage: msg,
      cancelled: isCancelled,
      completedAt: new Date(),
    });
    project.status = isCancelled ? "Script Ready" : "Failed";
    project.lastError = msg;
    await project.save();
  }
}
