"""Groq API adapter for fast inference and Whisper transcription."""
from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Any
import httpx
from config import settings
from services.gemini_service import AIProviderError, _extract_json_block


async def generate_with_groq(
    prompt: str,
    system_instruction: str | None = None,
    expect_json: bool = False,
    model: str | None = None,
    api_key: str | None = None,
    temperature: float = 0.3,
    max_tokens: int = 2048,
) -> dict[str, Any]:
    key = api_key or settings.GROQ_API_KEY
    if not key:
        raise AIProviderError("GROQ_API_KEY is not configured.", status_code=503)
    target_model = model or settings.GROQ_CHAT_MODEL
    messages = []
    if system_instruction:
        messages.append({"role": "system", "content": system_instruction})
    messages.append({"role": "user", "content": prompt})

    body: dict[str, Any] = {
        "model": target_model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    if expect_json:
        body["response_format"] = {"type": "json_object"}

    for attempt in range(3):
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                resp = await client.post(
                    "https://api.groq.com/openai/v1/chat/completions",
                    json=body,
                    headers={
                        "Authorization": f"Bearer {key}",
                        "Content-Type": "application/json",
                        "User-Agent": "GenScene/1.0",
                    },
                )
            if resp.status_code in (429, 500, 502, 503, 504):
                try:
                    err_json = resp.json()
                    err_msg = str(err_json.get("error", {}).get("message", "")).strip()
                except Exception:
                    err_msg = ""
                if attempt < 2:
                    await asyncio.sleep(1.5 * (2 ** attempt))
                    continue
                raise AIProviderError(
                    err_msg or "Groq AI is temporarily busy. Please try again in a moment.",
                    status_code=resp.status_code,
                )
            if resp.status_code >= 400:
                try:
                    err_json = resp.json()
                    detail = str(err_json.get("error", {}).get("message", "")) or resp.text[:300]
                except Exception:
                    detail = resp.text[:300]
                raise AIProviderError(f"Groq API error ({resp.status_code}): {detail}", status_code=resp.status_code)

            data = resp.json()
            choice = (data.get("choices") or [{}])[0]
            msg = choice.get("message", {})
            text = msg.get("content") or msg.get("reasoning") or ""
            usage = data.get("usage", {})
            parsed = _extract_json_block(text) if expect_json and msg.get("content") else None
            return {
                "provider": "groq",
                "model": target_model,
                "text": text,
                "json": parsed,
                "usage": {
                    "promptTokens": usage.get("prompt_tokens", 0),
                    "completionTokens": usage.get("completion_tokens", 0),
                    "totalTokens": usage.get("total_tokens", 0),
                },
            }
        except AIProviderError:
            raise
        except Exception as e:
            if attempt < 2:
                await asyncio.sleep(1.5 * (attempt + 1))
                continue
            raise AIProviderError(f"Groq request failed: {e}") from e

    raise AIProviderError("Groq request failed after retries.")


async def transcribe_with_groq(
    audio_path: str | Path,
    language: str | None = None,
    model: str | None = None,
    api_key: str | None = None,
) -> dict[str, Any]:
    key = api_key or settings.GROQ_API_KEY
    if not key:
        raise AIProviderError("GROQ_API_KEY is not configured.", status_code=503)
    path = Path(audio_path)
    if not path.exists():
        raise FileNotFoundError(f"Audio file not found: {path.name}")

    target_model = model or settings.GROQ_WHISPER_MODEL
    data_fields: list[tuple[str, str]] = [
        ("model", target_model),
        ("response_format", "verbose_json"),
        ("timestamp_granularities[]", "word"),
        ("timestamp_granularities[]", "segment"),
    ]
    if language and language != "auto":
        data_fields.append(("language", language))

    mime = "audio/mpeg" if path.suffix.lower() == ".mp3" else "audio/wav"
    with path.open("rb") as f:
        files = {"file": (path.name, f.read(), mime)}

    async with httpx.AsyncClient(timeout=120.0) as client:
        resp = await client.post(
            "https://api.groq.com/openai/v1/audio/transcriptions",
            headers={"Authorization": f"Bearer {key}", "User-Agent": "GenScene/1.0"},
            data=data_fields,
            files=files,
        )
    if resp.status_code >= 400:
        raise AIProviderError(f"Groq Whisper error ({resp.status_code}): {resp.text[:400]}", status_code=resp.status_code)

    payload = resp.json()
    segments = [
        {
            "id": i,
            "start": round(float(s.get("start", 0)), 3),
            "end": round(float(s.get("end", 0)), 3),
            "text": s.get("text", "").strip(),
        }
        for i, s in enumerate(payload.get("segments", []))
    ]
    words = [
        {
            "word": w.get("word", "").strip(),
            "start": round(float(w.get("start", 0)), 3),
            "end": round(float(w.get("end", 0)), 3),
        }
        for w in payload.get("words", [])
        if w.get("word", "").strip()
    ]
    return {
        "provider": "groq-whisper",
        "model": target_model,
        "language": payload.get("language", language or "en"),
        "duration": round(float(payload.get("duration", 0)), 3),
        "text": payload.get("text", "").strip(),
        "segments": segments,
        "words": words,
    }
