import os
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")
load_dotenv()


class Settings:
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
    GROQ_CHAT_MODEL: str = os.getenv("GROQ_CHAT_MODEL", "openai/gpt-oss-20b")
    GROQ_WHISPER_MODEL: str = os.getenv("GROQ_WHISPER_MODEL", "whisper-large-v3-turbo")

    WHISPER_MODEL_SIZE: str = os.getenv("WHISPER_MODEL_SIZE", "base")
    WHISPER_DEVICE: str = os.getenv("WHISPER_DEVICE", "cpu")
    WHISPER_COMPUTE_TYPE: str = os.getenv("WHISPER_COMPUTE_TYPE", "int8")

    TTS_PROVIDER: str = os.getenv("TTS_PROVIDER", "edge")
    GOOGLE_TTS_API_KEY: str = os.getenv("GOOGLE_TTS_API_KEY", "") or os.getenv("TTS_API_KEY", "")
    ELEVENLABS_API_KEY: str = os.getenv("ELEVENLABS_API_KEY", "")
    PIPER_VOICE_MODEL_PATH: str = os.getenv("PIPER_VOICE_MODEL_PATH", "./models/en_US-lessac-medium.onnx")

    STORAGE_PATH: Path = (ROOT_DIR / os.getenv("STORAGE_PATH", "./storage")).resolve()

    @property
    def piper_model_resolved(self) -> Path:
        p = Path(self.PIPER_VOICE_MODEL_PATH)
        if p.is_absolute():
            return p
        return (ROOT_DIR / p).resolve()


settings = Settings()
