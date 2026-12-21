import asyncio
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "ai-service"))
from services.tts_service import synthesize_speech, _sanitize_tts_text
from services.whisper_service import is_whisper_available


async def main():
    assert is_whisper_available() is True, "faster_whisper should be available"
    print("[OK] faster_whisper available: True")
    assert "\u2014" not in _sanitize_tts_text("Welcome — Project63")
    with tempfile.TemporaryDirectory() as td:
        for voice in ["en-IN-PrabhatNeural", "en-GB-SoniaNeural", "en-US-AndrewNeural"]:
            out = Path(td) / f"{voice}.mp3"
            res = await synthesize_speech(
                "Welcome to Project63 — Build. Automate. Transform.",
                out,
                provider="edge",
                voice=voice,
            )
            assert out.exists() and out.stat().st_size > 1000
            print(f"[OK] requested={voice} used={res['voice']} dur={res['duration']}s words={len(res['words'])}")


if __name__ == "__main__":
    asyncio.run(main())
