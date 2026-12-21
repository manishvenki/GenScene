import React, { useEffect, useState } from "react";
import { Subtitles, Upload, Download, Save } from "lucide-react";
import { apiFetch, withAuthToken } from "../lib/api";
import { Project, SubtitleCue, SubtitleRecord } from "../types";
import { AlertBox, Button, Card, PageHeader } from "../components/ui";
import { useErrorModal } from "../context/ErrorContext";

export const SubtitleStudioPage: React.FC = () => {
  const { showError } = useErrorModal();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [sub, setSub] = useState<SubtitleRecord | null>(null);
  const [cues, setCues] = useState<SubtitleCue[]>([]);
  const [engine, setEngine] = useState<"groq" | "whisper">("groq");
  const [language, setLanguage] = useState("en");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{ projects: Project[] }>("/api/projects").then((d) => {
      setProjects(d.projects || []);
      if (d.projects?.[0]) setProjectId(d.projects[0]._id);
    });
  }, []);

  useEffect(() => {
    if (!projectId) return;
    apiFetch<{ subtitle: SubtitleRecord | null }>(`/api/subtitles/project/${projectId}`)
      .then((d) => {
        setSub(d.subtitle);
        setCues(d.subtitle?.cues || []);
      })
      .catch(() => {});
  }, [projectId]);

  const handleTranscribe = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("engine", engine);
      fd.append("language", language);
      if (projectId) fd.append("projectId", projectId);
      const res = await apiFetch<{ cues: SubtitleCue[]; subtitle: SubtitleRecord | null }>("/api/subtitles/transcribe", {
        method: "POST",
        body: fd,
      });
      setCues(res.cues || []);
      if (res.subtitle) setSub(res.subtitle);
      setMessage(`Transcribed ${res.cues.length} synchronized subtitle cues via ${engine}.`);
    } catch (err) {
      setError("");
      showError(err, { context: "audio transcription" });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCues = async () => {
    if (!projectId) return;
    setLoading(true);
    setError("");
    try {
      const { subtitle } = await apiFetch<{ subtitle: SubtitleRecord }>(`/api/subtitles/project/${projectId}`, {
        method: "PUT",
        body: JSON.stringify({ language, cues }),
      });
      setSub(subtitle);
      setMessage("Subtitles saved and SRT/VTT regenerated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subtitle Studio"
        subtitle="Transcribe audio/video via Groq Whisper or local Faster-Whisper, edit timing, and export SRT/VTT."
      />
      {error && <AlertBox type="error">{error}</AlertBox>}
      {message && <AlertBox type="success">{message}</AlertBox>}

      <div className="grid lg:grid-cols-3 gap-5">
        <Card className="space-y-4 h-fit">
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Project</label>
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="gs-input w-full">
              {projects.map((p) => <option key={p._id} value={p._id}>{p.title}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Transcription Engine</label>
            <select value={engine} onChange={(e) => setEngine(e.target.value as "groq" | "whisper")} className="gs-input w-full">
              <option value="groq">Groq Whisper (whisper-large-v3-turbo)</option>
              <option value="whisper">Faster-Whisper (Local Offline)</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Language Code</label>
            <input value={language} onChange={(e) => setLanguage(e.target.value)} className="gs-input w-full" placeholder="en" />
          </div>
          <label className="flex flex-col items-center justify-center p-5 rounded-xl border border-dashed border-white/20 hover:border-[#8057F5] cursor-pointer bg-white/5">
            <Upload className="w-5 h-5 text-[#8057F5] mb-1.5" />
            <span className="text-xs font-medium">Upload Audio / Video to Transcribe</span>
            <input type="file" accept="audio/*,video/*" onChange={handleTranscribe} className="hidden" />
          </label>
          {sub && (
            <div className="flex gap-2">
              <a href={withAuthToken(`/api/subtitles/download/${sub._id}/srt`)} className="flex-1">
                <Button variant="secondary" size="sm" className="w-full"><Download className="w-3.5 h-3.5" /> SRT</Button>
              </a>
              <a href={withAuthToken(`/api/subtitles/download/${sub._id}/vtt`)} className="flex-1">
                <Button variant="secondary" size="sm" className="w-full"><Download className="w-3.5 h-3.5" /> VTT</Button>
              </a>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-2"><Subtitles className="w-4 h-4 text-[#3A8DFF]" /> Subtitle Cues ({cues.length})</h3>
            <Button size="sm" onClick={handleSaveCues} loading={loading} disabled={!projectId}>
              <Save className="w-3.5 h-3.5" /> Save Cues
            </Button>
          </div>
          {!cues.length ? (
            <div className="text-sm text-[#969CB3] py-12 text-center">
              Render a project or transcribe an audio/video file to inspect and edit synchronized cues.
            </div>
          ) : (
            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {cues.map((cue, idx) => (
                <div key={cue.id} className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-white/5">
                  <div className="col-span-2">
                    <input
                      type="number"
                      step={0.1}
                      value={cue.start}
                      onChange={(e) => setCues((prev) => prev.map((c, i) => (i === idx ? { ...c, start: Number(e.target.value) } : c)))}
                      className="gs-input w-full text-xs py-1"
                    />
                  </div>
                  <div className="col-span-2">
                    <input
                      type="number"
                      step={0.1}
                      value={cue.end}
                      onChange={(e) => setCues((prev) => prev.map((c, i) => (i === idx ? { ...c, end: Number(e.target.value) } : c)))}
                      className="gs-input w-full text-xs py-1"
                    />
                  </div>
                  <div className="col-span-8">
                    <input
                      value={cue.text}
                      onChange={(e) => setCues((prev) => prev.map((c, i) => (i === idx ? { ...c, text: e.target.value } : c)))}
                      className="gs-input w-full text-xs py-1"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
