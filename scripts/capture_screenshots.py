"""Playwright automation to capture genuine screenshots of all 14 GenScene pages.

Uses the locally installed Google Chrome browser (channel='chrome') at 1440x900.
No mock overlays, no dev tools, no exposed secrets.
"""
from __future__ import annotations

import os
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "docs" / "screenshots"
BASE_URL = os.getenv("GENSCENE_WEB_URL", "http://127.0.0.1:5175")

EMAIL = os.getenv("GENSCENE_SCREENSHOT_EMAIL", "e2e-tester@genscene.local")
PASSWORD = os.getenv("GENSCENE_SCREENSHOT_PASSWORD", "GenSceneTest!2026")

PAGES = [
    ("/", "dashboard.png", 2.0),
    ("/create", "create-video.png", 0.8),
    ("/website-to-video", "website-to-video.png", 1.2),
    ("/document-to-video", "document-to-video.png", 1.2),
    ("/ai-generator", "ai-video-generator.png", 0.8),
    ("/presentation-studio", "presentation-studio.png", 0.8),
    ("/sop-studio", "sop-studio.png", 0.8),
    ("/editor", "video-editor.png", 2.0),
    ("/voice-studio", "voice-studio.png", 1.5),
    ("/subtitle-studio", "subtitle-studio.png", 1.5),
    ("/media-library", "media-library.png", 1.0),
    ("/projects", "projects.png", 1.2),
    ("/exports", "export-center.png", 1.8),
    ("/settings", "settings.png", 1.8),
]


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        page = context.new_page()

        # Login screen screenshot (clean unauthenticated state)
        page.goto(f"{BASE_URL}/auth", wait_until="networkidle", timeout=30000)
        time.sleep(1.0)
        page.screenshot(path=str(OUT_DIR / "auth.png"), full_page=False)
        print("[OK] Captured auth.png")

        # Sign in via the real UI form
        page.fill('input[type="email"]', EMAIL)
        page.fill('input[type="password"]', PASSWORD)
        page.click('button[type="submit"]')
        page.wait_for_url(f"{BASE_URL}/", timeout=20000)
        page.wait_for_load_state("networkidle")
        time.sleep(2.0)

        for route, filename, wait_s in PAGES:
            page.goto(f"{BASE_URL}{route}", wait_until="networkidle", timeout=30000)
            time.sleep(wait_s)
            out_path = OUT_DIR / filename
            page.screenshot(path=str(out_path), full_page=False)
            size_kb = out_path.stat().st_size / 1024
            print(f"[OK] Captured {filename} ({size_kb:.1f} KB)")

        browser.close()
    print(f"\nAll screenshots saved to {OUT_DIR}")


if __name__ == "__main__":
    main()
