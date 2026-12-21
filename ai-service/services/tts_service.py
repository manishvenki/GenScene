"""Modular Text-to-Speech service supporting Edge Neural TTS, Piper local ONNX, Google Cloud TTS, and ElevenLabs.

Never claims a voice or provider is available unless it is genuinely installed/configured.
"""
from __future__ import annotations

import asyncio
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any
import httpx
from config import settings


EDGE_VOICES: list[dict[str, Any]] = [
    {"id": "en-IN-NeerjaNeural", "provider": "edge", "name": "Neerja (Indian English)", "gender": "Female", "accent": "Indian", "language": "en-IN", "style": "Professional Corporate"},
    {"id": "en-IN-PrabhatNeural", "provider": "edge", "name": "Prabhat (Indian English)", "gender": "Male", "accent": "Indian", "language": "en-IN", "style": "Narrator"},
    {"id": "en-US-AndrewNeural", "provider": "edge", "name": "Andrew (US English)", "gender": "Male", "accent": "American", "language": "en-US", "style": "Professional Corporate"},
    {"id": "en-US-AriaNeural", "provider": "edge", "name": "Aria (US English)", "gender": "Female", "accent": "American", "language": "en-US", "style": "Conversational"},
    {"id": "en-US-GuyNeural", "provider": "edge", "name": "Guy (US English)", "gender": "Male", "accent": "American", "language": "en-US", "style": "Narrator"},
    {"id": "en-US-EmmaNeural", "provider": "edge", "name": "Emma (US English)", "gender": "Female", "accent": "American", "language": "en-US", "style": "Educational"},
    {"id": "en-GB-SoniaNeural", "provider": "edge", "name": "Sonia (UK English)", "gender": "Female", "accent": "British", "language": "en-GB", "style": "Calm Instructional"},
    {"id": "en-GB-RyanNeural", "provider": "edge", "name": "Ryan (UK English)", "gender": "Male", "accent": "British", "language": "en-GB", "style": "Professional Corporate"},
    {"id": "en-AU-NatashaNeural", "provider": "edge", "name": "Natasha (Australian)", "gender": "Female", "accent": "Australian", "language": "en-AU", "style": "Conversational"},
    {"id": "hi-IN-SwaraNeural", "provider": "edge", "name": "Swara (Hindi)", "gender": "Female", "accent": "Indian", "language": "hi-IN", "style": "Narrator"},
    {"id": "ta-IN-PallaviNeural", "provider": "edge", "name": "Pallavi (Tamil)", "gender": "Female", "accent": "Indian", "language": "ta-IN", "style": "Educational"},
]


def _edge_available() -> bool:
    try:
        import edge_tts  # noqa: F401
        return True
    except ImportError:
        return False


def _piper_available() -> tuple[bool, str]:
    model_path = settings.piper_model_resolved
    has_bin = shutil.which("piper") is not None
    has_py = False
    try:
        import piper  # noqa: F401
        has_py = True
    except ImportError:
        pass
    if not model_path.exists():
        return False, f"Piper ONNX model not found at {model_path.name}"
    if not (has_bin or has_py):
        return False, "Piper executable/package not installed"
    return True, "Ready"


