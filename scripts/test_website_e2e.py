"""Live E2E verification for GenScene Website-to-Video engine on ports 5175/5055/8055."""
from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request

API = os.getenv("GENSCENE_API_URL", "http://127.0.0.1:5055")


def req(method: str, url: str, body=None, token: str | None = None):
    headers = {"Content-Type": "application/json"} if body is not None else {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    r = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r, timeout=60) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode("utf-8"))


def main() -> None:
    code, auth = req("POST", f"{API}/api/auth/login", {
        "email": "e2e-tester@genscene.local",
        "password": "GenSceneTest!2026",
    })
    assert code == 200, auth
    tok = auth["token"]
    print("[OK] Authenticated against Backend :5055")

    for bad in [
        "http://localhost:8055/health",
        "http://127.0.0.1:5055/api/health",
        "http://169.254.169.254/latest/meta-data",
        "ftp://example.com",
    ]:
        c, _ = req("POST", f"{API}/api/websites/jobs", {"url": bad}, tok)
        assert c == 400, f"Expected 400 for {bad}, got {c}"
    print("[OK] All 4 live SSRF API checks blocked (HTTP 400)")

    # Start async Website-to-Video job (autoCreateVideo=True, autoRender=False)
    c1, j1 = req("POST", f"{API}/api/websites/jobs", {
        "url": "https://nodejs.org/en/about",
        "maxPages": 2,
        "maxDepth": 0,
        "autoCreateVideo": True,
        "autoRender": False,
        "targetDurationSec": 60,
    }, tok)
    assert c1 in (200, 202), j1
    sid = j1["scan"]["_id"]

    # Deduplication check (trailing slash normalized to identical URL)
    c2, j2 = req("POST", f"{API}/api/websites/jobs", {"url": "https://nodejs.org/en/about/"}, tok)
    assert c2 == 200 and j2.get("deduplicated") is True, f"Expected dedup, got {c2} {j2}"
    print("[OK] Duplicate concurrent scan prevented cleanly")

    last = ""
    s = {}
    for _ in range(90):
        time.sleep(2)
        _, st = req("GET", f"{API}/api/websites/jobs/{sid}", token=tok)
        s = st["scan"]
        msg = f"{s['stageIndex']}/11 [{s['stage']}] {s['progress']}% - {s['stageMessage']}"
        if msg != last:
            print("  ", msg)
            last = msg
        if s["status"] in ("completed", "failed", "cancelled"):
            break

    assert s.get("status") == "completed", f"Scan failed: {s}"
    print(f"[OK] Live public async crawl + AI overview + storyboard completed!")
    print(f"     Company  : {s.get('companyName')} ({s.get('industry')})")
    print(f"     Pages    : {s.get('pagesExtracted')}/{s.get('pagesScanned')}")
    print(f"     Provider : {s.get('providerUsed')}")
    print(f"     Project  : {s.get('projectId')}")
    print(f"     Overview : {list((s.get('overview') or {}).keys())}")

    if s.get("projectId"):
        _, proj = req("GET", f"{API}/api/projects/{s['projectId']}", token=tok)
        print(f"[OK] Industry-adaptive storyboard persisted: {len(proj['scenes'])} scenes")
        for sc in proj["scenes"]:
            print(f"     Scene {sc['order']}: [{sc['layout']}] {sc['title']}")


if __name__ == "__main__":
    main()
