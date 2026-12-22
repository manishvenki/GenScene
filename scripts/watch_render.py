import json, os, subprocess, time, urllib.request

API = os.getenv("GENSCENE_API_URL", "http://127.0.0.1:5055")
job_id = "6b29189f2a14e42e796f5968"


def req(method, url, body=None, token=None):
    headers = {}
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    r = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(r, timeout=60) as resp:
        raw = resp.read()
        if "application/json" in resp.headers.get("Content-Type", ""):
            return json.loads(raw.decode())
        return raw


token = req("POST", f"{API}/api/auth/login", {"email": "e2e-tester@genscene.local", "password": "GenSceneTest!2026"})["token"]

last = ""
for _ in range(360):
    job = req("GET", f"{API}/api/renders/{job_id}", token=token)["job"]
    msg = f"{job['status']} ({job['progress']}%): {job['stageMessage']}"
    if msg != last:
        print(msg, flush=True)
        last = msg
    if job["status"] == "completed":
        break
    if job["status"] in ("failed", "cancelled"):
        raise RuntimeError(job.get("errorMessage"))
    time.sleep(5)
else:
    raise TimeoutError("Still rendering")

print("OUTPUT_MP4:", job["outputPath"])
print("FFPROBE_SUMMARY:", json.dumps(job.get("ffprobeSummary"), indent=2))

exps = req("GET", f"{API}/api/exports", token=token)["exports"]
latest = exps[0]
exp_id = latest["_id"]
srt = req("GET", f"{API}/api/exports/{exp_id}/download/srt", token=token)
vtt = req("GET", f"{API}/api/exports/{exp_id}/download/vtt", token=token)
print(f"DOWNLOAD_OK: SRT={len(srt)}B VTT={len(vtt)}B")

mp4 = latest["mp4Path"]
probe = subprocess.run(["ffprobe", "-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", mp4], capture_output=True, text=True, check=True)
pdata = json.loads(probe.stdout)
for s in pdata["streams"]:
    print("STREAM:", s.get("codec_type"), s.get("codec_name"), s.get("width"), s.get("height"), s.get("sample_rate"))
print("FORMAT:", pdata["format"].get("format_name"), "dur=", pdata["format"].get("duration"), "size=", pdata["format"].get("size"))

dash = req("GET", f"{API}/api/dashboard/stats", token=token)
print("DASHBOARD:", json.dumps(dash["totals"]))
print("=== VERIFIED COMPLETE ===")
