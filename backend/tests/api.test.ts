import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { isPrivateIp, validatePublicUrl } from "../src/middleware/security";
import { buildCuesFromWords, formatSrtTime, formatVttTime, generateSrt, generateVtt } from "../src/services/subtitle";
import { safeResolveStoragePath } from "../src/config/storage";

const execFileAsync = promisify(execFile);

test("SSRF guard blocks private/loopback IPs and localhost", async () => {
  assert.equal(isPrivateIp("127.0.0.1"), true);
  assert.equal(isPrivateIp("10.0.0.5"), true);
  assert.equal(isPrivateIp("192.168.1.10"), true);
  assert.equal(isPrivateIp("172.16.0.1"), true);
  assert.equal(isPrivateIp("169.254.169.254"), true);
  assert.equal(isPrivateIp("::1"), true);
  assert.equal(isPrivateIp("8.8.8.8"), false);

  await assert.rejects(() => validatePublicUrl("http://localhost:8000/health"));
  await assert.rejects(() => validatePublicUrl("http://127.0.0.1/admin"));
  await assert.rejects(() => validatePublicUrl("http://169.254.169.254/latest/meta-data"));
  await assert.rejects(() => validatePublicUrl("file:///etc/passwd"));
});

test("Storage path guard prevents traversal outside STORAGE_ROOT", () => {
  assert.throws(() => safeResolveStoragePath("../../Windows/System32/drivers/etc/hosts"));
  const safe = safeResolveStoragePath("exports/test.mp4");
  assert.ok(safe.endsWith(path.join("exports", "test.mp4")));
});

test("Subtitle SRT and VTT formatting and cue chunking", () => {
  assert.equal(formatSrtTime(65.432), "00:01:05,432");
  assert.equal(formatVttTime(65.432), "00:01:05.432");

  const words = [
    { word: "Introducing", start: 0.0, end: 0.6 },
    { word: "Project63", start: 0.6, end: 1.2 },
    { word: "technology", start: 1.2, end: 1.8 },
    { word: "platform.", start: 1.8, end: 2.3 },
  ];
  const cues = buildCuesFromWords(words, 9, 60);
  assert.equal(cues.length, 1);
  assert.equal(cues[0].text, "Introducing Project63 technology platform.");

  const srt = generateSrt(cues);
  assert.match(srt, /00:00:00,000 --> 00:00:02,300/);
  const vtt = generateVtt(cues);
  assert.ok(vtt.startsWith("WEBVTT"));
});

test("FFmpeg and FFprobe binaries are available", async () => {
  const { stdout: ff } = await execFileAsync("ffmpeg", ["-version"]);
  assert.match(ff, /ffmpeg version/i);
  const { stdout: fp } = await execFileAsync("ffprobe", ["-version"]);
  assert.match(fp, /ffprobe version/i);
});

test("Sample datasets exist if generated", () => {
  const samplesDir = path.resolve(__dirname, "../../samples");
  const p63 = path.join(samplesDir, "project63_company_dataset.xlsx");
  if (fs.existsSync(p63)) {
    assert.ok(fs.statSync(p63).size > 1000);
  }
});
