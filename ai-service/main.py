"""GenScene Python FastAPI AI & Document Processing Service."""
from __future__ import annotations

from pathlib import Path
from typing import Any
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from config import settings
from services.document_extractor import extract_document
from services.gemini_service import AIProviderError, generate_with_gemini
from services.groq_service import generate_with_groq, transcribe_with_groq
from services.whisper_service import is_whisper_available, transcribe_local
from services.tts_service import list_voices, synthesize_speech
from services.browser_extractor import extract_website_with_browser

app = FastAPI(title="GenScene AI Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ExtractRequest(BaseModel):
    filePath: str


class GenerateRequest(BaseModel):
    prompt: str
    systemInstruction: str | None = None
    expectJson: bool = False
    model: str | None = None
    temperature: float = 0.4
    maxTokens: int = 4096


class SynthesizeRequest(BaseModel):
    text: str
    outputPath: str
    provider: str = "edge"
    voice: str = "en-IN-PrabhatNeural"
    rate: float = Field(default=1.0, ge=0.5, le=2.0)
    pitch: int = Field(default=0, ge=-20, le=20)


class TranscribeRequest(BaseModel):
    audioPath: str
    language: str | None = None
    model: str | None = None


class BrowserExtractRequest(BaseModel):
    url: str
    timeoutMs: int = Field(default=30000, ge=5000, le=60000)
    maxScrolls: int = Field(default=4, ge=1, le=8)
    clickLoadMore: bool = True
    captureScreenshot: bool = False
    screenshotName: str | None = None


def _ensure_in_storage(file_path: str) -> Path:
    resolved = Path(file_path).resolve()
    storage_root = settings.STORAGE_PATH.resolve()
    samples_root = (storage_root.parent / "samples").resolve()
    if str(resolved).startswith(str(storage_root)) or str(resolved).startswith(str(samples_root)):
        return resolved
    raise HTTPException(status_code=403, detail="Access outside allowed storage paths is forbidden.")


@app.get("/health")
async def health() -> dict[str, Any]:
    voice_info = list_voices()
    return {
        "status": "ok",
        "service": "genscene-ai-service",
        "geminiConfigured": bool(settings.GEMINI_API_KEY),
        "geminiModel": settings.GEMINI_MODEL,
        "groqConfigured": bool(settings.GROQ_API_KEY),
        "groqChatModel": settings.GROQ_CHAT_MODEL,
        "groqWhisperModel": settings.GROQ_WHISPER_MODEL,
        "fasterWhisperAvailable": is_whisper_available(),
        "ttsProviders": voice_info["providers"],
    }


@app.post("/documents/extract")
async def api_extract_document(req: ExtractRequest) -> dict[str, Any]:
    safe_path = _ensure_in_storage(req.filePath)
    try:
        return extract_document(safe_path)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Extraction failed: {e}")


@app.post("/ai/gemini/generate")
async def api_gemini_generate(req: GenerateRequest) -> dict[str, Any]:
    try:
        return await generate_with_gemini(
            prompt=req.prompt,
            system_instruction=req.systemInstruction,
            expect_json=req.expectJson,
            model=req.model,
            temperature=req.temperature,
            max_output_tokens=req.maxTokens,
        )
    except AIProviderError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e))


@app.post("/ai/groq/generate")
async def api_groq_generate(req: GenerateRequest) -> dict[str, Any]:
    try:
        return await generate_with_groq(
            prompt=req.prompt,
            system_instruction=req.systemInstruction,
            expect_json=req.expectJson,
            model=req.model,
            temperature=req.temperature,
            max_tokens=req.maxTokens,
        )
    except AIProviderError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e))


@app.get("/tts/voices")
async def api_tts_voices() -> dict[str, Any]:
    return list_voices()


@app.post("/tts/synthesize")
async def api_tts_synthesize(req: SynthesizeRequest) -> dict[str, Any]:
    safe_out = _ensure_in_storage(req.outputPath)
    try:
        return await synthesize_speech(
            text=req.text,
            output_path=safe_out,
            provider=req.provider,
            voice=req.voice,
            rate=req.rate,
            pitch=req.pitch,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"TTS synthesis failed: {e}")


@app.post("/transcribe/groq")
async def api_transcribe_groq(req: TranscribeRequest) -> dict[str, Any]:
    safe_audio = _ensure_in_storage(req.audioPath)
    try:
        return await transcribe_with_groq(safe_audio, language=req.language, model=req.model)
    except AIProviderError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e))
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.post("/transcribe/whisper")
async def api_transcribe_whisper(req: TranscribeRequest) -> dict[str, Any]:
    safe_audio = _ensure_in_storage(req.audioPath)
    try:
        return transcribe_local(safe_audio, language=req.language, model_size=req.model)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Whisper transcription failed: {e}")


@app.post("/websites/extract-browser")
async def api_extract_website_browser(req: BrowserExtractRequest) -> dict[str, Any]:
    try:
        return await extract_website_with_browser(
            url=req.url,
            timeout_ms=req.timeoutMs,
            max_scrolls=req.maxScrolls,
            click_load_more=req.clickLoadMore,
            capture_screenshot=req.captureScreenshot,
            screenshot_name=req.screenshotName,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Browser extraction failed ({type(e).__name__}): {e}")
