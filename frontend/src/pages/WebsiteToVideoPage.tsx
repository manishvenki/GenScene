import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Film,
  Globe,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  StopCircle,
  XCircle,
} from "lucide-react";
import { apiFetch, apiUrl } from "../lib/api";
import { SLIDE_THEMES } from "../lib/utils";
import { RenderJob } from "../types";
import { AlertBox, Button, Card, StatusBadge } from "../components/ui";
import { useErrorModal } from "../context/ErrorContext";

interface WebsiteOverview {
  introduction?: string;
  background?: string;
  industryOverview?: string;
  missionVision?: string;
  productsAndServices?: string;
  targetCustomers?: string;
  businessOperations?: string;
  technologyCapabilities?: string;
  valuePropositions?: string;
  summary?: string;
}

interface ProductItem {
  id: string;
  name: string;
  description?: string;
  brand?: string;
  sku?: string;
  category?: string;
  currentPrice?: number | null;
  originalPrice?: number | null;
  currency?: string;
  discountText?: string;
  availability?: string;
  imageUrl?: string;
  localImageUrl?: string;
  productUrl?: string;
  sourceUrl?: string;
  extractionSource?: string;
  selected?: boolean;
}

interface WebsiteScanRecord {
  _id: string;
  url: string;
  domain: string;
  projectId?: string;
  renderJobId?: string;
  websiteType?: string;
  extractionMethodsUsed?: string[];
  extractionConfidence?: string;
  totalItemsReported?: number | null;
  totalItemsReportedText?: string;
  breadcrumbs?: string[];
  promotionalBanners?: string[];
  productsCatalogue?: ProductItem[];
  visualAssets?: Array<{ url: string; localUrl?: string; alt?: string; kind?: string; status: string }>;
  screenshotFilename?: string;
  factVsInference?: { extractedFacts: string[]; aiInterpretations: string[] };
  stageTimings?: Record<string, number>;
  robotsAllowed: boolean;
  robotsNote: string;
  crawlDelayMs?: number;
  jsRenderedHint?: boolean;
  pagesScanned: number;
  pagesExtracted: number;
  pagesFailed?: number;
  duplicateBlocksRemoved?: number;
  tablesExtracted?: number;
  images?: Array<{ url: string; alt: string; pageUrl: string }>;
  contactInfo?: { emails: string[]; phones: string[] };
  companyName?: string;
  industry?: string;
  tagline?: string;
  companySummary?: string;
  services: string[];
  products?: string[];
  audience?: string[];
  keyFindings: string[];
  missingInfoWarnings: string[];
  conflictingInfo?: string[];
  structuredProfile?: Record<string, unknown>;
  overview?: WebsiteOverview;
  sourceReferences?: Array<{ field: string; sourceUrl: string; title: string }>;
  providerUsed?: string;
  pages: Array<{ url: string; title: string; wordCount: number; status: string; error?: string; tablesCount?: number }>;
  stage: string;
  stageIndex: number;
  stageMessage: string;
  progress: number;
  status: "queued" | "scanning" | "completed" | "failed" | "cancelled";
  errorMessage?: string;
  createdAt?: string;
}

const WORKFLOW_STAGES = [
  "Validating website",
  "Discovering pages",
  "Crawling content",
  "Extracting information",
  "Understanding company",
  "Generating overview",
  "Preparing storyboard",
  "Generating narration",
  "Creating subtitles",
  "Rendering video",
  "Preparing download",
];

const OVERVIEW_FIELDS: Array<{ key: keyof WebsiteOverview; label: string; rows?: number }> = [
  { key: "introduction", label: "Company Introduction", rows: 2 },
  { key: "background", label: "Company Background", rows: 2 },
  { key: "industryOverview", label: "Industry Overview", rows: 2 },
  { key: "missionVision", label: "Mission & Vision", rows: 2 },
  { key: "productsAndServices", label: "Products & Services", rows: 3 },
  { key: "targetCustomers", label: "Target Customers", rows: 2 },
  { key: "businessOperations", label: "Business Operations", rows: 2 },
  { key: "technologyCapabilities", label: "Technology & Capabilities", rows: 2 },
  { key: "valuePropositions", label: "Unique Value Propositions", rows: 2 },
  { key: "summary", label: "Executive Summary", rows: 3 },
];

