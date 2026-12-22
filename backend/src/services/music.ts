import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { promisify } from "util";
import { storageDir } from "../config/storage";

const execFileAsync = promisify(execFile);

const MASTER_LOOP_DURATION_SEC = 45;

/**
 * Synthesizes a reusable royalty-free corporate ambient music master WAV ONCE
 * and caches it under storage/audio/music-cache/ so subsequent renders finish
 * music preparation in < 0.2s instead of evaluating aevalsrc for every sample.
 */
async function ensureMasterAmbientBed(): Promise<string> {
  const cacheDir = path.join(storageDir("audio"), "music-cache");
  fs.mkdirSync(cacheDir, { recursive: true });
  const masterPath = path.join(cacheDir, `corporate-ambient-${MASTER_LOOP_DURATION_SEC}s.wav`);
  if (fs.existsSync(masterPath) && fs.statSync(masterPath).size > 100_000) {
    return masterPath;
  }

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
      "-y",
      "-f",
      "lavfi",
      "-i",
      `aevalsrc='${expr}':s=44100:d=${MASTER_LOOP_DURATION_SEC}`,
      "-af",
      "lowpass=f=900,aecho=0.8:0.7:60|120:0.25|0.15,volume=0.55",
      "-ac",
      "2",
      "-ar",
      "44100",
      masterPath,
    ],
    { timeout: 60_000 }
  );
  return masterPath;
}

export async function generateAmbientMusic(outputPath: string, durationSec: number): Promise<string> {
  const dir = path.dirname(outputPath);
  fs.mkdirSync(dir, { recursive: true });
  const dur = Math.max(4, Math.ceil(durationSec + 1));
  const fadeOutStart = Math.max(0.5, dur - 2.2);
  const master = await ensureMasterAmbientBed();

  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-stream_loop",
      "-1",
      "-i",
      master,
      "-t",
      String(dur),
      "-af",
      `afade=t=in:st=0:d=1.5,afade=t=out:st=${fadeOutStart.toFixed(2)}:d=2.2`,
      "-ac",
      "2",
      "-ar",
      "44100",
      outputPath,
    ],
    { timeout: 30_000 }
  );
  return outputPath;
}
