import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardCheck, Sparkles, FileText } from "lucide-react";
import { apiFetch } from "../lib/api";
import { AlertBox, Button, Card, PageHeader } from "../components/ui";
import { useErrorModal } from "../context/ErrorContext";

export const SopStudioPage: React.FC = () => {
  const navigate = useNavigate();
  const { showError } = useErrorModal();
  const [title, setTitle] = useState("");
  const [procedureText, setProcedureText] = useState("");
  const [sourceDocId, setSourceDocId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadSampleSop = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ document: { _id: string }; extracted: { title: string; fullText: string } }>(
        "/api/documents/load-sample",
        { method: "POST", body: JSON.stringify({ sample: "sop" }) }
      );
      setSourceDocId(res.document._id);
      setTitle(res.extracted.title || "SOP-014: Production Release & Rollback Procedure");
      setProcedureText(res.extracted.fullText);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sample SOP");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { project } = await apiFetch<{ project: { _id: string } }>("/api/projects", {
        method: "POST",
        body: JSON.stringify({
          title,
          description: procedureText.slice(0, 500),
          projectType: "sop",
          category: "SOP training",
          theme: "corporate-slate",
          durationTargetSec: 120,
          sourceIds: sourceDocId ? [sourceDocId] : [],
          voiceProvider: "edge",
          voiceId: "en-GB-SoniaNeural",
        }),
      });
      await apiFetch("/api/generate/storyboard", {
        method: "POST",
        body: JSON.stringify({
          projectId: project._id,
          mode: "sop",
          topic: title,
          sourceDocumentIds: sourceDocId ? [sourceDocId] : [],
          additionalContext: procedureText,
          sceneCount: 9,
          durationTargetSec: 120,
          tone: "Clear, formal, instructional and compliance-focused",
        }),
      });
      navigate(`/editor?projectId=${project._id}`);
    } catch (err) {
      setError("");
      showError(err, { context: "SOP video generation" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="SOP Studio"
        subtitle="Generate formal training videos with numbered steps, process flows, warnings, responsibilities, and animated checklists."
        actions={
          <Button variant="secondary" size="sm" onClick={loadSampleSop} loading={loading}>
            <FileText className="w-4 h-4 text-emerald-400" /> Load SOP Template
          </Button>
        }
      />
      {error && <AlertBox type="error">{error}</AlertBox>}

      <form onSubmit={handleGenerate} className="grid lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 space-y-4">
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">SOP Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="gs-input w-full" placeholder="e.g. SOP-014: Production Release & Rollback Procedure" />
          </div>
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Procedure Content (steps, prerequisites, warnings, checklist)</label>
            <textarea required rows={11} value={procedureText} onChange={(e) => setProcedureText(e.target.value)} className="gs-input w-full font-mono text-xs" placeholder="Paste your SOP text or click Load SOP Template..." />
          </div>
        </Card>

        <Card className="space-y-4 h-fit">
          <div className="flex items-center gap-2 text-sm font-semibold"><ClipboardCheck className="w-4 h-4 text-emerald-400" /> SOP Output Includes</div>
          <ul className="space-y-2 text-xs text-[#969CB3]">
            <li>• Title, Objective & Scope</li>
            <li>• Prerequisites & Required Tools</li>
            <li>• Numbered Step-by-Step Procedure</li>
            <li>• Process Flow Diagrams</li>
            <li>• Warning & Compliance Callouts</li>
            <li>• Roles & Responsibilities</li>
            <li>• Animated Final Checklist</li>
          </ul>
          <AlertBox type="info">Exact procedure requirements from your source are preserved without inventing steps.</AlertBox>
          <Button type="submit" className="w-full" size="lg" loading={loading}>
            <Sparkles className="w-4 h-4" /> Generate SOP Video
          </Button>
        </Card>
      </form>
    </div>
  );
};
