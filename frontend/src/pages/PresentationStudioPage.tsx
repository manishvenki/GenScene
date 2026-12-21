import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Presentation, Sparkles } from "lucide-react";
import { apiFetch } from "../lib/api";
import { SLIDE_THEMES } from "../lib/utils";
import { AlertBox, Button, Card, PageHeader } from "../components/ui";
import { useErrorModal } from "../context/ErrorContext";

const DECK_TYPES = [
  "Corporate presentation",
  "Company profile",
  "Technical presentation",
  "Data presentation",
  "Project overview",
  "Training presentation",
  "Executive briefing",
];

export const PresentationStudioPage: React.FC = () => {
  const navigate = useNavigate();
  const { showError } = useErrorModal();
  const [title, setTitle] = useState("");
  const [deckType, setDeckType] = useState(DECK_TYPES[0]);
  const [outline, setOutline] = useState("");
  const [theme, setTheme] = useState("midnight-purple");
  const [slideCount, setSlideCount] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleBuild = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { project } = await apiFetch<{ project: { _id: string } }>("/api/projects", {
        method: "POST",
        body: JSON.stringify({
          title,
          description: outline,
          projectType: "presentation",
          category: deckType,
          theme,
          aspectRatio: "16:9",
          resolution: "1920x1080",
          durationTargetSec: slideCount * 12,
        }),
      });
      await apiFetch("/api/generate/storyboard", {
        method: "POST",
        body: JSON.stringify({
          projectId: project._id,
          mode: "presentation",
          topic: title,
          purpose: `${deckType} structured with cover, agenda, key points, diagrams, process flow, and conclusion.`,
          additionalContext: outline,
          sceneCount: slideCount,
          durationTargetSec: slideCount * 12,
        }),
      });
      navigate(`/editor?projectId=${project._id}`);
    } catch (err) {
      setError("");
      showError(err, { context: "presentation creation" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Presentation Studio"
        subtitle="Build polished Remotion slide decks with animated agenda, cards, charts, process flows, and narration."
      />
      {error && <AlertBox type="error">{error}</AlertBox>}

      <form onSubmit={handleBuild} className="grid lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 space-y-4">
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Presentation Title *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} className="gs-input w-full" placeholder="e.g. Q4 Cloud Modernization Executive Briefing" />
          </div>
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Deck Outline / Key Content</label>
            <textarea rows={7} value={outline} onChange={(e) => setOutline(e.target.value)} className="gs-input w-full" placeholder="Paste key bullet points, metrics, or agenda items..." />
          </div>
          <div>
            <label className="text-xs text-[#969CB3] block mb-2">Choose Visual Theme</label>
            <div className="grid sm:grid-cols-3 gap-3">
              {SLIDE_THEMES.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setTheme(t.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${theme === t.id ? "border-[#8057F5] ring-1 ring-[#8057F5]" : "border-white/10"}`}
                  style={{ background: t.bg, color: t.text }}
                >
                  <div className="flex gap-1.5 mb-2">
                    <span className="w-3.5 h-3.5 rounded-full" style={{ background: t.primary }} />
                    <span className="w-3.5 h-3.5 rounded-full" style={{ background: t.secondary }} />
                    <span className="w-3.5 h-3.5 rounded-full" style={{ background: t.accent }} />
                  </div>
                  <div className="text-xs font-semibold">{t.name}</div>
                </button>
              ))}
            </div>
          </div>
        </Card>

        <Card className="space-y-4 h-fit">
          <div className="flex items-center gap-2 text-sm font-semibold"><Presentation className="w-4 h-4 text-[#3A8DFF]" /> Deck Settings</div>
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Presentation Type</label>
            <select value={deckType} onChange={(e) => setDeckType(e.target.value)} className="gs-input w-full">
              {DECK_TYPES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Number of Slides</label>
            <input type="number" min={5} max={14} value={slideCount} onChange={(e) => setSlideCount(Number(e.target.value))} className="gs-input w-full" />
          </div>
          <Button type="submit" className="w-full" size="lg" loading={loading}>
            <Sparkles className="w-4 h-4" /> Build Slide Deck Video
          </Button>
        </Card>
      </form>
    </div>
  );
};
