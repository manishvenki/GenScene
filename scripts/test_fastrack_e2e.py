"""Real-world integration test: Fastrack Accessories URL -> Playwright Multi-Layer Extraction
-> Safe Image Caching -> AI Classification -> Product-Showcase Storyboard -> 1080p MP4 Render -> FFprobe Verify.
"""
from __future__ import annotations

import json
import os
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path

API = os.getenv("GENSCENE_API_URL", "http://127.0.0.1:5055")
FASTRACK_URL = "https://www.fastrack.in/shop/accessories?lang=en_IN"


def req(method: str, url: str, body=None, token: str | None = None, timeout: int = 90):
    headers = {"Content-Type": "application/json"} if body is not None else {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    r = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r, timeout=timeout) as resp:
            raw = resp.read()
            if "application/json" in resp.headers.get("Content-Type", ""):
                return resp.status, json.loads(raw.decode("utf-8"))
            return resp.status, raw
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, raw


def main() -> None:
    code, auth = req("POST", f"{API}/api/auth/login", {
        "email": "e2e-tester@genscene.local",
        "password": "GenSceneTest!2026",
    })
    assert code == 200, auth
    tok = auth["token"]
    print("[OK] Authenticated against Backend :5055")

    # 1. Start async Fastrack analysis job (autoCreateVideo=True, videoObjective='product-showcase', autoRender=False first so we inspect products!)
    c, start = req("POST", f"{API}/api/websites/jobs", {
        "url": FASTRACK_URL,
        "maxPages": 2,
        "maxDepth": 0,
        "autoCreateVideo": True,
        "autoRender": False,
        "videoObjective": "product-showcase",
        "targetDurationSec": 60,
        "theme": "midnight-purple",
        "aspectRatio": "16:9",
    }, tok)
    assert c in (200, 202), start
    scan_id = start["scan"]["_id"]
    print(f"[INFO] Started Fastrack Website Intelligence job: {scan_id}")

    last = ""
    s = {}
    for _ in range(120):
        time.sleep(2)
        _, st = req("GET", f"{API}/api/websites/jobs/{scan_id}", token=tok)
        s = st["scan"]
        msg = f"{s.get('stageIndex')}/11 [{s.get('stage')}] {s.get('progress')}% - {s.get('stageMessage')}"
        if msg != last:
            print("  ", msg)
            last = msg
        if s["status"] in ("completed", "failed", "cancelled"):
            break

    assert s["status"] == "completed", f"Fastrack scan failed: {s.get('errorMessage')}"
    products = s.get("productsCatalogue") or []
    assets = s.get("visualAssets") or []
    cached_assets = [a for a in assets if a.get("status") == "cached"]
    print("\n=== FASTRACK EXTRACTION RESULTS ===")
    print(f"Website Type     : {s.get('websiteType')}")
    print(f"Company / Brand  : {s.get('companyName')}")
    print(f"Reported Count   : {s.get('totalItemsReportedText')}")
    print(f"Methods Used     : {s.get('extractionMethodsUsed')}")
    print(f"Confidence       : {s.get('extractionConfidence')}")
    print(f"Products Found   : {len(products)}")
    print(f"Visual Assets    : {len(assets)} total ({len(cached_assets)} downloaded & cached locally)")
    print(f"Promo Banners    : {len(s.get('promotionalBanners') or [])}")
    print(f"Breadcrumbs      : {s.get('breadcrumbs')}")
    print(f"Stage Timings    : {s.get('stageTimings')}")
    for p in products[:5]:
        print(f"  - {p['name']} | {p.get('currency','')} {p.get('currentPrice')} (orig: {p.get('originalPrice')}, {p.get('discountText')}) | cachedImg={bool(p.get('localImageUrl'))}")

    assert len(products) >= 5, f"Expected real products extracted from Fastrack, got {len(products)}"
    assert len(cached_assets) >= 1, "Expected at least 1 real cached product image"
    assert s.get("projectId"), "Expected generated Project ID"

    # Verify asset endpoint serves real bytes
    sample_local = cached_assets[0]["localUrl"]
    ac, abytes = req("GET", f"{API}{sample_local}")
    assert ac == 200 and len(abytes) > 1000, f"Asset fetch failed: {ac}"
    print(f"[OK] Cached product image endpoint verified: {sample_local} ({len(abytes)} bytes)")

    # Verify generated storyboard contains real product-showcase scenes
    _, proj = req("GET", f"{API}/api/projects/{s['projectId']}", token=tok)
    ps_scenes = [sc for sc in proj["scenes"] if sc.get("layout") == "product-showcase"]
    print(f"[OK] Generated {len(proj['scenes'])} scenes ({len(ps_scenes)} product-showcase scenes with real images!)")
    assert len(ps_scenes) >= 2, "Expected product-showcase scenes"

    # 2. Render real 1080p MP4 using our optimized FAST preset!
    rc, rjob = req("POST", f"{API}/api/renders/start", {
        "projectId": s["projectId"],
        "resolution": "1920x1080",
        "fps": 24,
        "quality": "fast",
        "burnSubtitles": True,
        "includeMusic": True,
        "incrementalEnabled": True,
    }, tok)
    assert rc in (200, 202), rjob
    job_id = rjob["job"]["_id"]
    print(f"\n[INFO] Rendering Fastrack Product Showcase 1080p MP4 (job {job_id}, preset=fast)...")

    last_r = ""
    job = {}
    for _ in range(180):
        time.sleep(3)
        _, jr = req("GET", f"{API}/api/renders/{job_id}", token=tok)
        job = jr["job"]
        msg = f"{job['status']} ({job['progress']}%): {job['stageMessage']}"
        if msg != last_r:
            print("  ", msg)
            last_r = msg
        if job["status"] in ("completed", "failed", "cancelled"):
            break

    assert job["status"] == "completed", f"Render failed: {job.get('errorMessage')}"
    mp4 = job["outputPath"]
    probe = subprocess.run(
        ["ffprobe", "-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", mp4],
        capture_output=True, text=True, check=True,
    )
    pdata = json.loads(probe.stdout)
    streams = {st["codec_type"]: st for st in pdata["streams"]}
    assert streams["video"]["codec_name"] == "h264"
    assert streams["audio"]["codec_name"] == "aac"
    print(f"\n[OK] VERIFIED FASTRACK MP4: {mp4}")
    print(f"     {streams['video']['width']}x{streams['video']['height']} h264 + aac | dur={pdata['format']['duration']}s | size={pdata['format']['size']}B")
    print(f"     Stage timings: {job.get('stageTimings')}")
    print(f"     Cache stats  : {job.get('cacheStats')}")
    print("\n=== ALL FASTRACK WEBSITE INTELLIGENCE & VIDEO TESTS PASSED ===")


if __name__ == "__main__":
    main()
