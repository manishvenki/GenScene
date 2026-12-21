import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Globe, ShieldCheck, AlertTriangle, Sparkles } from "lucide-react";
import { apiFetch } from "../lib/api";
import { AlertBox, Button, Card, PageHeader } from "../components/ui";
import { useErrorModal } from "../context/ErrorContext";

interface ScanResult {
  _id: string;
  url: string;
  domain: string;
  robotsAllowed: boolean;
  robotsNote: string;
  pagesScanned: number;
  pagesExtracted: number;
  companyName?: string;
  companySummary?: string;
  services: string[];
  keyFindings: string[];
  missingInfoWarnings: string[];
  pages: Array<{ url: string; title: string; wordCount: number; status: string; error?: string }>;
}

export const WebsiteToVideoPage: React.FC = () => {
  const navigate = useNavigate();
  const { showError } = useErrorModal();
  const [url, setUrl] = useState("");
  const [maxPages, setMaxPages] = useState(5);
  const [maxDepth, setMaxDepth] = useState(1);
  const [scanning, setScanning] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [editedSummary, setEditedSummary] = useState("");
  const [history, setHistory] = useState<ScanResult[]>([]);

  useEffect(() => {
    apiFetch<{ scans: ScanResult[] }>("/api/websites")
      .then((d) => setHistory(d.scans || []))
      .catch(() => {});
  }, []);

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setScanning(true);
    try {
      const data = await apiFetch<{ scan: ScanResult }>("/api/websites/scan", {
        method: "POST",
        body: JSON.stringify({ url, maxPages, maxDepth, summarizeWithAi: true }),
      });
      setScan(data.scan);
      setEditedSummary(data.scan.companySummary || "");
      setHistory((prev) => [data.scan, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed");
    } finally {
      setScanning(false);
    }
  };

  const handleCreateVideo = async () => {
    if (!scan) return;
    setGenerating(true);
    setError("");
    try {
      await apiFetch(`/api/websites/${scan._id}/overview`, {
        method: "PUT",
        body: JSON.stringify({ companyName: scan.companyName, companySummary: editedSummary }),
      });
      const { project } = await apiFetch<{ project: { _id: string } }>("/api/projects", {
        method: "POST",
        body: JSON.stringify({
          title: `${scan.companyName || scan.domain} — Corporate Overview`,
          description: editedSummary,
          projectType: "website",
          category: "Company introduction",
          websiteScanId: scan._id,
          durationTargetSec: 90,
        }),
      });
      await apiFetch("/api/generate/storyboard", {
        method: "POST",
        body: JSON.stringify({
          projectId: project._id,
          mode: "website",
          websiteScanId: scan._id,
          sceneCount: 8,
          durationTargetSec: 90,
          additionalContext: editedSummary,
        }),
      });
      navigate(`/editor?projectId=${project._id}`);
    } catch (err) {
      setError("");
      showError(err, { context: "website video generation", onRetry: handleCreateVideo });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Website to Video"
        subtitle="Crawl permitted public pages safely (SSRF-protected & robots.txt compliant) and generate a corporate video."
      />

      {error && <AlertBox type="error">{error}</AlertBox>}

      <Card>
        <form onSubmit={handleScan} className="grid md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-6">
            <label className="text-xs text-[#969CB3] block mb-1.5">Public Website URL (HTTP/HTTPS)</label>
            <input
              required
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com"
              className="gs-input w-full"
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs text-[#969CB3] block mb-1.5">Max Pages</label>
            <input
              type="number"
              min={1}
              max={15}
              value={maxPages}
              onChange={(e) => setMaxPages(Number(e.target.value))}
              className="gs-input w-full"
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs text-[#969CB3] block mb-1.5">Crawl Depth</label>
            <input
              type="number"
              min={0}
              max={3}
              value={maxDepth}
              onChange={(e) => setMaxDepth(Number(e.target.value))}
              className="gs-input w-full"
            />
          </div>
          <div className="md:col-span-2">
            <Button type="submit" className="w-full" loading={scanning}>
              <Globe className="w-4 h-4" /> Scan Site
            </Button>
          </div>
        </form>
        <div className="flex items-center gap-2 text-xs text-[#969CB3] mt-3">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          Blocks localhost, private IPs, metadata endpoints, and non-HTTP protocols. Revalidates redirects.
        </div>
      </Card>

      {scan && (
        <div className="grid lg:grid-cols-3 gap-5">
          <Card className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold">{scan.companyName || scan.domain}</h3>
                <p className="text-xs text-[#969CB3]">{scan.url} · {scan.robotsNote}</p>
              </div>
              <Button onClick={handleCreateVideo} loading={generating}>
                <Sparkles className="w-4 h-4" /> Generate Video
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-white/5"><div className="text-[#969CB3]">Pages Scanned</div><div className="text-xl font-bold">{scan.pagesScanned}</div></div>
              <div className="p-3 rounded-xl bg-white/5"><div className="text-[#969CB3]">Extracted</div><div className="text-xl font-bold text-emerald-400">{scan.pagesExtracted}</div></div>
              <div className="p-3 rounded-xl bg-white/5"><div className="text-[#969CB3]">robots.txt</div><div className="text-sm font-semibold mt-1">{scan.robotsAllowed ? "Allowed" : "Restricted"}</div></div>
            </div>

            <div>
              <label className="text-xs text-[#969CB3] block mb-1.5">Editable Company Summary (review before generating)</label>
              <textarea
                rows={4}
                value={editedSummary}
                onChange={(e) => setEditedSummary(e.target.value)}
                className="gs-input w-full"
              />
            </div>

            {scan.services?.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-[#969CB3] uppercase mb-2">Identified Services</h4>
                <div className="flex flex-wrap gap-2">
                  {scan.services.map((s, i) => (
                    <span key={i} className="px-2.5 py-1 rounded-lg bg-[#8057F5]/15 border border-[#8057F5]/30 text-xs">{s}</span>
                  ))}
                </div>
              </div>
            )}

            {scan.missingInfoWarnings?.length > 0 && (
              <AlertBox type="warning">
                <div className="font-semibold flex items-center gap-1.5 mb-1"><AlertTriangle className="w-4 h-4" /> Missing / Verification Warnings</div>
                <ul className="list-disc pl-5 space-y-0.5 text-xs">
                  {scan.missingInfoWarnings.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              </AlertBox>
            )}
          </Card>

          <Card className="space-y-3">
            <h4 className="text-sm font-semibold">Scanned Pages</h4>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {scan.pages.map((p, i) => (
                <div key={i} className="p-2.5 rounded-xl bg-white/5 text-xs">
                  <div className="font-medium truncate">{p.title || p.url}</div>
                  <div className="text-[#969CB3] truncate">{p.url}</div>
                  <div className="mt-1 flex justify-between text-[11px]">
                    <span className={p.status === "ok" ? "text-emerald-400" : "text-amber-400"}>{p.status}</span>
                    <span>{p.wordCount} words</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {history.length > 0 && !scan && (
        <Card>
          <h3 className="text-sm font-semibold mb-3">Previous Scans</h3>
          <div className="grid md:grid-cols-2 gap-3">
            {history.slice(0, 6).map((h) => (
              <button
                key={h._id}
                onClick={() => { setScan(h); setEditedSummary(h.companySummary || ""); }}
                className="text-left p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors"
              >
                <div className="text-sm font-medium">{h.companyName || h.domain}</div>
                <div className="text-xs text-[#969CB3] truncate">{h.url} · {h.pagesExtracted}/{h.pagesScanned} extracted</div>
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};
