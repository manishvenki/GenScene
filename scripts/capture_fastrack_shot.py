from pathlib import Path
import time
from playwright.sync_api import sync_playwright

OUT = Path(r"d:\NBH Assessment\GenScene\docs\screenshots\website-to-video.png")
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    page = b.new_page(viewport={"width": 1440, "height": 900})
    page.goto("http://127.0.0.1:5175/auth", wait_until="networkidle")
    page.fill('input[type="email"]', "e2e-tester@genscene.local")
    page.fill('input[type="password"]', "GenSceneTest!2026")
    page.click('button[type="submit"]')
    page.wait_for_url("http://127.0.0.1:5175/", timeout=15000)
    page.goto("http://127.0.0.1:5175/website-to-video", wait_until="networkidle")
    time.sleep(1.5)
    btn = page.locator("button", has_text="Fastrack").first
    if btn.count() > 0:
        btn.click()
        time.sleep(2.0)
    page.screenshot(path=str(OUT), full_page=True)
    b.close()
print("Captured Fastrack Website Intelligence screenshot:", OUT.stat().st_size, "bytes")
