"""End-to-End Integration & Project63 Acceptance Test for GenScene.

Tests live MongoDB persistence, auth, document extraction (XLSX/PDF/DOCX),
website crawler + SSRF blocking, Groq API, Gemini storyboard generation,
TTS voice synthesis, scene editing, real Remotion + FFmpeg MP4 rendering,
FFprobe stream verification, and local MP4/SRT/VTT downloads.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

API = os.getenv("GENSCENE_API_URL", "http://127.0.0.1:5055")
AI = os.getenv("GENSCENE_AI_URL", "http://127.0.0.1:8055")
ROOT = Path(__file__).resolve().parent.parent


def req(method: str, url: str, body=None, token: str | None = None, timeout: int = 120):
    headers = {}
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    r = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r, timeout=timeout) as resp:
            raw = resp.read()
            ctype = resp.headers.get("Content-Type", "")
            if "application/json" in ctype:
                return resp.status, json.loads(raw.decode("utf-8"))
            return resp.status, raw
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, raw


def wait_for_services():
    for name, url in [("AI Service", f"{AI}/health"), ("Backend API", f"{API}/api/health")]:
        for attempt in range(30):
            try:
                code, body = req("GET", url, timeout=5)
                if code == 200:
                    print(f"[OK] {name} ready: {body}")
                    break
            except Exception:
                pass
            time.sleep(1.5)
        else:
            raise RuntimeError(f"{name} did not become ready in time.")


def main():
    wait_for_services()

    # 1. Auth (register unique test user or login)
    email = "e2e-tester@genscene.local"
    password = "GenSceneTest!2026"
    code, body = req("POST", f"{API}/api/auth/login", {"email": email, "password": password})
    if code != 200:
        code, body = req("POST", f"{API}/api/auth/register", {
            "name": "GenScene E2E Tester",
            "email": email,
            "password": password,
        })
        assert code in (200, 201), f"Auth failed: {code} {body}"
    token = body["token"]
    print(f"[OK] Authenticated user: {body['user']['email']}")

    code, me = req("GET", f"{API}/api/auth/me", token=token)
    assert code == 200 and me["user"]["email"] == email

    # 2. Load & extract Project63 Excel, Sample PDF, Sample SOP DOCX
    for sample in ("project63", "pdf", "sop"):
        code, sres = req("POST", f"{API}/api/documents/load-sample", {"sample": sample}, token=token)
        assert code == 201, f"Sample {sample} failed: {code} {sres}"
        if sample == "project63":
            p63_doc_id = sres["document"]["_id"]
            sheets = [w["sheetName"] for w in sres["extracted"].get("worksheets", [])]
            print(f"[OK] Project63 Excel extracted: {len(sheets)} worksheets -> {sheets}")
            assert len(sheets) >= 4
        elif sample == "sop":
            print(f"[OK] SOP DOCX extracted: isSopDetected={sres['extracted']['metadata'].get('isSopDetected')}")
        else:
            print(f"[OK] PDF extracted: pages={sres['extracted']['summaryStats'].get('pages')}")

    # 3. SSRF protection test on website crawler
    code, ssrf_res = req("POST", f"{API}/api/websites/scan", {
        "url": "http://127.0.0.1:8055/health",
        "maxPages": 1,
        "maxDepth": 0,
    }, token=token)
    assert code == 400, f"Expected SSRF block 400, got {code}: {ssrf_res}"
    print(f"[OK] Crawler SSRF guard blocked localhost: {ssrf_res}")

    # 4. Real public website scan (example.com)
    code, wres = req("POST", f"{API}/api/websites/scan", {
        "url": "https://example.com",
        "maxPages": 1,
        "maxDepth": 0,
        "summarizeWithAi": True,
    }, token=token)
    assert code == 201, f"Public crawl failed: {code} {wres}"
    print(f"[OK] Website crawl completed: scanned={wres['scan']['pagesScanned']} extracted={wres['scan']['pagesExtracted']}")

    # 5. Groq fast rewrite test
    code, gres = req("POST", f"{API}/api/generate/rewrite", {
        "text": "Project63 helps companies build software, use cloud tools, and apply data automation.",
        "instruction": "Rewrite in one crisp executive sentence.",
        "provider": "groq",
    }, token=token)
    assert code == 200 and len(gres.get("text", "")) > 10, f"Groq rewrite failed: {code} {gres}"
    print(f"[OK] Groq rewrite ({gres.get('model')}): {gres['text'][:120]}")

    # 6. Voice providers & preview test
    code, vlist = req("GET", f"{API}/api/voices/providers", token=token)
    assert code == 200
    print(f"[OK] Voices available: {len(vlist['voices'])} voices across {[p['id'] for p in vlist['providers'] if p['available']]}")

    code, vprev = req("POST", f"{API}/api/voices/preview", {
        "text": "Introducing Project63. Build. Automate. Transform.",
        "provider": "edge",
        "voice": "en-IN-PrabhatNeural",
        "rate": 1.0,
        "pitch": 0,
    }, token=token)
    assert code == 200 and vprev.get("duration", 0) > 1.0, f"TTS preview failed: {code} {vprev}"
    print(f"[OK] Voice preview generated: {vprev['duration']}s ({vprev['voice']})")

    # 7. Create Project63 Corporate Overview project & generate 8-scene storyboard via Gemini
    code, pres = req("POST", f"{API}/api/projects", {
        "title": "Introducing Project63 – Technology That Moves Businesses Forward",
        "description": "Illustrative corporate company overview for Project63 (Build. Automate. Transform.).",
        "projectType": "corporate",
        "category": "Corporate overview",
        "aspectRatio": "16:9",
        "resolution": "1920x1080",
        "fps": 24,
        "durationTargetSec": 90,
        "language": "en-IN",
        "tone": "Formal, professional, confident and informative",
        "audience": "Business owners, startups, enterprises, technology professionals and potential clients",
        "theme": "midnight-purple",
        "voiceProvider": "edge",
        "voiceId": "en-IN-PrabhatNeural",
        "musicEnabled": True,
        "subtitleEnabled": True,
        "sourceIds": [p63_doc_id],
        "disclaimer": "Illustrative test dataset — confirm business claims before external release.",
    }, token=token)
    assert code == 201, f"Create project failed: {code} {pres}"
    project_id = pres["project"]["_id"]

    code, sb = req("POST", f"{API}/api/generate/storyboard", {
        "projectId": project_id,
        "topic": "Introducing Project63 – Technology That Moves Businesses Forward",
        "purpose": "Introduce Project63, explain its illustrative technology services (Custom Software Development, Cloud & DevOps, AI & Data Solutions, IT Consulting, Application Support), delivery workflow, and value principles.",
        "mode": "corporate",
        "sceneCount": 8,
        "durationTargetSec": 90,
        "sourceDocumentIds": [p63_doc_id],
        "provider": "gemini",
        "tone": "Formal, professional, confident and informative",
        "audience": "Business owners, startups, enterprises, technology professionals and potential clients",
    }, token=token, timeout=120)
    assert code == 201, f"Storyboard failed: {code} {sb}"
    scenes = sb["scenes"]
    print(f"[OK] Gemini storyboard generated: {len(scenes)} scenes for Project63")
    for sc in scenes:
        print(f"     Scene {sc['order']}: [{sc['layout']}] {sc['title']}")

    # 8. Edit one scene (step 13 of acceptance test)
    target_scene = scenes[1]
    updated_title = target_scene["title"]
    code, s_upd = req("PUT", f"{API}/api/scenes/{target_scene['_id']}", {
        "badge": "CORE CHALLENGE",
        "lowerThird": "Project63 · Build. Automate. Transform. (Illustrative Demo)",
    }, token=token)
    assert code == 200
    print(f"[OK] Edited & persisted scene #{target_scene['order']}: {updated_title}")

    # 9. Render full Project63 video via Remotion + FFmpeg
    code, rjob = req("POST", f"{API}/api/renders/start", {
        "projectId": project_id,
        "resolution": "1920x1080",
        "fps": 24,
        "quality": "standard",
        "burnSubtitles": True,
        "includeMusic": True,
    }, token=token)
    assert code == 202, f"Start render failed: {code} {rjob}"
    job_id = rjob["job"]["_id"]
    print(f"[INFO] Started render job {job_id} — polling until completion...")

    last_msg = ""
    for _ in range(180):  # up to 9 minutes
        time.sleep(3)
        code, jres = req("GET", f"{API}/api/renders/{job_id}", token=token)
        job = jres["job"]
        msg = f"{job['status']} ({job['progress']}%): {job['stageMessage']}"
        if msg != last_msg:
            print(f"   {msg}")
            last_msg = msg
        if job["status"] == "completed":
            break
        if job["status"] in ("failed", "cancelled"):
            raise RuntimeError(f"Render job {job['status']}: {job.get('errorMessage')}")
    else:
        raise TimeoutError("Render job timed out.")

    print(f"[OK] Render completed! output={job['outputPath']} dur={job['durationSec']}s size={job['fileSizeBytes']}B")
    print(f"[OK] FFprobe summary: {job.get('ffprobeSummary')}")

    # 10. Verify Export Center & download endpoints
    code, exps = req("GET", f"{API}/api/exports", token=token)
    assert code == 200 and len(exps["exports"]) >= 1
    latest = exps["exports"][0]
    exp_id = latest["_id"]

    # Download SRT & VTT locally to verify HTTP endpoints
    code, srt_bytes = req("GET", f"{API}/api/exports/{exp_id}/download/srt", token=token)
    assert code == 200 and b"-->" in srt_bytes
    code, vtt_bytes = req("GET", f"{API}/api/exports/{exp_id}/download/vtt", token=token)
    assert code == 200 and vtt_bytes.startswith(b"WEBVTT")
    print(f"[OK] Downloaded & verified SRT ({len(srt_bytes)} bytes) and VTT ({len(vtt_bytes)} bytes)")

    # Reopen exported MP4 independently with ffprobe
    mp4_path = latest["mp4Path"]
    assert Path(mp4_path).exists() and Path(mp4_path).stat().st_size > 10000
    probe = subprocess.run(
        ["ffprobe", "-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", mp4_path],
        capture_output=True, text=True, check=True,
    )
    pdata = json.loads(probe.stdout)
    streams = {s["codec_type"]: s for s in pdata["streams"]}
    assert streams["video"]["codec_name"] == "h264"
    assert streams["audio"]["codec_name"] == "aac"
    assert streams["video"]["width"] == 1920 and streams["video"]["height"] == 1080
    print(f"[OK] Independent FFprobe verified MP4: {mp4_path}")
    print(f"     video={streams['video']['codec_name']} {streams['video']['width']}x{streams['video']['height']} | audio={streams['audio']['codec_name']} | dur={pdata['format']['duration']}s | size={pdata['format']['size']}B")

    # 11. Dashboard stats check
    code, dash = req("GET", f"{API}/api/dashboard/stats", token=token)
    assert code == 200 and dash["totals"]["completedVideos"] >= 1
    print(f"[OK] Dashboard real DB stats: {dash['totals']}")
    print("\n=== ALL E2E & PROJECT63 ACCEPTANCE CHECKS PASSED ===")


if __name__ == "__main__":
    main()
