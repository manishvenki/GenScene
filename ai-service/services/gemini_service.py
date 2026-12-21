"""Google Gemini API adapter with timeouts, retries, and strict error reporting."""
from __future__ import annotations

import asyncio
import json
import re
from typing import Any
import httpx
from config import settings


class AIProviderError(Exception):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.status_code = status_code


def _extract_json_block(text: str) -> Any:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"(\{[\s\S]*\}|\[[\s\S]*\])", cleaned)
        if match:
            return json.loads(match.group(1))
        raise


async def generate_with_gemini(
    prompt: str,
    system_instruction: str | None = None,
    expect_json: bool = False,
    model: str | None = None,
    api_key: str | None = None,
    temperature: float = 0.4,
    max_output_tokens: int = 4096,
) -> dict[str, Any]:
    key = api_key or settings.GEMINI_API_KEY
    if not key:
        raise AIProviderError("GEMINI_API_KEY is not configured.", status_code=503)
    target_model = model or settings.GEMINI_MODEL
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{target_model}:generateContent"

    body: dict[str, Any] = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": max_output_tokens,
        },
    }
    if expect_json:
        body["generationConfig"]["responseMimeType"] = "application/json"
    if system_instruction:
        body["systemInstruction"] = {"parts": [{"text": system_instruction}]}

    last_err: Exception | None = None
    for attempt in range(3):
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                resp = await client.post(
                    url,
                    params={"key": key},
                    json=body,
                    headers={"Content-Type": "application/json"},
                )
            if resp.status_code == 429 and attempt < 2:
                await asyncio.sleep(2 ** attempt)
                continue
            if resp.status_code >= 400:
                detail = resp.text[:400]
                raise AIProviderError(f"Gemini API error ({resp.status_code}): {detail}", status_code=resp.status_code)

            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                raise AIProviderError("Gemini returned no candidates.")
            text = "".join(p.get("text", "") for p in candidates[0].get("content", {}).get("parts", []))
            usage = data.get("usageMetadata", {})
            parsed = _extract_json_block(text) if expect_json else None
            return {
                "provider": "gemini",
                "model": target_model,
                "text": text,
                "json": parsed,
                "usage": {
                    "promptTokens": usage.get("promptTokenCount", 0),
                    "completionTokens": usage.get("candidatesTokenCount", 0),
                    "totalTokens": usage.get("totalTokenCount", 0),
                },
            }
        except AIProviderError:
            raise
        except Exception as e:
            last_err = e
            if attempt < 2:
                await asyncio.sleep(1.5 * (attempt + 1))
                continue
            raise AIProviderError(f"Gemini request failed: {e}") from e

    raise AIProviderError(f"Gemini request failed: {last_err}")
