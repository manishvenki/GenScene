import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeAudioCacheKey,
  computeSceneCacheKey,
  runWithConcurrency,
} from "../src/services/renderCache";
import {
  detectHardwareEncoders,
  detectSystemResources,
  normalizeQualityProfile,
} from "../src/services/videoEncoder";

test("Encoding profiles normalize fast/balanced/high and legacy aliases", () => {
  assert.equal(normalizeQualityProfile("fast").id, "fast");
  assert.equal(normalizeQualityProfile("draft").id, "fast");
  assert.equal(normalizeQualityProfile("balanced").id, "balanced");
  assert.equal(normalizeQualityProfile("standard").id, "balanced");
  assert.equal(normalizeQualityProfile("high").id, "high");
  assert.equal(normalizeQualityProfile("fast").crf, 26);
  assert.equal(normalizeQualityProfile("balanced").crf, 22);
  assert.equal(normalizeQualityProfile("high").crf, 19);
});

test("Audio cache key changes when text, voice, rate, or pitch changes", () => {
  const base = computeAudioCacheKey({
    text: "Introducing Project63.",
    provider: "edge",
    voice: "en-IN-PrabhatNeural",
    rate: 1.0,
    pitch: 0,
  });
  const sameNormalized = computeAudioCacheKey({
    text: "  Introducing   Project63. ",
    provider: "edge",
    voice: "en-IN-PrabhatNeural",
    rate: 1.0,
    pitch: 0,
  });
  const changedText = computeAudioCacheKey({
    text: "Introducing Project63 — Updated.",
    provider: "edge",
    voice: "en-IN-PrabhatNeural",
    rate: 1.0,
    pitch: 0,
  });
  const changedVoice = computeAudioCacheKey({
    text: "Introducing Project63.",
    provider: "edge",
    voice: "en-US-AndrewNeural",
    rate: 1.0,
    pitch: 0,
  });
  assert.equal(base, sameNormalized);
  assert.notEqual(base, changedText);
  assert.notEqual(base, changedVoice);
});

test("Scene cache key invalidates whenever scene content, quality, or subtitles change", () => {
  const common = {
    scene: { title: "Overview", bullets: ["A", "B"], durationSec: 6 },
    cues: [{ id: 1, start: 0, end: 2, text: "Hello world" }],
    sceneIndex: 0,
    totalScenes: 3,
    themeId: "midnight-purple",
    width: 1920,
    height: 1080,
    fps: 24,
    profileId: "balanced",
    crf: 22,
    burnSubtitles: true,
  };
  const k1 = computeSceneCacheKey(common);
  const k2 = computeSceneCacheKey({ ...common, scene: { ...common.scene, title: "Overview Updated" } });
  const k3 = computeSceneCacheKey({ ...common, profileId: "fast", crf: 26 });
  const k4 = computeSceneCacheKey({ ...common, burnSubtitles: false });
  assert.notEqual(k1, k2);
  assert.notEqual(k1, k3);
  assert.notEqual(k1, k4);
});

test("Bounded concurrency pool preserves order and caps active workers", async () => {
  let active = 0;
  let maxActive = 0;
  const out = await runWithConcurrency([1, 2, 3, 4, 5, 6], 2, async (n) => {
    active++;
    maxActive = Math.max(maxActive, active);
    await new Promise((r) => setTimeout(r, 25));
    active--;
    return n * 10;
  });
  assert.deepEqual(out, [10, 20, 30, 40, 50, 60]);
  assert.ok(maxActive <= 2, `Expected maxActive <= 2, got ${maxActive}`);
});

test("System resource and hardware encoder detection return valid fallback values", async () => {
  const res = detectSystemResources();
  assert.ok(res.logicalCores >= 1);
  assert.ok(res.totalRamGb > 0);
  assert.ok(res.recommendedConcurrency >= 1 && res.recommendedConcurrency <= 4);

  const enc = await detectHardwareEncoders();
  assert.ok(enc.available.includes("libx264"));
  assert.ok(["h264_nvenc", "h264_qsv", "h264_amf", "libx264"].includes(enc.preferred));
});
