/**
 * Repeatable GenScene Rendering Performance Benchmark.
 * Compares:
 *   1. Baseline (monolithic PNG + uncached aevalsrc music + double H.264 re-encode)
 *   2. Optimized Cold (reused browser + JPEG + cached music + -c:v copy concat, Balanced & Fast)
 *   3. Optimized Incremental (2 scenes cached, 1 scene edited & re-rendered + -c:v copy concat)
 *
 * Uses identical 3-scene 1920x1080 24fps Project63 test scenes and verifies every MP4 with FFprobe.
 */
import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { promisify } from "util";
import { openBrowser, renderMedia, selectComposition } from "@remotion/renderer";
import { generateAmbientMusic } from "../src/services/music";
import {
  computeSceneCacheKey,
  getCachedSceneSegmentPath,
  hasValidCachedScene,
} from "../src/services/renderCache";
import { getRemotionBundle, runFfprobe } from "../src/services/renderPipeline";
import { detectHardwareEncoders, detectSystemResources, ENCODING_PROFILES } from "../src/services/videoEncoder";

const execFileAsync = promisify(execFile);

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 24;
const SCENE_DUR = 4; // 3 scenes * 4s = 12s (288 frames at 1080p 24fps)

const BASE_SCENES = [
  {
    id: "bench-1",
    order: 1,
    title: "Introducing Project63",
    subtitle: "Technology That Moves Businesses Forward",
    layout: "cover",
    bullets: ["Custom Software", "Cloud & DevOps", "AI & Data"],
    narration: "Introducing Project63. Build. Automate. Transform.",
    badge: "OVERVIEW",
    logoText: "Project63",
    transition: "fade",
    animation: "fade-up",
    durationSec: SCENE_DUR,
    startSec: 0,
  },
  {
    id: "bench-2",
    order: 2,
    title: "Core Service Portfolio",
    subtitle: "Illustrative technology capabilities",
    layout: "cards",
    bullets: [
      "Custom Software Development",
      "Cloud Infrastructure & DevOps",
      "AI & Data Solutions",
      "Application Support",
    ],
    narration: "Project63 spans software engineering, cloud automation, and data solutions.",
    badge: "SERVICES",
    logoText: "Project63",
    transition: "fade",
    animation: "fade-up",
    durationSec: SCENE_DUR,
    startSec: SCENE_DUR,
  },
  {
    id: "bench-3",
    order: 3,
    title: "Build. Automate. Transform.",
    subtitle: "Structured engineering for modern businesses",
    layout: "closing",
    bullets: ["Discovery", "Architecture", "Delivery"],
    narration: "Partner with Project63 to build reliable digital platforms.",
    badge: "CLOSING",
    logoText: "Project63",
    transition: "fade",
    animation: "fade-up",
    durationSec: SCENE_DUR,
    startSec: SCENE_DUR * 2,
  },
];

async function generateOldUncachedMusic(outPath: string, dur: number) {
  const expr = [
    "0.16*sin(2*PI*130.81*t)",
    "0.12*sin(2*PI*196.00*t)*(0.85+0.15*sin(2*PI*0.18*t))",
    "0.09*sin(2*PI*246.94*t)*(0.80+0.20*sin(2*PI*0.12*t))",
    "0.08*sin(2*PI*293.66*t)*(0.75+0.25*sin(2*PI*0.09*t))",
    "0.06*sin(2*PI*329.63*t)*(0.80+0.20*cos(2*PI*0.15*t))",
  ].join("+");
  await execFileAsync(
    "ffmpeg",
    [
      "-y", "-f", "lavfi", "-i", `aevalsrc='${expr}':s=44100:d=${dur}`,
      "-af", `lowpass=f=900,aecho=0.8:0.7:60|120:0.25|0.15,afade=t=in:st=0:d=1.5,afade=t=out:st=${dur - 2}:d=2,volume=0.55`,
      "-ac", "2", "-ar", "44100", outPath,
    ],
    { timeout: 60_000 }
  );
}

