import fs from "fs";
import path from "path";
import { ISubtitleCue } from "../models/Subtitle";

export function formatSrtTime(seconds: number): string {
  const s = Math.max(0, seconds);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)},${pad(Math.min(ms, 999), 3)}`;
}

export function formatVttTime(seconds: number): string {
  return formatSrtTime(seconds).replace(",", ".");
}

export function generateSrt(cues: ISubtitleCue[]): string {
  return cues
    .map((cue, idx) => `${idx + 1}\n${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}\n${cue.text.trim()}\n`)
    .join("\n");
}

export function generateVtt(cues: ISubtitleCue[]): string {
  const body = cues
    .map((cue) => `${formatVttTime(cue.start)} --> ${formatVttTime(cue.end)}\n${cue.text.trim()}\n`)
    .join("\n");
  return `WEBVTT\n\n${body}`;
}

export function writeSubtitleFiles(
  baseDir: string,
  baseName: string,
  cues: ISubtitleCue[]
): { srtPath: string; vttPath: string } {
  fs.mkdirSync(baseDir, { recursive: true });
  const srtPath = path.join(baseDir, `${baseName}.srt`);
  const vttPath = path.join(baseDir, `${baseName}.vtt`);
  fs.writeFileSync(srtPath, generateSrt(cues), "utf-8");
  fs.writeFileSync(vttPath, generateVtt(cues), "utf-8");
  return { srtPath, vttPath };
}

/**
 * Splits a list of word timestamps into clean, readable subtitle cues (max ~9 words per line/cue).
 */
export function buildCuesFromWords(
  words: Array<{ word: string; start: number; end: number }>,
  maxWordsPerCue = 9,
  maxCharsPerCue = 60,
  startId = 1
): ISubtitleCue[] {
  const cues: ISubtitleCue[] = [];
  let bucket: Array<{ word: string; start: number; end: number }> = [];
  let charCount = 0;

  const flush = () => {
    if (!bucket.length) return;
    cues.push({
      id: startId + cues.length,
      start: Number(bucket[0].start.toFixed(3)),
      end: Number(bucket[bucket.length - 1].end.toFixed(3)),
      text: bucket.map((w) => w.word).join(" "),
      words: bucket,
    });
    bucket = [];
    charCount = 0;
  };

  for (const w of words) {
    if (!w.word.trim()) continue;
    const nextLen = charCount + w.word.length + (bucket.length ? 1 : 0);
    if (bucket.length > 0 && (bucket.length >= maxWordsPerCue || nextLen > maxCharsPerCue)) {
      flush();
    }
    bucket.push(w);
    charCount = nextLen;
    if (/[.!?]$/.test(w.word) && bucket.length >= 4) {
      flush();
    }
  }
  flush();
  return cues;
}

export function estimateWordsForText(
  text: string,
  startOffsetSec: number,
  durationSec: number
): Array<{ word: string; start: number; end: number }> {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (!tokens.length || durationSec <= 0) return [];
  const weights = tokens.map((t) => Math.max(1, t.length));
  const total = weights.reduce((a, b) => a + b, 0);
  let cursor = startOffsetSec;
  return tokens.map((word, i) => {
    const slice = (weights[i] / total) * durationSec;
    const item = { word, start: Number(cursor.toFixed(3)), end: Number((cursor + slice).toFixed(3)) };
    cursor += slice;
    return item;
  });
}
