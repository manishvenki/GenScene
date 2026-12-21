from pathlib import Path
import sys
import pytest

AI_DIR = Path(__file__).resolve().parent.parent
if str(AI_DIR) not in sys.path:
    sys.path.insert(0, str(AI_DIR))

from fastapi.testclient import TestClient
from main import app
from services.document_extractor import extract_document
from services.tts_service import list_voices

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert "ttsProviders" in body


def test_voices_list_honest_availability():
    data = list_voices()
    assert "providers" in data and "voices" in data
    provider_ids = {p["id"] for p in data["providers"]}
    assert {"edge", "piper", "google", "elevenlabs"}.issubset(provider_ids)
    # Every listed voice must belong to an available provider
    avail = {p["id"] for p in data["providers"] if p["available"]}
    for v in data["voices"]:
        assert v["provider"] in avail


def test_extract_samples_if_present():
    samples = AI_DIR.parent / "samples"
    xlsx = samples / "project63_company_dataset.xlsx"
    if xlsx.exists():
        result = extract_document(xlsx)
        assert result["fileType"] == "xlsx"
        assert result["summaryStats"]["worksheets"] >= 3
        assert "Company Profile" in result["metadata"]["sheetNames"]
    docx = samples / "sample_sop.docx"
    if docx.exists():
        result = extract_document(docx)
        assert result["fileType"] == "docx"
        assert result["metadata"]["isSopDetected"] is True
    pdf = samples / "sample_overview.pdf"
    if pdf.exists():
        result = extract_document(pdf)
        assert result["fileType"] == "pdf"
        assert result["summaryStats"]["pages"] >= 1


def test_extract_path_traversal_blocked():
    res = client.post("/documents/extract", json={"filePath": "C:/Windows/win.ini"})
    assert res.status_code == 403