async function runBenchmark() {
  const resources = detectSystemResources();
  const encoders = await detectHardwareEncoders(true);
  console.log("=== HARDWARE ===");
  console.log(JSON.stringify({ resources, encoders }, null, 2));

  const workDir = path.resolve(__dirname, "../../storage/renders/bench-run");
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(workDir, { recursive: true });

  const serveUrl = await getRemotionBundle();
  const totalSec = SCENE_DUR * BASE_SCENES.length;
  const totalFrames = totalSec * FPS;

  // --- 1. BASELINE (Previous pipeline: PNG frames + uncached aevalsrc + double H.264 re-encode) ---
  console.log("\n[1/4] Running BASELINE (monolithic PNG + uncached music + double H.264)...");
  const bStart = Date.now();
  const bMusicStart = Date.now();
  const bMusicWav = path.join(workDir, "baseline_music.wav");
  await generateOldUncachedMusic(bMusicWav, totalSec);
  const bMusicMs = Date.now() - bMusicStart;

  const bRenderStart = Date.now();
  const bProps = {
    projectTitle: "Project63 Benchmark",
    themeId: "midnight-purple",
    width: WIDTH,
    height: HEIGHT,
    fps: FPS,
    durationInFrames: totalFrames,
    scenes: BASE_SCENES,
    cues: [{ id: 1, start: 0.3, end: 3.5, text: "Introducing Project63. Build. Automate. Transform." }],
  };
  const bComp = await selectComposition({ serveUrl, id: "GenSceneVideo", inputProps: bProps });
  const bSilent = path.join(workDir, "baseline_silent.mp4");
  await renderMedia({
    composition: { ...bComp, width: WIDTH, height: HEIGHT, fps: FPS, durationInFrames: totalFrames },
    serveUrl,
    codec: "h264",
    outputLocation: bSilent,
    inputProps: bProps,
    crf: 22,
    imageFormat: "png",
  });
  const bRenderMs = Date.now() - bRenderStart;

  const bMuxStart = Date.now();
  const bFinal = path.join(workDir, "baseline_final.mp4");
  await execFileAsync("ffmpeg", [
    "-y", "-i", bSilent, "-i", bMusicWav,
    "-c:v", "libx264", "-preset", "medium", "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", "-c:a", "aac", "-b:a", "192k", "-shortest", bFinal,
  ]);
  const bMuxMs = Date.now() - bMuxStart;
  const bTotalMs = Date.now() - bStart;
  const bSize = fs.statSync(bFinal).size;
  const bProbe = await runFfprobe(bFinal);

  // --- Helper for optimized runs ---
  async function runOptimized(label: string, profileId: "balanced" | "fast", scenes: typeof BASE_SCENES) {
    const profile = ENCODING_PROFILES[profileId];
    const tStart = Date.now();
    const tMusicStart = Date.now();
    const musicWav = path.join(workDir, `${label}_music.wav`);
    await generateAmbientMusic(musicWav, totalSec);
    const musicMs = Date.now() - tMusicStart;

    const tRenderStart = Date.now();
    let hits = 0;
    let misses = 0;
    const segPaths: string[] = [];
    const toRender: Array<{ idx: number; out: string; scene: (typeof BASE_SCENES)[number] }> = [];

    for (let idx = 0; idx < scenes.length; idx++) {
      const sc = scenes[idx];
      const cues = idx === 0 ? [{ id: 1, start: 0.3, end: 3.5, text: "Introducing Project63. Build. Automate. Transform." }] : [];
      const key = computeSceneCacheKey({
        scene: sc as unknown as Record<string, unknown>,
        cues: cues as unknown as Array<Record<string, unknown>>,
        sceneIndex: idx,
        totalScenes: scenes.length,
        themeId: "midnight-purple",
        width: WIDTH,
        height: HEIGHT,
        fps: FPS,
        profileId: profile.id,
        crf: profile.crf,
        burnSubtitles: true,
        cacheVersion: "bench-v1",
      });
      const cached = getCachedSceneSegmentPath(key);
      segPaths.push(cached);
      if (hasValidCachedScene(key)) {
        hits++;
      } else {
        misses++;
        toRender.push({ idx, out: cached, scene: sc });
      }
    }

    if (toRender.length) {
      const browser = await openBrowser("chrome");
      try {
        for (const item of toRender) {
          const segFrames = item.scene.durationSec * FPS;
          const cues = item.idx === 0 ? [{ id: 1, start: 0.3, end: 3.5, text: "Introducing Project63. Build. Automate. Transform." }] : [];
          const inputProps = {
            projectTitle: "Project63 Benchmark",
            themeId: "midnight-purple",
            width: WIDTH,
            height: HEIGHT,
            fps: FPS,
            durationInFrames: segFrames,
            scenes: [{ ...item.scene, startSec: 0 }],
            cues,
            sceneIndexOffset: item.idx,
            totalSceneCount: scenes.length,
          };
          const comp = await selectComposition({ serveUrl, id: "GenSceneVideo", inputProps, puppeteerInstance: browser });
          const tmp = path.join(workDir, `${label}_seg_${item.idx}.mp4`);
          await renderMedia({
            composition: { ...comp, width: WIDTH, height: HEIGHT, fps: FPS, durationInFrames: segFrames },
            serveUrl,
            codec: "h264",
            outputLocation: tmp,
            inputProps,
            puppeteerInstance: browser,
            concurrency: resources.recommendedConcurrency,
            crf: profile.crf,
            x264Preset: profile.x264Preset,
            imageFormat: profile.imageFormat,
            jpegQuality: profile.imageFormat === "jpeg" ? profile.jpegQuality : undefined,
          });
          fs.copyFileSync(tmp, item.out);
        }
      } finally {
        await browser.close({ silent: true });
      }
    }
    const renderMs = Date.now() - tRenderStart;

    const tMuxStart = Date.now();
    const listPath = path.join(workDir, `${label}_list.txt`);
    fs.writeFileSync(listPath, segPaths.map((f) => `file '${f.replace(/\\/g, "/")}'`).join("\n"), "utf-8");
    const finalMp4 = path.join(workDir, `${label}_final.mp4`);
    await execFileAsync("ffmpeg", [
      "-y", "-f", "concat", "-safe", "0", "-i", listPath, "-i", musicWav,
      "-c:v", "copy", "-movflags", "+faststart", "-c:a", "aac", "-b:a", profile.audioBitrate, "-shortest", finalMp4,
    ]);
    const muxMs = Date.now() - tMuxStart;
    const totalMs = Date.now() - tStart;
    const size = fs.statSync(finalMp4).size;
    const probe = await runFfprobe(finalMp4);

    return { label, musicMs, renderMs, muxMs, totalMs, hits, misses, size, probe };
  }

  console.log("[2/4] Running OPTIMIZED BALANCED (Cold, reused browser + JPEG + cached music + stream-copy)...");
  const optBalCold = await runOptimized("opt_balanced_cold", "balanced", BASE_SCENES);

  console.log("[3/4] Running OPTIMIZED BALANCED INCREMENTAL (1 scene edited, 2 cached)...");
  const editedScenes = BASE_SCENES.map((s, i) =>
    i === 1 ? { ...s, title: "Core Service Portfolio (Updated)", badge: "UPDATED" } : s
  );
  const optBalInc = await runOptimized("opt_balanced_inc", "balanced", editedScenes);

  console.log("[4/4] Running OPTIMIZED FAST (Cold, veryfast CRF 26 + JPEG 80 + stream-copy)...");
  const optFastCold = await runOptimized("opt_fast_cold", "fast", BASE_SCENES);

  const report = {
    hardware: { resources, encoders },
    clip: { width: WIDTH, height: HEIGHT, fps: FPS, durationSec: totalSec, frames: totalFrames },
    baseline: {
      musicMs: bMusicMs,
      renderMs: bRenderMs,
      muxMs: bMuxMs,
      totalMs: bTotalMs,
      sizeBytes: bSize,
      streams: (bProbe.streams as Array<Record<string, unknown>>).map((s) => `${s.codec_type}:${s.codec_name} ${s.width || ""}x${s.height || ""}`),
    },
    optimizedBalancedCold: {
      ...optBalCold,
      streams: (optBalCold.probe.streams as Array<Record<string, unknown>>).map((s) => `${s.codec_type}:${s.codec_name} ${s.width || ""}x${s.height || ""}`),
      probe: undefined,
    },
    optimizedBalancedIncremental: {
      ...optBalInc,
      streams: (optBalInc.probe.streams as Array<Record<string, unknown>>).map((s) => `${s.codec_type}:${s.codec_name} ${s.width || ""}x${s.height || ""}`),
      probe: undefined,
    },
    optimizedFastCold: {
      ...optFastCold,
      streams: (optFastCold.probe.streams as Array<Record<string, unknown>>).map((s) => `${s.codec_type}:${s.codec_name} ${s.width || ""}x${s.height || ""}`),
      probe: undefined,
    },
  };

  console.log("\n=== BENCHMARK RESULTS ===");
  console.log(JSON.stringify(report, null, 2));

  fs.rmSync(workDir, { recursive: true, force: true });
}

runBenchmark().catch((err) => {
  console.error("Benchmark failed:", err);
  process.exit(1);
});
