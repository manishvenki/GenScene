"""Local Faster-Whisper speech recognition service with word timestamps."""
from __future__ import annotations

from pathlib import Path
from typing import Any
from config import settings

_whisper_model = None
_whisper_model_name = None


def is_whisper_available() -> bool:
    try:
        import faster_whisper  # noqa: F401
        return True
    except ImportError:
        return False


def _get_model(model_size: str | None = None):
    global _whisper_model, _whisper_model_name
    from faster_whisper import WhisperModel

    size = model_size or settings.WHISPER_MODEL_SIZE
    if _whisper_model is None or _whisper_model_name != size:
        _whisper_model = WhisperModel(
            size,
            device=settings.WHISPER_DEVICE,
            compute_type=settings.WHISPER_COMPUTE_TYPE,
        )
        _whisper_model_name = size
    return _whisper_model


def transcribe_local(
    audio_path: str | Path,
    language: str | None = None,
    model_size: str | None = None,
) -> dict[str, Any]:
    path = Path(audio_path)
    if not path.exists():
        raise FileNotFoundError(f"Audio file not found: {path.name}")
    model = _get_model(model_size)
    segments_gen, info = model.transcribe(
        str(path),
        language=None if (not language or language == "auto") else language,
        word_timestamps=True,
        vad_filter=True,
    )
    segments = []
    words = []
    texts = []
    for idx, seg in enumerate(segments_gen):
        text = seg.text.strip()
        texts.append(text)
        seg_words = []
        for w in (seg.words or []):
            word_obj = {
                "word": w.word.strip(),
                "start": round(float(w.start), 3),
                "end": round(float(w.end), 3),
            }
            if word_obj["word"]:
                words.append(word_obj)
                seg_words.append(word_obj)
        segments.append({
            "id": idx,
            "start": round(float(seg.start), 3),
            "end": round(float(seg.end), 3),
            "text": text,
            "words": seg_words,
        })

    return {
        "provider": "faster-whisper",
        "model": model_size or settings.WHISPER_MODEL_SIZE,
        "language": info.language,
        "duration": round(float(info.duration), 3),
        "text": " ".join(texts).strip(),
        "segments": segments,
        "words": words,
    }