def list_voices() -> dict[str, Any]:
    edge_ok = _edge_available()
    piper_ok, piper_reason = _piper_available()
    google_ok = bool(settings.GOOGLE_TTS_API_KEY)
    eleven_ok = bool(settings.ELEVENLABS_API_KEY)

    providers = [
        {"id": "edge", "name": "Neural Edge TTS (Online)", "available": edge_ok, "reason": "Ready" if edge_ok else "edge-tts not installed"},
        {"id": "piper", "name": "Piper Local ONNX", "available": piper_ok, "reason": piper_reason},
        {"id": "google", "name": "Google Cloud TTS", "available": google_ok, "reason": "Configured" if google_ok else "GOOGLE_TTS_API_KEY not set"},
        {"id": "elevenlabs", "name": "ElevenLabs", "available": eleven_ok, "reason": "Configured" if eleven_ok else "ELEVENLABS_API_KEY not set"},
    ]

    voices: list[dict[str, Any]] = []
    if edge_ok:
        voices.extend(EDGE_VOICES)
    if piper_ok:
        voices.append({
            "id": "piper-en-us-lessac-medium",
            "provider": "piper",
            "name": "Lessac Medium (Local Offline)",
            "gender": "Female",
            "accent": "American",
            "language": "en-US",
            "style": "Calm Instructional",
        })
    if google_ok:
        voices.extend([
            {"id": "en-US-Studio-O", "provider": "google", "name": "Google Studio O", "gender": "Female", "accent": "American", "language": "en-US", "style": "Professional Corporate"},
            {"id": "en-IN-Neural2-B", "provider": "google", "name": "Google Neural2 B (India)", "gender": "Male", "accent": "Indian", "language": "en-IN", "style": "Narrator"},
        ])
    if eleven_ok:
        voices.extend([
            {"id": "21m00Tcm4TlvDq8ikWAM", "provider": "elevenlabs", "name": "Rachel (ElevenLabs)", "gender": "Female", "accent": "American", "language": "en-US", "style": "Narrator"},
            {"id": "pNInz6obpgDQGcFmaJgB", "provider": "elevenlabs", "name": "Adam (ElevenLabs)", "gender": "Male", "accent": "American", "language": "en-US", "style": "Professional Corporate"},
        ])

    return {"providers": providers, "voices": voices}


def get_audio_duration(file_path: Path) -> float:
    try:
        res = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(file_path)],
            capture_output=True, text=True, timeout=15,
        )
        if res.returncode == 0 and res.stdout.strip():
            return round(float(res.stdout.strip()), 3)
    except Exception:
        pass
    return 0.0


def _estimate_words(text: str, duration: float) -> list[dict[str, Any]]:
    tokens = [t for t in text.split() if t.strip()]
    if not tokens or duration <= 0:
        return []
    weights = [max(1, len(t)) for t in tokens]
    total_w = sum(weights)
    cursor = 0.0
    out = []
    for tok, w in zip(tokens, weights):
        slice_d = (w / total_w) * duration
        out.append({"word": tok, "start": round(cursor, 3), "end": round(cursor + slice_d, 3)})
        cursor += slice_d
    return out


def _sanitize_tts_text(text: str) -> str:
    cleaned = text.replace("\u2014", ", ").replace("\u2013", ", ").replace("\u2018", "'").replace("\u2019", "'")
    cleaned = cleaned.replace("\u201c", '"').replace("\u201d", '"').replace("\u00a0", " ")
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\u200b-\u200d\ufeff]", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


EDGE_FALLBACK_VOICES = [
    "en-US-AndrewNeural",
    "en-US-AriaNeural",
    "en-IN-NeerjaNeural",
    "en-IN-PrabhatNeural",
    "en-GB-SoniaNeural",
]


async def _edge_stream_once(text: str, voice: str, rate_str: str, pitch_str: str) -> tuple[bytes, list[dict[str, Any]]]:
    import edge_tts

    comm = edge_tts.Communicate(text, voice=voice, rate=rate_str, pitch=pitch_str)
    words: list[dict[str, Any]] = []
    audio_chunks = bytearray()
    async for chunk in comm.stream():
        ctype = chunk.get("type")
        if ctype == "audio":
            audio_chunks.extend(chunk["data"])
        elif ctype == "WordBoundary":
            start_s = chunk["offset"] / 10_000_000.0
            dur_s = chunk["duration"] / 10_000_000.0
            words.append({
                "word": chunk.get("text", ""),
                "start": round(start_s, 3),
                "end": round(start_s + dur_s, 3),
            })
    if not audio_chunks:
        raise RuntimeError("No audio bytes received from Edge TTS.")
    return bytes(audio_chunks), words


