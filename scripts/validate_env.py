"""Non-destructive environment validator for GenScene.

Checks required and optional environment variables in .env without ever
printing raw secret values or overwriting existing files.
"""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENV_FILE = ROOT / ".env"

REQUIRED_KEYS = [
    "MONGODB_URI",
    "JWT_SECRET",
    "BACKEND_PORT",
    "FRONTEND_PORT",
    "AI_SERVICE_PORT",
    "AI_SERVICE_URL",
    "FRONTEND_URL",
]

AI_KEYS = [
    "GEMINI_API_KEY",
    "GEMINI_MODEL",
    "GROQ_API_KEY",
    "GROQ_CHAT_MODEL",
    "GROQ_WHISPER_MODEL",
    "TTS_PROVIDER",
]

OPTIONAL_KEYS = [
    "GOOGLE_TTS_API_KEY",
    "ELEVENLABS_API_KEY",
    "PIPER_VOICE_MODEL_PATH",
    "PEXELS_API_KEY",
    "UNSPLASH_ACCESS_KEY",
]


def load_env_keys(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        values[k.strip()] = v.strip()
    return values


def mask(value: str) -> str:
    if not value:
        return "<missing>"
    if len(value) <= 6:
        return "***"
    return f"{value[:2]}***{value[-2:]} ({len(value)} chars)"


def main() -> int:
    if not ENV_FILE.exists():
        print("[ERROR] .env file not found. Copy .env.example to .env first.")
        return 1

    env_vals = load_env_keys(ENV_FILE)
    print(f"Checking environment file: {ENV_FILE.name} (secrets masked)\n")

    missing_required = []
    print("=== Required Core Variables ===")
    for k in REQUIRED_KEYS:
        val = env_vals.get(k) or os.getenv(k, "")
        status = "SET" if val else "MISSING"
        print(f"  [{status}] {k} = {mask(val) if 'SECRET' in k or 'URI' in k else (val or '<missing>')}")
        if not val:
            missing_required.append(k)

    print("\n=== AI & Speech Providers ===")
    for k in AI_KEYS:
        val = env_vals.get(k) or os.getenv(k, "")
        status = "SET" if val else "MISSING"
        display = mask(val) if "KEY" in k else (val or "<missing>")
        print(f"  [{status}] {k} = {display}")

    print("\n=== Optional Providers ===")
    for k in OPTIONAL_KEYS:
        val = env_vals.get(k) or os.getenv(k, "")
        status = "SET" if val else "UNCONFIGURED"
        display = mask(val) if "KEY" in k else (val or "<unset>")
        print(f"  [{status}] {k} = {display}")

    if missing_required:
        print(f"\n[FAIL] Missing required variables: {', '.join(missing_required)}")
        return 1

    print("\n[OK] All required core variables are present.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
