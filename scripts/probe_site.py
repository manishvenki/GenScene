"""Quick live probe of a public URL via Playwright to observe real DOM/JSON-LD structure."""
import json
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else "https://www.fastrack.in/shop/accessories?lang=en_IN"

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    ctx = browser.new_context(
        viewport={"width": 1440, "height": 900},
        user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        locale="en-IN",
    )
    page = ctx.new_page()
    try:
        resp = page.goto(url, wait_until="domcontentloaded", timeout=30000)
        print("HTTP_STATUS:", resp.status if resp else None)
        page.wait_for_timeout(4000)
        # Progressive scroll to trigger lazy-loading
        for y in (600, 1400, 2400):
            page.evaluate(f"window.scrollTo(0, {y})")
            page.wait_for_timeout(700)
        info = page.evaluate("""() => {
            const title = document.title;
            const bodyText = (document.body.innerText || '').slice(0, 1500);
            const jsonLd = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(s => {
                try { return JSON.parse(s.textContent); } catch { return null; }
            }).filter(Boolean);
            const imgs = Array.from(document.querySelectorAll('img')).map(i => ({
                src: i.currentSrc || i.src || i.getAttribute('data-src'),
                alt: i.alt,
                w: i.naturalWidth,
                h: i.naturalHeight
            })).filter(i => i.src && i.w >= 120).slice(0, 12);
            const og = {};
            document.querySelectorAll('meta[property^="og:"], meta[name="description"]').forEach(m => {
                og[m.getAttribute('property') || m.getAttribute('name')] = m.getAttribute('content');
            });
            const headings = Array.from(document.querySelectorAll('h1, h2, h3')).map(h => h.innerText.trim()).filter(Boolean).slice(0, 15);
            const priceEls = Array.from(document.querySelectorAll('*')).filter(el => el.children.length === 0 && /₹|INR|Rs\.?\\s*\\d|\\$\\s*\\d/.test(el.textContent || '')).map(el => el.textContent.trim()).slice(0, 12);
            return { title, url: location.href, og, headings, jsonLdCount: jsonLd.length, jsonLdTypes: jsonLd.map(j => j['@type'] || (j['@graph'] && j['@graph'].map(g => g['@type']))), imgCount: imgs.length, imgsSample: imgs.slice(0, 5), priceSample: priceEls, bodySnippet: bodyText.slice(0, 700) };
        }""")
        print(json.dumps(info, indent=2, ensure_ascii=False))
    finally:
        browser.close()