function computeActiveStageIndex(scan: WebsiteScanRecord | null, renderJob: RenderJob | null): number {
  if (!scan) return 0;
  if (renderJob) {
    if (renderJob.status === "completed") return 11;
    if (renderJob.status === "verifying" || renderJob.status === "encoding") return 11;
    if (renderJob.status === "composing") return 10;
    if (renderJob.status === "narrating") return renderJob.progress >= 30 ? 9 : 8;
    if (renderJob.status === "preparing" || renderJob.status === "queued") return 8;
  }
  return scan.stageIndex || 1;
}

export const WebsiteToVideoPage: React.FC = () => {
  const navigate = useNavigate();
  const { showError } = useErrorModal();

  const [url, setUrl] = useState("");
  const [maxPages, setMaxPages] = useState(6);
  const [maxDepth, setMaxDepth] = useState(2);
  const [targetDurationSec, setTargetDurationSec] = useState(90);
  const [aspectRatio, setAspectRatio] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [theme, setTheme] = useState("midnight-purple");
  const [voiceId, setVoiceId] = useState("en-IN-PrabhatNeural");
  const [videoObjective, setVideoObjective] = useState("auto");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [autoRender, setAutoRender] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [generatingVideo, setGeneratingVideo] = useState(false);
  const [savingOverview, setSavingOverview] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");

  const [scan, setScan] = useState<WebsiteScanRecord | null>(null);
  const [renderJob, setRenderJob] = useState<RenderJob | null>(null);
  const [editedOverview, setEditedOverview] = useState<WebsiteOverview>({});
  const [history, setHistory] = useState<WebsiteScanRecord[]>([]);

  const loadHistory = async () => {
    try {
      const d = await apiFetch<{ scans: WebsiteScanRecord[] }>("/api/websites");
      setHistory(d.scans || []);
    } catch {
      // ignore initial empty state
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  // Poll active crawl job or render job using real persisted DB state
  useEffect(() => {
    if (!scan) return;
    const scanActive = scan.status === "queued" || scan.status === "scanning";
    const renderActive =
      renderJob && !["completed", "failed", "cancelled"].includes(renderJob.status);
    if (!scanActive && !renderActive) return;

    const timer = window.setInterval(async () => {
      try {
        const res = await apiFetch<{ scan: WebsiteScanRecord; renderJob: RenderJob | null }>(
          `/api/websites/jobs/${scan._id}`
        );
        setScan(res.scan);
        if (res.renderJob) setRenderJob(res.renderJob);
        if (res.scan.status === "completed") {
          setEditedOverview((prev) =>
            Object.keys(prev).length ? prev : res.scan.overview || { summary: res.scan.companySummary || "" }
          );
          setSelectedProductIds((prev) =>
            prev.length ? prev : (res.scan.productsCatalogue || []).slice(0, 6).map((p) => p.id)
          );
          loadHistory();
        }
        if (res.scan.status === "failed" && res.scan.errorMessage) {
          showError(res.scan.errorMessage, {
            context: "website analysis",
            onRetry: () => handleRetry(res.scan._id),
          });
        }
      } catch {
        // transient network hiccup; next tick retries
      }
    }, 2000);

    return () => window.clearInterval(timer);
  }, [scan, renderJob]);

  const handleAnalyzeAndCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSavedNotice("");
    setRenderJob(null);
    setEditedOverview({});
    try {
      const res = await apiFetch<{ scan: WebsiteScanRecord; deduplicated?: boolean }>("/api/websites/jobs", {
        method: "POST",
        body: JSON.stringify({
          url: url.trim(),
          maxPages,
          maxDepth,
          autoCreateVideo: true,
          autoRender,
          videoObjective,
          targetDurationSec,
          voiceProvider: "edge",
          voiceId,
          theme,
          aspectRatio,
        }),
      });
      setScan(res.scan);
      if (res.scan.overview) setEditedOverview(res.scan.overview);
      if (res.deduplicated) {
        setSavedNotice("An analysis for this website is already running — resumed live status.");
      }
    } catch (err) {
      showError(err, { context: "website analysis" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (!scan) return;
    try {
      const res = await apiFetch<{ scan: WebsiteScanRecord }>(`/api/websites/jobs/${scan._id}/cancel`, {
        method: "POST",
      });
      setScan(res.scan);
    } catch (err) {
      showError(err, { context: "cancelling website scan" });
    }
  };

  const handleRetry = async (scanId: string) => {
    try {
      const res = await apiFetch<{ scan: WebsiteScanRecord }>(`/api/websites/${scanId}/retry`, {
        method: "POST",
      });
      setScan(res.scan);
      setRenderJob(null);
    } catch (err) {
      showError(err, { context: "retrying website analysis" });
    }
  };

  const handleSaveOverview = async () => {
    if (!scan) return;
    setSavingOverview(true);
    try {
      const res = await apiFetch<{ scan: WebsiteScanRecord }>(`/api/websites/${scan._id}/overview`, {
        method: "PUT",
        body: JSON.stringify({
          companyName: scan.companyName,
          companySummary: editedOverview.summary || scan.companySummary,
          overview: editedOverview as Record<string, string>,
        }),
      });
      setScan(res.scan);
      setSavedNotice("Company overview saved.");
      setTimeout(() => setSavedNotice(""), 3000);
    } catch (err) {
      showError(err, { context: "saving company overview" });
    } finally {
      setSavingOverview(false);
    }
  };

  const handleGenerateFromOverview = async (renderNow = false) => {
    if (!scan) return;
    setGeneratingVideo(true);
    try {
      await apiFetch(`/api/websites/${scan._id}/overview`, {
        method: "PUT",
        body: JSON.stringify({
          companyName: scan.companyName,
          companySummary: editedOverview.summary || scan.companySummary,
          overview: editedOverview as Record<string, string>,
        }),
      });
      const res = await apiFetch<{ project: { _id: string }; renderJob?: RenderJob }>(
        `/api/websites/${scan._id}/generate-video`,
        {
          method: "POST",
          body: JSON.stringify({
            targetDurationSec,
            voiceProvider: "edge",
            voiceId,
            theme,
            aspectRatio,
            videoObjective,
            selectedProductIds: selectedProductIds.length ? selectedProductIds : undefined,
            autoRender: renderNow,
          }),
        }
      );
      if (renderNow && res.renderJob) {
        setRenderJob(res.renderJob);
        setScan((prev) => (prev ? { ...prev, projectId: res.project._id, renderJobId: res.renderJob!._id } : prev));
      } else {
        navigate(`/editor?projectId=${res.project._id}`);
      }
    } catch (err) {
      showError(err, { context: "video generation", onRetry: () => handleGenerateFromOverview(renderNow) });
    } finally {
      setGeneratingVideo(false);
    }
  };

  const activeStage = computeActiveStageIndex(scan, renderJob);
  const isBusy = scan?.status === "queued" || scan?.status === "scanning";
  const technologies = Array.isArray(scan?.structuredProfile?.technologies)
    ? (scan!.structuredProfile!.technologies as string[])
    : [];

  return (
    <div className="space-y-6">
      {/* Hero Header */}
      <div className="gs-panel p-6 md:p-8 bg-gradient-to-br from-[#8057F5]/15 via-[#14182A] to-[#3A8DFF]/10 border-[#8057F5]/25">
        <div className="max-w-3xl space-y-2 mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-[#C56AFF] font-medium">
            <Globe className="w-3.5 h-3.5" /> Automated Website-to-Video Engine
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-[#F7F7FC]">
            Turn any website into a professional video.
          </h1>
          <p className="text-sm text-[#969CB3]">
            Paste a website URL. GenScene researches, understands and transforms its content into a complete video.
          </p>
        </div>

        <form onSubmit={handleAnalyzeAndCreate} className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <input
              required
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com"
              className="gs-input flex-1 text-base py-3 px-4"
            />
            <Button type="submit" size="lg" loading={submitting || Boolean(isBusy)} className="px-6 whitespace-nowrap">
              <Sparkles className="w-4 h-4" /> Analyze Website &amp; Create Video
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
            <div>
              <label className="text-[11px] text-[#969CB3] block mb-1">Max Pages</label>
              <input type="number" min={1} max={20} value={maxPages} onChange={(e) => setMaxPages(Number(e.target.value))} className="gs-input w-full text-xs py-1.5" />
            </div>
            <div>
              <label className="text-[11px] text-[#969CB3] block mb-1">Crawl Depth</label>
              <input type="number" min={0} max={3} value={maxDepth} onChange={(e) => setMaxDepth(Number(e.target.value))} className="gs-input w-full text-xs py-1.5" />
            </div>
            <div>
              <label className="text-[11px] text-[#969CB3] block mb-1">Duration (sec)</label>
              <input type="number" min={30} max={360} value={targetDurationSec} onChange={(e) => setTargetDurationSec(Number(e.target.value))} className="gs-input w-full text-xs py-1.5" />
            </div>
            <div>
              <label className="text-[11px] text-[#969CB3] block mb-1">Aspect Ratio</label>
              <select value={aspectRatio} onChange={(e) => setAspectRatio(e.target.value as "16:9" | "9:16" | "1:1")} className="gs-input w-full text-xs py-1.5">
                <option value="16:9">16:9 Landscape</option>
                <option value="9:16">9:16 Portrait</option>
                <option value="1:1">1:1 Square</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[#969CB3] block mb-1">Theme</label>
              <select value={theme} onChange={(e) => setTheme(e.target.value)} className="gs-input w-full text-xs py-1.5">
                {SLIDE_THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[#969CB3] block mb-1">Narrator Voice</label>
              <select value={voiceId} onChange={(e) => setVoiceId(e.target.value)} className="gs-input w-full text-xs py-1.5">
                <option value="en-IN-PrabhatNeural">Prabhat (en-IN)</option>
                <option value="en-IN-NeerjaNeural">Neerja (en-IN)</option>
                <option value="en-US-AndrewNeural">Andrew (en-US)</option>
                <option value="en-US-AriaNeural">Aria (en-US)</option>
                <option value="en-GB-SoniaNeural">Sonia (en-GB)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <label className="text-[11px] text-[#969CB3]">Video Type:</label>
                <select value={videoObjective} onChange={(e) => setVideoObjective(e.target.value)} className="gs-input text-xs py-1 px-2">
                  <option value="auto">Auto-detect from site</option>
                  <option value="product-showcase">Product Showcase</option>
                  <option value="catalogue-highlights">Catalogue Highlights</option>
                  <option value="company-overview">Company Overview</option>
                  <option value="brand-introduction">Brand Introduction</option>
                  <option value="service-introduction">Service Introduction</option>
                  <option value="promotional-overview">Promotional Overview</option>
                  <option value="executive-presentation">Executive Presentation</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[#969CB3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRender}
                  onChange={(e) => setAutoRender(e.target.checked)}
                  className="accent-[#8057F5]"
                />
                Auto-render MP4 immediately
              </label>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#969CB3]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Playwright Chromium + JSON-LD + SSRF-protected · robots.txt compliant
            </span>
          </div>
        </form>
      </div>

      {savedNotice && <AlertBox type="success">{savedNotice}</AlertBox>}

      {/* 11-Stage Genuine Workflow Progress */}
      {scan && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2.5">
                <h3 className="text-base font-semibold">{scan.companyName || scan.domain}</h3>
                <StatusBadge status={renderJob ? renderJob.status : scan.status} />
                {scan.providerUsed && (
                  <span className="text-[11px] px-2 py-0.5 rounded bg-white/5 text-[#969CB3] uppercase">
                    AI: {scan.providerUsed}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#969CB3]">
                {renderJob ? renderJob.stageMessage : scan.stageMessage}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {isBusy && (
                <Button variant="danger" size="sm" onClick={handleCancel}>
                  <StopCircle className="w-3.5 h-3.5" /> Cancel
                </Button>
              )}
              {(scan.status === "failed" || scan.status === "cancelled") && (
                <Button variant="secondary" size="sm" onClick={() => handleRetry(scan._id)}>
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </Button>
              )}
              {scan.projectId && (
                <Link to={`/editor?projectId=${scan.projectId}`}>
                  <Button size="sm"><Film className="w-3.5 h-3.5" /> Open in Video Editor</Button>
                </Link>
              )}
              {renderJob?.status === "completed" && (
                <Link to="/exports">
                  <Button size="sm">View &amp; Download MP4</Button>
                </Link>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-11 gap-1.5">
            {WORKFLOW_STAGES.map((label, idx) => {
              const stepNum = idx + 1;
              const isDone =
                (renderJob?.status === "completed") ||
                (scan.status === "completed" && stepNum <= (scan.projectId && !renderJob ? 7 : activeStage - 1)) ||
                stepNum < activeStage;
              const isCurrent =
                !isDone &&
                stepNum === activeStage &&
                (isBusy || Boolean(renderJob && !["completed", "failed", "cancelled"].includes(renderJob.status)));
              const isFailed = scan.status === "failed" && stepNum === activeStage;
              return (
                <div
                  key={label}
                  className={`p-2 rounded-lg border text-[10px] leading-tight transition-colors ${
                    isDone
                      ? "bg-emerald-500/12 border-emerald-500/35 text-emerald-200"
                      : isCurrent
                      ? "bg-[#8057F5]/20 border-[#8057F5]/60 text-white"
                      : isFailed
                      ? "bg-red-500/15 border-red-500/40 text-red-200"
                      : "bg-white/5 border-white/5 text-[#969CB3]"
                  }`}
                >
                  <div className="flex items-center gap-1 font-semibold mb-0.5">
                    {isDone ? (
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                    ) : isCurrent ? (
                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                    ) : isFailed ? (
                      <XCircle className="w-3 h-3 shrink-0" />
                    ) : (
                      <span>{stepNum}.</span>
                    )}
                  </div>
                  <span className="line-clamp-2">{label}</span>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs pt-1">
            <div className="p-2.5 rounded-xl bg-white/5"><span className="text-[#969CB3] block">Site Type</span><strong className="text-sm capitalize text-[#C56AFF]">{scan.websiteType || "analyzing"}</strong></div>
            <div className="p-2.5 rounded-xl bg-white/5"><span className="text-[#969CB3] block">Pages Extracted</span><strong className="text-base text-emerald-400">{scan.pagesExtracted}/{scan.pagesScanned}</strong></div>
            <div className="p-2.5 rounded-xl bg-white/5"><span className="text-[#969CB3] block">Products Found</span><strong className="text-base">{scan.productsCatalogue?.length ?? 0}</strong></div>
            <div className="p-2.5 rounded-xl bg-white/5"><span className="text-[#969CB3] block">Assets Cached</span><strong className="text-base">{scan.visualAssets?.filter((a) => a.status === "cached").length ?? 0}</strong></div>
            <div className="p-2.5 rounded-xl bg-white/5"><span className="text-[#969CB3] block">Confidence</span><strong className="text-sm capitalize">{scan.extractionConfidence || "—"}</strong></div>
          </div>
          {(scan.extractionMethodsUsed?.length || 0) > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {scan.extractionMethodsUsed!.map((m) => (
                <span key={m} className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[#969CB3]">{m}</span>
              ))}
              {scan.totalItemsReportedText && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                  {scan.totalItemsReportedText}
                </span>
              )}
            </div>
          )}
        </Card>
      )}

      {/* Product Catalogue Human Review Grid (for e-commerce & catalogue sites!) */}
      {scan && scan.status === "completed" && (scan.productsCatalogue?.length || 0) > 0 && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                Extracted Product Catalogue ({selectedProductIds.length} selected of {scan.productsCatalogue!.length})
              </h2>
              <p className="text-xs text-[#969CB3]">
                Real product names, images, verified prices, discounts &amp; availability extracted directly from {scan.domain}.
                {scan.totalItemsReportedText ? ` Page reports: ${scan.totalItemsReportedText}.` : ""}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setSelectedProductIds(scan.productsCatalogue!.slice(0, 8).map((p) => p.id))}>
                Select Top 8
              </Button>
              <Button size="sm" onClick={() => handleGenerateFromOverview(false)} loading={generatingVideo}>
                <Sparkles className="w-3.5 h-3.5" /> Create Product Showcase
              </Button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5 max-h-[520px] overflow-y-auto pr-1">
            {scan.productsCatalogue!.map((prod) => {
              const checked = selectedProductIds.includes(prod.id);
              const sym = prod.currency === "INR" ? "₹" : prod.currency === "USD" ? "$" : prod.currency === "EUR" ? "€" : "";
              const imgSrc = prod.localImageUrl ? apiUrl(prod.localImageUrl) : prod.imageUrl || "";
              return (
                <div
                  key={prod.id}
                  onClick={() =>
                    setSelectedProductIds((prev) =>
                      prev.includes(prod.id) ? prev.filter((x) => x !== prod.id) : [...prev, prod.id]
                    )
                  }
                  className={`cursor-pointer rounded-xl border p-3 transition-all flex flex-col gap-2 ${
                    checked ? "bg-[#8057F5]/15 border-[#8057F5]/60" : "bg-white/5 border-white/10 hover:border-white/25"
                  }`}
                >
                  <div className="h-32 rounded-lg bg-white flex items-center justify-center p-2 relative overflow-hidden">
                    {imgSrc ? (
                      <img src={imgSrc} alt={prod.name} className="max-h-full max-w-full object-contain" />
                    ) : (
                      <span className="text-[11px] text-slate-400">No image</span>
                    )}
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {}}
                      className="absolute top-2 left-2 accent-[#8057F5]"
                    />
                    {prod.discountText && (
                      <span className="absolute top-2 right-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white">
                        {prod.discountText}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold line-clamp-2">{prod.name}</div>
                    {prod.brand && <div className="text-[10px] text-[#969CB3] mt-0.5">{prod.brand}{prod.sku ? ` · ${prod.sku}` : ""}</div>}
                  </div>
                  <div className="flex items-baseline gap-2">
                    {prod.currentPrice !== null && prod.currentPrice !== undefined && (
                      <span className="text-sm font-bold text-[#C56AFF]">
                        {sym}{Number(prod.currentPrice).toLocaleString("en-IN")}
                      </span>
                    )}
                    {prod.originalPrice && prod.originalPrice > Number(prod.currentPrice || 0) && (
                      <span className="text-[11px] text-[#969CB3] line-through">
                        {sym}{Number(prod.originalPrice).toLocaleString("en-IN")}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[#969CB3]">
                    <span>{prod.availability || prod.extractionSource}</span>
                    {prod.productUrl && (
                      <a
                        href={prod.productUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-[#3A8DFF] hover:underline"
                      >
                        Source ↗
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Editable 10-Section Company Overview + Source Reference Panel */}
      {scan && scan.status === "completed" && (
        <div className="grid lg:grid-cols-3 gap-5">
          <Card className="lg:col-span-2 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Company Overview</h2>
                <p className="text-xs text-[#969CB3]">
                  Review and refine the extracted profile before generating or regenerating your video.
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={handleSaveOverview} loading={savingOverview}>
                  Save Overview
                </Button>
                <Button size="sm" onClick={() => handleGenerateFromOverview(false)} loading={generatingVideo}>
                  <Sparkles className="w-3.5 h-3.5" /> Generate Video From Overview
                </Button>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              {OVERVIEW_FIELDS.map((field) => (
                <div key={field.key} className={field.key === "summary" || field.key === "productsAndServices" ? "sm:col-span-2" : ""}>
                  <label className="text-xs text-[#969CB3] block mb-1">{field.label}</label>
                  <textarea
                    rows={field.rows || 2}
                    value={editedOverview[field.key] ?? scan.overview?.[field.key] ?? ""}
                    onChange={(e) => setEditedOverview((prev) => ({ ...prev, [field.key]: e.target.value }))}
                    placeholder="Not published on website"
                    className="gs-input w-full text-xs"
                  />
                </div>
              ))}
            </div>

            {((scan.missingInfoWarnings?.length || 0) > 0 || (scan.conflictingInfo?.length || 0) > 0) && (
              <AlertBox type="warning">
                <div className="font-semibold flex items-center gap-1.5 mb-1">
                  <AlertTriangle className="w-4 h-4" /> Content Quality &amp; Verification Notes
                </div>
                <ul className="list-disc pl-5 space-y-0.5 text-xs">
                  {(scan.missingInfoWarnings || []).map((w, i) => <li key={`m-${i}`}>{w}</li>)}
                  {(scan.conflictingInfo || []).map((c, i) => <li key={`c-${i}`}><strong>Conflict:</strong> {c}</li>)}
                </ul>
              </AlertBox>
            )}
          </Card>

          <div className="space-y-5">
            <Card className="space-y-3">
              <h3 className="text-sm font-semibold">Extracted Highlights</h3>
              {scan.industry && (
                <div className="text-xs"><span className="text-[#969CB3]">Industry:</span> <strong>{scan.industry}</strong></div>
              )}
              {scan.tagline && (
                <div className="text-xs"><span className="text-[#969CB3]">Tagline:</span> {scan.tagline}</div>
              )}
              {scan.services?.length > 0 && (
                <div>
                  <div className="text-[11px] uppercase text-[#969CB3] mb-1.5">Services</div>
                  <div className="flex flex-wrap gap-1.5">
                    {scan.services.slice(0, 10).map((s, i) => (
                      <span key={i} className="px-2 py-0.5 rounded-lg bg-[#8057F5]/15 border border-[#8057F5]/30 text-[11px]">{s}</span>
                    ))}
                  </div>
                </div>
              )}
              {technologies.length > 0 && (
                <div>
                  <div className="text-[11px] uppercase text-[#969CB3] mb-1.5">Technologies</div>
                  <div className="flex flex-wrap gap-1.5">
                    {technologies.slice(0, 10).map((t, i) => (
                      <span key={i} className="px-2 py-0.5 rounded-lg bg-[#3A8DFF]/15 border border-[#3A8DFF]/30 text-[11px]">{t}</span>
                    ))}
                  </div>
                </div>
              )}
              {(scan.contactInfo?.emails?.length || 0) > 0 && (
                <div className="text-xs text-[#969CB3]">
                  Public email: <span className="text-[#F7F7FC]">{scan.contactInfo!.emails.join(", ")}</span>
                </div>
              )}
            </Card>

            <Card className="space-y-3">
              <h3 className="text-sm font-semibold">Source References ({scan.pages.length})</h3>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {scan.pages.map((p, i) => (
                  <div key={i} className="p-2.5 rounded-xl bg-white/5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium truncate">{p.title || p.url}</span>
                      <a href={p.url} target="_blank" rel="noreferrer" className="text-[#3A8DFF] shrink-0">
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                    <div className="text-[#969CB3] truncate text-[11px]">{p.url}</div>
                    <div className="flex justify-between text-[11px] mt-1">
                      <span className={p.status === "ok" ? "text-emerald-400" : "text-amber-400"}>{p.status}</span>
                      <span>{p.wordCount} words</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Analysis History */}
      {history.length > 0 && (
        <Card className="space-y-3">
          <h3 className="text-sm font-semibold">Recent Website Analyses</h3>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
            {history.slice(0, 6).map((h) => (
              <button
                key={h._id}
                onClick={() => {
                  setScan(h);
                  setEditedOverview(h.overview || { summary: h.companySummary || "" });
                  setSelectedProductIds((h.productsCatalogue || []).slice(0, 6).map((p) => p.id));
                  setRenderJob(null);
                }}
                className="text-left p-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium truncate">{h.companyName || h.domain}</span>
                  <StatusBadge status={h.status} />
                </div>
                <div className="text-xs text-[#969CB3] truncate mt-1">{h.url}</div>
                <div className="text-[11px] text-[#969CB3] mt-1">
                  {h.pagesExtracted}/{h.pagesScanned} pages extracted {h.industry ? `· ${h.industry}` : ""}
                </div>
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};
