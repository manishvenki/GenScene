import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Upload, FileSpreadsheet, FileText, Sparkles, Database } from "lucide-react";
import { apiFetch } from "../lib/api";
import { formatBytes } from "../lib/utils";
import { AlertBox, Button, Card, PageHeader } from "../components/ui";
import { useErrorModal } from "../context/ErrorContext";

interface SourceDoc {
  _id: string;
  originalName: string;
  fileExt: string;
  sizeBytes: number;
  status: string;
  summaryStats?: Record<string, unknown>;
}

interface ExtractedDoc {
  _id: string;
  title: string;
  fileType: string;
  fullText: string;
  worksheets?: Array<{ sheetName: string; headers: string[]; rowCount: number }>;
  sections?: Array<Record<string, unknown>>;
  recommendations?: string[];
  summaryStats?: Record<string, unknown>;
}

export const DocumentToVideoPage: React.FC = () => {
  const navigate = useNavigate();
  const { showError } = useErrorModal();
  const [docs, setDocs] = useState<SourceDoc[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [extracted, setExtracted] = useState<ExtractedDoc | null>(null);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [focus, setFocus] = useState("Complete document overview");
  const [title, setTitle] = useState("");
  const [sceneCount, setSceneCount] = useState(10);
  const [duration, setDuration] = useState(120);

  const loadDocs = async () => {
    const d = await apiFetch<{ documents: SourceDoc[] }>("/api/documents");
    setDocs(d.documents || []);
  };

  useEffect(() => {
    loadDocs().catch(() => {});
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    setError("");
    setUploading(true);
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("files", f));
      const res = await apiFetch<{ results: Array<{ document: SourceDoc; extracted: ExtractedDoc }> }>(
        "/api/documents/upload",
        { method: "POST", body: fd }
      );
      await loadDocs();
      const first = res.results[0];
      if (first) {
        setSelectedIds((prev) => [...new Set([...prev, ...res.results.map((r) => r.document._id)])]);
        setExtracted(first.extracted);
        if (!title) setTitle(first.extracted?.title || first.document.originalName);
      }
    } catch (err) {
      setError("");
      showError(err, { context: "document upload" });
    } finally {
      setUploading(false);
    }
  };

  const loadSample = async (sample: "project63" | "sop" | "pdf") => {
    setError("");
    setUploading(true);
    try {
      const res = await apiFetch<{ document: SourceDoc; extracted: ExtractedDoc }>("/api/documents/load-sample", {
        method: "POST",
        body: JSON.stringify({ sample }),
      });
      await loadDocs();
      setSelectedIds([res.document._id]);
      setExtracted(res.extracted);
      setTitle(
        sample === "project63"
          ? "Introducing Project63 – Technology That Moves Businesses Forward"
          : res.extracted?.title || res.document.originalName
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sample");
    } finally {
      setUploading(false);
    }
  };

  const inspectDoc = async (docId: string) => {
    try {
      const d = await apiFetch<{ extracted: ExtractedDoc }>(`/api/documents/${docId}/extracted`);
      setExtracted(d.extracted);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load extracted content");
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleGenerate = async () => {
    if (!selectedIds.length) {
      setError("Select at least one uploaded document.");
      return;
    }
    setGenerating(true);
    setError("");
    try {
      const isProject63 = title.toLowerCase().includes("project63");
      const { project } = await apiFetch<{ project: { _id: string } }>("/api/projects", {
        method: "POST",
        body: JSON.stringify({
          title: title || "Document Overview Video",
          projectType: isProject63 ? "corporate" : "document",
          category: isProject63 ? "Corporate overview" : "Business presentation",
          sourceIds: selectedIds,
          durationTargetSec: duration,
          aspectRatio: "16:9",
          resolution: "1920x1080",
          voiceProvider: "edge",
          voiceId: "en-IN-PrabhatNeural",
          disclaimer: isProject63
            ? "Illustrative sample dataset — confirm business claims before external publication."
            : "",
        }),
      });
      await apiFetch("/api/generate/storyboard", {
        method: "POST",
        body: JSON.stringify({
          projectId: project._id,
          mode: isProject63 ? "corporate" : "document",
          sourceDocumentIds: selectedIds,
          sceneCount,
          durationTargetSec: duration,
          extractionFocus: focus,
          tone: "Formal, professional, confident and informative",
          audience: "Business owners, startups, enterprises, technology professionals and potential clients",
        }),
      });
      navigate(`/editor?projectId=${project._id}`);
    } catch (err) {
      setError("");
      showError(err, { context: "storyboard generation", onRetry: handleGenerate });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Document to Video"
        subtitle="Extract structured content from PDF, DOCX, XLSX, CSV, PPTX, or TXT and combine multiple sources into one video."
        actions={
          <div className="flex gap-2 flex-wrap">
            <Button variant="secondary" size="sm" onClick={() => loadSample("project63")} loading={uploading}>
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" /> Company Excel Template
            </Button>
            <Button variant="secondary" size="sm" onClick={() => loadSample("pdf")} loading={uploading}>
              <FileText className="w-3.5 h-3.5 text-[#3A8DFF]" /> Executive PDF Template
            </Button>
            <Button variant="secondary" size="sm" onClick={() => loadSample("sop")} loading={uploading}>
              <Database className="w-3.5 h-3.5 text-[#C56AFF]" /> SOP DOCX Template
            </Button>
          </div>
        }
      />

      {error && <AlertBox type="error">{error}</AlertBox>}

      <div className="grid lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 space-y-5">
          <label className="flex flex-col items-center justify-center p-8 rounded-2xl border-2 border-dashed border-white/15 hover:border-[#8057F5]/60 bg-[#090B16]/50 cursor-pointer transition-colors">
            <Upload className="w-8 h-8 text-[#8057F5] mb-2" />
            <span className="text-sm font-semibold">Click to upload documents or combine multiple files</span>
            <span className="text-xs text-[#969CB3] mt-1">PDF, DOCX, XLSX, CSV, PPTX, TXT (up to 100 MB each)</span>
            <input
              type="file"
              multiple
              accept=".pdf,.docx,.xlsx,.xls,.csv,.pptx,.txt,.md"
              onChange={handleUpload}
              className="hidden"
            />
          </label>

          {docs.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase text-[#969CB3]">Uploaded Sources ({selectedIds.length} selected)</h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {docs.map((d) => {
                  const checked = selectedIds.includes(d._id);
                  return (
                    <div
                      key={d._id}
                      className={`flex items-center justify-between p-3 rounded-xl border transition-colors ${
                        checked ? "bg-[#8057F5]/15 border-[#8057F5]/50" : "bg-white/5 border-transparent"
                      }`}
                    >
                      <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                        <input type="checkbox" checked={checked} onChange={() => toggleSelect(d._id)} />
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{d.originalName}</div>
                          <div className="text-xs text-[#969CB3]">
                            {d.fileExt.toUpperCase()} · {formatBytes(d.sizeBytes)} · {d.status}
                          </div>
                        </div>
                      </label>
                      <Button variant="ghost" size="sm" onClick={() => inspectDoc(d._id)}>Inspect</Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {extracted && (
            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Extracted Content: {extracted.title}</h3>
                <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 uppercase">{extracted.fileType}</span>
              </div>
              {extracted.worksheets && extracted.worksheets.length > 0 && (
                <div className="grid sm:grid-cols-2 gap-2">
                  {extracted.worksheets.map((ws) => (
                    <div key={ws.sheetName} className="p-2.5 rounded-xl bg-white/5 text-xs">
                      <div className="font-semibold text-[#C56AFF]">{ws.sheetName}</div>
                      <div className="text-[#969CB3]">{ws.rowCount} rows · {ws.headers.slice(0, 4).join(", ")}</div>
                    </div>
                  ))}
                </div>
              )}
              <pre className="p-3 rounded-xl bg-[#090B16] border border-white/10 text-xs text-[#969CB3] max-h-56 overflow-auto whitespace-pre-wrap">
                {extracted.fullText.slice(0, 4000)}
              </pre>
            </div>
          )}
        </Card>

        <Card className="space-y-4 h-fit">
          <h3 className="text-sm font-semibold">Video Configuration</h3>
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Project Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="gs-input w-full" placeholder="e.g. Company Overview Presentation" />
          </div>
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Extraction Focus</label>
            <select value={focus} onChange={(e) => setFocus(e.target.value)} className="gs-input w-full">
              {[
                "Complete document overview",
                "Selected sections",
                "Important findings",
                "Process explanation",
                "Training video",
                "Presentation video",
              ].map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-[#969CB3] block mb-1.5">Scenes</label>
              <input type="number" min={4} max={14} value={sceneCount} onChange={(e) => setSceneCount(Number(e.target.value))} className="gs-input w-full" />
            </div>
            <div>
              <label className="text-xs text-[#969CB3] block mb-1.5">Duration (sec)</label>
              <input type="number" min={30} max={420} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="gs-input w-full" />
            </div>
          </div>
          <AlertBox type="info">
            Fact-grounded mode: GenScene preserves source figures and does not invent unverified claims.
          </AlertBox>
          <Button className="w-full" size="lg" onClick={handleGenerate} loading={generating} disabled={!selectedIds.length}>
            <Sparkles className="w-4 h-4" /> Generate Storyboard
          </Button>
        </Card>
      </div>
    </div>
  );
};
