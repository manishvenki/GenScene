import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { apiFetch } from "../lib/api";
import { SLIDE_THEMES, VIDEO_CATEGORIES } from "../lib/utils";
import { AlertBox, Button, Card, PageHeader } from "../components/ui";
import { useErrorModal } from "../context/ErrorContext";

export const AiVideoGeneratorPage: React.FC = () => {
  const navigate = useNavigate();
  const { showError } = useErrorModal();
  const [topic, setTopic] = useState("");
  const [purpose, setPurpose] = useState("");
  const [category, setCategory] = useState(VIDEO_CATEGORIES[0]);
  const [audience, setAudience] = useState("Business owners, startups, enterprises and professionals");
  const [tone, setTone] = useState("Formal, professional, confident and informative");
  const [duration, setDuration] = useState(120);
  const [sceneCount, setSceneCount] = useState(10);
  const [language, setLanguage] = useState("English");
  const [aspectRatio, setAspectRatio] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [theme, setTheme] = useState("midnight-purple");
  const [provider, setProvider] = useState<"gemini" | "groq">("gemini");
  const [voiceId, setVoiceId] = useState("en-IN-PrabhatNeural");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const resolutionMap = { "16:9": "1920x1080", "9:16": "1080x1920", "1:1": "1080x1080" } as const;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { project } = await apiFetch<{ project: { _id: string } }>("/api/projects", {
        method: "POST",
        body: JSON.stringify({
          title: topic,
          description: purpose,
          projectType: "ai_generator",
          category,
          audience,
          tone,
          durationTargetSec: duration,
          language,
          aspectRatio,
          resolution: resolutionMap[aspectRatio],
          theme,
          voiceProvider: "edge",
          voiceId,
        }),
      });
      await apiFetch("/api/generate/storyboard", {
        method: "POST",
        body: JSON.stringify({
          projectId: project._id,
          topic,
          purpose,
          mode: "ai_generator",
          sceneCount,
          durationTargetSec: duration,
          tone,
          audience,
          language,
          provider,
        }),
      });
      navigate(`/editor?projectId=${project._id}`);
    } catch (err) {
      setError("");
      showError(err, { context: "AI video generation" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Video Generator"
        subtitle="Turn any topic or brief into a complete script, scene-by-scene storyboard, animated slides, and narrated MP4."
      />
      {error && <AlertBox type="error">{error}</AlertBox>}

      <form onSubmit={handleGenerate} className="grid lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 space-y-4">
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Video Topic / Title *</label>
            <input
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Enterprise Cloud Modernization Overview"
              className="gs-input w-full"
            />
          </div>
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Video Purpose & Key Talking Points</label>
            <textarea
              rows={5}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Describe the objective, key topics, and any facts the video must cover..."
              className="gs-input w-full"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-[#969CB3] block mb-1.5">Video Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="gs-input w-full">
                {VIDEO_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-[#969CB3] block mb-1.5">Target Audience</label>
              <input value={audience} onChange={(e) => setAudience(e.target.value)} className="gs-input w-full" />
            </div>
            <div>
              <label className="text-xs text-[#969CB3] block mb-1.5">Tone</label>
              <input value={tone} onChange={(e) => setTone(e.target.value)} className="gs-input w-full" />
            </div>
            <div>
              <label className="text-xs text-[#969CB3] block mb-1.5">Language</label>
              <input value={language} onChange={(e) => setLanguage(e.target.value)} className="gs-input w-full" />
            </div>
          </div>
        </Card>

        <Card className="space-y-4 h-fit">
          <h3 className="text-sm font-semibold">Production Settings</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-[#969CB3] block mb-1.5">Duration (sec)</label>
              <input type="number" min={20} max={600} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="gs-input w-full" />
            </div>
            <div>
              <label className="text-xs text-[#969CB3] block mb-1.5">Scenes</label>
              <input type="number" min={4} max={16} value={sceneCount} onChange={(e) => setSceneCount(Number(e.target.value))} className="gs-input w-full" />
            </div>
          </div>
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Aspect Ratio</label>
            <div className="grid grid-cols-3 gap-2">
              {(["16:9", "9:16", "1:1"] as const).map((r) => (
                <button
                  type="button"
                  key={r}
                  onClick={() => setAspectRatio(r)}
                  className={`py-2 rounded-xl text-xs font-medium border ${aspectRatio === r ? "bg-[#8057F5]/25 border-[#8057F5] text-white" : "bg-white/5 border-white/10 text-[#969CB3]"}`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Visual Theme</label>
            <select value={theme} onChange={(e) => setTheme(e.target.value)} className="gs-input w-full">
              {SLIDE_THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">AI Provider</label>
            <select value={provider} onChange={(e) => setProvider(e.target.value as "gemini" | "groq")} className="gs-input w-full">
              <option value="gemini">Google Gemini (Primary)</option>
              <option value="groq">Groq (Fast Inference)</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Narrator Voice</label>
            <select value={voiceId} onChange={(e) => setVoiceId(e.target.value)} className="gs-input w-full">
              <option value="en-IN-PrabhatNeural">Prabhat (Indian English, Male)</option>
              <option value="en-IN-NeerjaNeural">Neerja (Indian English, Female)</option>
              <option value="en-US-AndrewNeural">Andrew (US English, Male)</option>
              <option value="en-US-EmmaNeural">Emma (US English, Female)</option>
              <option value="en-GB-RyanNeural">Ryan (UK English, Male)</option>
              <option value="en-GB-SoniaNeural">Sonia (UK English, Female)</option>
            </select>
          </div>
          <Button type="submit" className="w-full" size="lg" loading={loading}>
            <Sparkles className="w-4 h-4" /> Generate Script & Storyboard
          </Button>
        </Card>
      </form>
    </div>
  );
};
