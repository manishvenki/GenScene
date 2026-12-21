import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

/**
 * Generates an original, royalty-free corporate ambient instrumental WAV track
 * using FFmpeg sine/chord synthesis so videos always have safe background music
 * without any copyrighted audio.
 */
export async function generateAmbientMusic(outputPath: string, durationSec: number): Promise<string> {
  const dir = path.dirname(outputPath);
  fs.mkdirSync(dir, { recursive: true });
  const dur = Math.max(5, Math.ceil(durationSec + 2));

  // Warm corporate pad chord (C major 9 ambient frequencies: C3, G3, B3, D4, E4)
  // with gentle slow tremolo, low-pass filter, and smooth fade in/out.
  const expr = [
    "0.16*sin(2*PI*130.81*t)",
    "0.12*sin(2*PI*196.00*t)*(0.85+0.15*sin(2*PI*0.18*t))",
    "0.09*sin(2*PI*246.94*t)*(0.80+0.20*sin(2*PI*0.12*t))",
    "0.08*sin(2*PI*293.66*t)*(0.75+0.25*sin(2*PI*0.09*t))",
    "0.06*sin(2*PI*329.63*t)*(0.80+0.20*cos(2*PI*0.15*t))",
  ].join("+");

  const fadeOutStart = Math.max(0.5, dur - 2.5);
  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `aevalsrc='${expr}':s=44100:d=${dur}`,
      "-af",
      `lowpass=f=900,aecho=0.8:0.7:60|120:0.25|0.15,afade=t=in:st=0:d=1.8,afade=t=out:st=${fadeOutStart.toFixed(2)}:d=2.5,volume=0.55`,
      "-ac",
      "2",
      "-ar",
      "44100",
      outputPath,
    ],
    { timeout: 60_000 }
  );
  return outputPath;
}