async def synthesize_speech(
    text: str,
    output_path: str | Path,
    provider: str = "edge",
    voice: str = "en-IN-PrabhatNeural",
    rate: float = 1.0,
    pitch: int = 0,
) -> dict[str, Any]:
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    clean_text = _sanitize_tts_text(text)
    if not clean_text:
        raise ValueError("Narration text cannot be empty.")

    if provider == "edge":
        rate_pct = int(round((rate - 1.0) * 100))
        rate_str = f"{rate_pct:+d}%"
        pitch_str = f"{pitch:+d}Hz"

        # Try requested voice first with retries/backoff, then fallback neural voices of English
        # so transient WebSocket close 1006 errors don't abort an entire video render.
        voice_queue = [voice]
        if voice.startswith("en-"):
            for fb in EDGE_FALLBACK_VOICES:
                if fb != voice:
                    voice_queue.append(fb)

        last_err: Exception | None = None
        used_voice = voice
        audio_bytes = b""
        words: list[dict[str, Any]] = []

        for v_idx, candidate_voice in enumerate(voice_queue[:4]):
            attempts = 3 if v_idx == 0 else 1
            for attempt in range(attempts):
                try:
                    audio_bytes, words = await _edge_stream_once(clean_text, candidate_voice, rate_str, pitch_str)
                    used_voice = candidate_voice
                    break
                except Exception as exc:
                    last_err = exc
                    wait_s = 1.0 * (attempt + 1)
                    await asyncio.sleep(wait_s)
            if audio_bytes:
                break

        if not audio_bytes:
            # Final fallback: try default rate/pitch on primary voice
            try:
                audio_bytes, words = await _edge_stream_once(clean_text, "en-US-AriaNeural", "+0%", "+0Hz")
                used_voice = "en-US-AriaNeural"
            except Exception as exc:
                last_err = exc

        if not audio_bytes:
            raise RuntimeError(f"Edge TTS failed after retries and fallbacks: {last_err}")

        out.write_bytes(audio_bytes)
        duration = get_audio_duration(out)
        if not words and duration > 0:
            words = _estimate_words(clean_text, duration)
        return {
            "provider": "edge",
            "voice": used_voice,
            "audioPath": str(out),
            "duration": duration,
            "words": words,
        }

    if provider == "piper":
        ok, reason = _piper_available()
        if not ok:
            raise RuntimeError(f"Piper TTS unavailable: {reason}")
        wav_out = out.with_suffix(".wav")
        proc = subprocess.run(
            ["piper", "--model", str(settings.piper_model_resolved), "--output_file", str(wav_out)],
            input=clean_text, text=True, capture_output=True, timeout=60,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"Piper synthesis failed: {proc.stderr[:300]}")
        duration = get_audio_duration(wav_out)
        return {
            "provider": "piper",
            "voice": voice,
            "audioPath": str(wav_out),
            "duration": duration,
            "words": _estimate_words(clean_text, duration),
        }

    if provider == "elevenlabs":
        if not settings.ELEVENLABS_API_KEY:
            raise RuntimeError("ELEVENLABS_API_KEY is not configured.")
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                f"https://api.elevenlabs.io/v1/text-to-speech/{voice}",
                headers={"xi-api-key": settings.ELEVENLABS_API_KEY, "Content-Type": "application/json"},
                json={"text": clean_text, "model_id": "eleven_multilingual_v2"},
            )
        if resp.status_code >= 400:
            raise RuntimeError(f"ElevenLabs error ({resp.status_code}): {resp.text[:300]}")
        out.write_bytes(resp.content)
        duration = get_audio_duration(out)
        return {
            "provider": "elevenlabs",
            "voice": voice,
            "audioPath": str(out),
            "duration": duration,
            "words": _estimate_words(clean_text, duration),
        }

    if provider == "google":
        if not settings.GOOGLE_TTS_API_KEY:
            raise RuntimeError("GOOGLE_TTS_API_KEY is not configured.")
        import base64
        lang_code = "-".join(voice.split("-")[:2]) if "-" in voice else "en-US"
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                "https://texttospeech.googleapis.com/v1/text:synthesize",
                params={"key": settings.GOOGLE_TTS_API_KEY},
                json={
                    "input": {"text": clean_text},
                    "voice": {"languageCode": lang_code, "name": voice},
                    "audioConfig": {"audioEncoding": "MP3", "speakingRate": rate, "pitch": float(pitch)},
                },
            )
        if resp.status_code >= 400:
            raise RuntimeError(f"Google TTS error ({resp.status_code}): {resp.text[:300]}")
        out.write_bytes(base64.b64decode(resp.json()["audioContent"]))
        duration = get_audio_duration(out)
        return {
            "provider": "google",
            "voice": voice,
            "audioPath": str(out),
            "duration": duration,
            "words": _estimate_words(clean_text, duration),
        }

    raise ValueError(f"Unsupported TTS provider: {provider}")
