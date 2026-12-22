import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  Play, Pause, Undo2, Redo2, Scissors, Copy, Trash2, Plus, Sparkles,
  Volume2, ArrowLeft, ArrowRight, Save, Film, Mic,
} from "lucide-react";
import { apiFetch, withAuthToken } from "../lib/api";
import { formatDuration, SLIDE_THEMES } from "../lib/utils";
import { Project, RenderJob, Scene } from "../types";
import { AlertBox, Button, StatusBadge } from "../components/ui";
import { useErrorModal } from "../context/ErrorContext";
import { SlidePreview } from "../components/video/SlidePreview";

export const VideoEditorPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const { showError } = useErrorModal();
  const projectId = params.get("projectId") || "";

  const [projects, setProjects] = useState<Project[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [historyPast, setHistoryPast] = useState<Scene[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<Scene[][]>([]);
  const [playing, setPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [saving, setSaving] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [renderQuality, setRenderQuality] = useState<"fast" | "balanced" | "high">("balanced");
  const [activeJob, setActiveJob] = useState<RenderJob | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [regenInstruction, setRegenInstruction] = useState("");
  const [audioPreviewUrl, setAudioPreviewUrl] = useState("");
  const timerRef = useRef<number | null>(null);

  const loadProject = useCallback(async (id: string) => {
    const data = await apiFetch<{ project: Project; scenes: Scene[]; renderJobs: RenderJob[] }>(`/api/projects/${id}`);
    setProject(data.project);
    setScenes(data.scenes || []);
    setSelectedId((prev) => (data.scenes.some((s) => s._id === prev) ? prev : data.scenes[0]?._id || ""));
    const latest = data.renderJobs?.[0];
    if (latest) setActiveJob(latest);
  }, []);

  useEffect(() => {
    apiFetch<{ projects: Project[] }>("/api/projects").then((d) => {
      setProjects(d.projects || []);
      if (!projectId && d.projects?.[0]) {
        setParams({ projectId: d.projects[0]._id }, { replace: true });
      }
    });
  }, [projectId, setParams]);

  useEffect(() => {
    if (projectId) loadProject(projectId).catch((e) => setError(e.message));
  }, [projectId, loadProject]);

  // Poll active render job
  useEffect(() => {
    if (!activeJob || ["completed", "failed", "cancelled"].includes(activeJob.status)) return;
    const iv = window.setInterval(async () => {
      try {
        const { job } = await apiFetch<{ job: RenderJob }>(`/api/renders/${activeJob._id}`);
        setActiveJob(job);
        if (["completed", "failed", "cancelled"].includes(job.status) && projectId) {
          await loadProject(projectId);
        }
      } catch {
        // ignore transient poll error
      }
    }, 2000);
    return () => window.clearInterval(iv);
  }, [activeJob, projectId, loadProject]);

  const totalDur = scenes.reduce((acc, s) => acc + (s.durationSec || 8), 0);

  // Playback scrubber simulation
  useEffect(() => {
    if (!playing) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      return;
    }
    timerRef.current = window.setInterval(() => {
      setPlayheadSec((prev) => {
        const next = prev + 0.1;
        if (next >= totalDur) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
    }, 100);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [playing, totalDur]);

  const selectedScene = scenes.find((s) => s._id === selectedId) || null;

  const pushHistory = (snapshot: Scene[]) => {
    setHistoryPast((p) => [...p.slice(-19), snapshot]);
    setHistoryFuture([]);
  };

  const updateLocalScene = (id: string, patch: Partial<Scene>) => {
    pushHistory(scenes);
    setScenes((prev) => prev.map((s) => (s._id === id ? { ...s, ...patch } : s)));
  };

  const handleSaveScene = async () => {
    if (!selectedScene) return;
    setSaving(true);
    setError("");
    try {
      const { scene } = await apiFetch<{ scene: Scene }>(`/api/scenes/${selectedScene._id}`, {
        method: "PUT",
        body: JSON.stringify(selectedScene),
      });
      setScenes((prev) => prev.map((s) => (s._id === scene._id ? scene : s)));
      setMessage("Scene saved to database.");
      setTimeout(() => setMessage(""), 2500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleUndo = async () => {
    if (!historyPast.length) return;
    const prev = historyPast[historyPast.length - 1];
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [scenes, ...f]);
    setScenes(prev);
  };

  const handleRedo = async () => {
    if (!historyFuture.length) return;
    const next = historyFuture[0];
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [...p, scenes]);
    setScenes(next);
  };

  const handleAddScene = async () => {
    if (!project) return;
    try {
      const { scene } = await apiFetch<{ scene: Scene }>("/api/scenes", {
        method: "POST",
        body: JSON.stringify({
          projectId: project._id,
          title: "New Scene",
          subtitle: "Supporting statement",
          layout: "title-bullets",
          bullets: ["Key point one", "Key point two"],
          narration: "Here is a new scene added in the GenScene Video Editor.",
          durationSec: 8,
        }),
      });
      setScenes((prev) => [...prev, scene]);
      setSelectedId(scene._id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Add scene failed");
    }
  };

  const handleDuplicate = async () => {
    if (!selectedScene) return;
    const { scene } = await apiFetch<{ scene: Scene }>(`/api/scenes/${selectedScene._id}/duplicate`, { method: "POST" });
    setScenes((prev) => [...prev, scene]);
    setSelectedId(scene._id);
  };

  const handleSplit = async () => {
    if (!selectedScene || !project) return;
    await apiFetch(`/api/scenes/${selectedScene._id}/split`, { method: "POST" });
    await loadProject(project._id);
    setMessage("Scene split into two clips.");
  };

  const handleDelete = async () => {
    if (!selectedScene || !project) return;
    await apiFetch(`/api/scenes/${selectedScene._id}`, { method: "DELETE" });
    await loadProject(project._id);
  };

  const handleMove = async (dir: -1 | 1) => {
    if (!selectedScene || !project) return;
    const idx = scenes.findIndex((s) => s._id === selectedScene._id);
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= scenes.length) return;
    const copy = [...scenes];
    const [item] = copy.splice(idx, 1);
    copy.splice(swapIdx, 0, item);
    const { scenes: ordered } = await apiFetch<{ scenes: Scene[] }>("/api/scenes/reorder", {
      method: "PUT",
      body: JSON.stringify({ projectId: project._id, orderedIds: copy.map((s) => s._id) }),
    });
    setScenes(ordered);
  };

  const handleRegenerateScene = async () => {
    if (!selectedScene) return;
    setSaving(true);
    setError("");
    try {
      const { scene } = await apiFetch<{ scene: Scene }>(`/api/scenes/${selectedScene._id}/regenerate`, {
        method: "POST",
        body: JSON.stringify({ instruction: regenInstruction || "Make this slide sharper and more executive." }),
      });
      setScenes((prev) => prev.map((s) => (s._id === scene._id ? scene : s)));
      setMessage("Scene regenerated with Gemini AI.");
      setRegenInstruction("");
    } catch (e) {
      setError("");
      showError(e, { context: "scene regeneration", onRetry: handleRegenerateScene });
    } finally {
      setSaving(false);
    }
  };

  const handleSynthesizeScene = async () => {
    if (!selectedScene) return;
    setSaving(true);
    setError("");
    try {
      const res = await apiFetch<{ scene: Scene; audioUrl: string }>(`/api/scenes/${selectedScene._id}/synthesize`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setScenes((prev) => prev.map((s) => (s._id === res.scene._id ? res.scene : s)));
      const filePart = res.audioUrl.replace("/api/voices/audio/", "");
      setAudioPreviewUrl(withAuthToken(`/api/voices/stream?file=${encodeURIComponent(filePart)}`));
      setMessage(`Voice generated (${res.scene.audioDurationSec?.toFixed(1)}s).`);
    } catch (e) {
      setError("");
      showError(e, { context: "voice synthesis", onRetry: handleSynthesizeScene });
    } finally {
      setSaving(false);
    }
  };

  const handleRender = async () => {
    if (!project) return;
    setRendering(true);
    setError("");
    try {
      const { job } = await apiFetch<{ job: RenderJob }>("/api/renders/start", {
        method: "POST",
        body: JSON.stringify({
          projectId: project._id,
          resolution: project.resolution,
          fps: project.fps,
          quality: renderQuality,
          burnSubtitles: project.subtitleEnabled,
          includeMusic: project.musicEnabled,
          incrementalEnabled: true,
        }),
      });
      setActiveJob(job);
      setMessage("Rendering started with Remotion + FFmpeg!");
    } catch (e) {
      setError("");
      showError(e, { context: "video rendering", onRetry: handleRender });
    } finally {
      setRendering(false);
    }
  };

  const updateTheme = async (themeId: string) => {
    if (!project) return;
    const { project: updated } = await apiFetch<{ project: Project }>(`/api/projects/${project._id}`, {
      method: "PUT",
      body: JSON.stringify({ theme: themeId }),
    });
    setProject(updated);
  };

  const updateAspectRatio = async (aspectRatio: "16:9" | "9:16" | "1:1") => {
    if (!project) return;
    const resolution = aspectRatio === "9:16" ? "1080x1920" : aspectRatio === "1:1" ? "1080x1080" : "1920x1080";
    const { project: updated } = await apiFetch<{ project: Project }>(`/api/projects/${project._id}`, {
      method: "PUT",
      body: JSON.stringify({ aspectRatio, resolution }),
    });
    setProject(updated);
  };

  // Determine scene under playhead for live scrubbing
  let sceneAtPlayhead = selectedScene;
  if (playing && scenes.length) {
    let acc = 0;
    for (const s of scenes) {
      acc += s.durationSec || 8;
      if (playheadSec <= acc) {
        sceneAtPlayhead = s;
        break;
      }
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="gs-panel p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <select
            value={projectId}
            onChange={(e) => setParams({ projectId: e.target.value })}
            className="gs-input text-xs py-1.5 max-w-[260px]"
          >
            <option value="">Select Project...</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>{p.title}</option>
            ))}
          </select>
          {project && <StatusBadge status={project.status} />}
          {project && (
            <>
              <select value={project.theme} onChange={(e) => updateTheme(e.target.value)} className="gs-input text-xs py-1.5">
                {SLIDE_THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <select
                value={project.aspectRatio}
                onChange={(e) => updateAspectRatio(e.target.value as "16:9" | "9:16" | "1:1")}
                className="gs-input text-xs py-1.5"
                title="Video frame aspect ratio"
              >
                <option value="16:9">16:9 (1080p)</option>
                <option value="9:16">9:16 (Reel)</option>
                <option value="1:1">1:1 (Square)</option>
              </select>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="ghost" size="sm" onClick={handleUndo} disabled={!historyPast.length} title="Undo"><Undo2 className="w-4 h-4" /></Button>
          <Button variant="ghost" size="sm" onClick={handleRedo} disabled={!historyFuture.length} title="Redo"><Redo2 className="w-4 h-4" /></Button>
          <Button variant="secondary" size="sm" onClick={handleSaveScene} loading={saving} disabled={!selectedScene}><Save className="w-3.5 h-3.5" /> Save</Button>
          <select
            value={renderQuality}
            onChange={(e) => setRenderQuality(e.target.value as "fast" | "balanced" | "high")}
            className="gs-input text-xs py-1.5"
            title="Encoding preset"
          >
            <option value="fast">Fast (CRF 26)</option>
            <option value="balanced">Balanced (CRF 22)</option>
            <option value="high">High Quality (CRF 19)</option>
          </select>
          <Button size="sm" onClick={handleRender} loading={rendering} disabled={!scenes.length}><Film className="w-3.5 h-3.5" /> Render MP4</Button>
        </div>
      </div>

      {error && <AlertBox type="error">{error}</AlertBox>}
      {message && <AlertBox type="success">{message}</AlertBox>}

      {activeJob && !["cancelled"].includes(activeJob.status) && (
        <div className="gs-panel p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold flex items-center gap-2">
              <StatusBadge status={activeJob.status} />
              {activeJob.stageMessage}
            </span>
            <div className="flex items-center gap-3">
              <span>{activeJob.progress}%</span>
              {activeJob.status === "completed" && (
                <Link to="/exports" className="text-[#C56AFF] hover:underline font-medium">View in Export Center →</Link>
              )}
            </div>
          </div>
          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#8057F5] via-[#3A8DFF] to-[#C56AFF] transition-all duration-300"
              style={{ width: `${activeJob.progress}%` }}
            />
          </div>
          {activeJob.status === "completed" && activeJob.stageTimings?.totalMs ? (
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#969CB3] pt-0.5">
              <span>Total: <strong className="text-[#F7F7FC]">{(activeJob.stageTimings.totalMs / 1000).toFixed(1)}s</strong></span>
              {activeJob.stageTimings.narratingMs !== undefined && <span>Audio/TTS: {(activeJob.stageTimings.narratingMs / 1000).toFixed(1)}s</span>}
              {activeJob.stageTimings.renderingMs !== undefined && <span>Scenes: {(activeJob.stageTimings.renderingMs / 1000).toFixed(1)}s</span>}
              {activeJob.stageTimings.encodingMs !== undefined && <span>Mux: {(activeJob.stageTimings.encodingMs / 1000).toFixed(1)}s</span>}
              {activeJob.cacheStats && (
                <span className="text-emerald-400">
                  Cache: {activeJob.cacheStats.sceneHits} scene hits / {activeJob.cacheStats.audioHits} audio hits
                </span>
              )}
              {activeJob.encoderUsed && <span className="truncate max-w-md">{activeJob.encoderUsed}</span>}
            </div>
          ) : null}
          {activeJob.errorMessage && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-red-300 truncate">{activeJob.errorMessage}</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => showError(activeJob.errorMessage, { context: "video rendering", onRetry: handleRender })}
              >
                Details & Retry
              </Button>
            </div>
          )}
        </div>
      )}

      {/* 3-Column Studio */}
      <div className="grid lg:grid-cols-12 gap-4">
        {/* LEFT: Scenes / Assets */}
        <div className="lg:col-span-3 gs-panel p-3 space-y-2 max-h-[540px] overflow-y-auto">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase text-[#969CB3]">Scenes ({scenes.length})</span>
            <Button variant="ghost" size="sm" onClick={handleAddScene}><Plus className="w-3.5 h-3.5" /> Add</Button>
          </div>
          {scenes.map((sc) => (
            <button
              key={sc._id}
              onClick={() => setSelectedId(sc._id)}
              className={`w-full text-left p-2.5 rounded-xl border transition-all ${
                sc._id === selectedId
                  ? "bg-[#8057F5]/20 border-[#8057F5]/60"
                  : "bg-white/5 border-transparent hover:bg-white/10"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-[#969CB3]">
                <span>#{sc.order} · {sc.layout}</span>
                <span>{sc.durationSec.toFixed(1)}s</span>
              </div>
              <div className="text-xs font-semibold truncate mt-0.5">{sc.title}</div>
            </button>
          ))}
        </div>

        {/* CENTER: Preview */}
        <div className="lg:col-span-6 gs-panel p-4 flex flex-col justify-between gap-3 min-w-0">
          <div className="flex-1 flex items-center justify-center min-h-[260px]">
            <SlidePreview
              scene={sceneAtPlayhead}
              themeId={project?.theme}
              aspectRatio={project?.aspectRatio}
              sceneIndex={sceneAtPlayhead ? scenes.findIndex((s) => s._id === sceneAtPlayhead._id) : undefined}
              totalScenes={scenes.length}
            />
          </div>
          <div className="flex items-center gap-3">
            <Button variant="secondary" size="sm" onClick={() => setPlaying((p) => !p)} disabled={!scenes.length}>
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </Button>
            <input
              type="range"
              min={0}
              max={Math.max(1, totalDur)}
              step={0.1}
              value={playheadSec}
              onChange={(e) => setPlayheadSec(Number(e.target.value))}
              className="flex-1 accent-[#8057F5]"
            />
            <span className="text-xs text-[#969CB3] font-mono w-20 text-right">
              {formatDuration(playheadSec)} / {formatDuration(totalDur)}
            </span>
          </div>
          {audioPreviewUrl && <audio controls src={audioPreviewUrl} className="w-full h-8" />}
        </div>

        {/* RIGHT: Properties */}
        <div className="lg:col-span-3 gs-panel p-3.5 space-y-3 max-h-[540px] overflow-y-auto">
          <div className="text-xs font-semibold uppercase text-[#969CB3]">Scene Properties</div>
          {!selectedScene ? (
            <div className="text-xs text-[#969CB3]">Select a scene to edit its properties.</div>
          ) : (
            <>
              <div>
                <label className="text-[11px] text-[#969CB3] block mb-1">Title</label>
                <input
                  value={selectedScene.title}
                  onChange={(e) => updateLocalScene(selectedScene._id, { title: e.target.value })}
                  className="gs-input w-full text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#969CB3] block mb-1">Subtitle</label>
                <input
                  value={selectedScene.subtitle || ""}
                  onChange={(e) => updateLocalScene(selectedScene._id, { subtitle: e.target.value })}
                  className="gs-input w-full text-xs"
                />
              </div>
              <div className="grid grid-cols-[1.45fr_0.85fr] gap-2">
                <div>
                  <label className="text-[11px] text-[#969CB3] block mb-1">Layout</label>
                  <select
                    value={selectedScene.layout}
                    onChange={(e) => updateLocalScene(selectedScene._id, { layout: e.target.value })}
                    className="gs-input w-full text-xs"
                  >
                    {["cover", "agenda", "title-bullets", "split", "cards", "product-showcase", "process-flow", "chart", "sop-step", "warning", "checklist", "quote", "closing"].map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-[#969CB3] block mb-1">Transition</label>
                  <select
                    value={selectedScene.transition}
                    onChange={(e) => updateLocalScene(selectedScene._id, { transition: e.target.value })}
                    className="gs-input w-full text-xs"
                  >
                    {["fade", "slide", "zoom", "wipe", "none"].map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[11px] text-[#969CB3] block mb-1">Narration Script</label>
                <textarea
                  rows={4}
                  value={selectedScene.narration}
                  onChange={(e) => updateLocalScene(selectedScene._id, { narration: e.target.value })}
                  className="gs-input w-full text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#969CB3] block mb-1">Bullets (one per line)</label>
                <textarea
                  rows={3}
                  value={(selectedScene.bullets || []).join("\n")}
                  onChange={(e) => updateLocalScene(selectedScene._id, { bullets: e.target.value.split("\n").filter(Boolean) })}
                  className="gs-input w-full text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-[#969CB3] block mb-1">Duration (s)</label>
                  <input
                    type="number"
                    min={2}
                    max={120}
                    value={selectedScene.durationSec}
                    onChange={(e) => updateLocalScene(selectedScene._id, { durationSec: Number(e.target.value) })}
                    className="gs-input w-full text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-[#969CB3] block mb-1">Lower Third</label>
                  <input
                    value={selectedScene.lowerThird || ""}
                    onChange={(e) => updateLocalScene(selectedScene._id, { lowerThird: e.target.value })}
                    className="gs-input w-full text-xs"
                  />
                </div>
              </div>
              <Button variant="secondary" size="sm" className="w-full" onClick={handleSynthesizeScene} loading={saving}>
                <Mic className="w-3.5 h-3.5" /> Synthesize Voice
              </Button>
              <div className="pt-2 border-t border-white/10 space-y-2">
                <input
                  value={regenInstruction}
                  onChange={(e) => setRegenInstruction(e.target.value)}
                  placeholder="AI edit prompt for this scene..."
                  className="gs-input w-full text-xs"
                />
                <Button size="sm" className="w-full" onClick={handleRegenerateScene} loading={saving}>
                  <Sparkles className="w-3.5 h-3.5" /> Regenerate Scene
                </Button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* BOTTOM: Multitrack Timeline */}
      <div className="gs-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase text-[#969CB3]">Multitrack Timeline</span>
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button variant="secondary" size="sm" onClick={() => handleMove(-1)} disabled={!selectedScene}><ArrowLeft className="w-3.5 h-3.5" /></Button>
            <Button variant="secondary" size="sm" onClick={() => handleMove(1)} disabled={!selectedScene}><ArrowRight className="w-3.5 h-3.5" /></Button>
            <Button variant="secondary" size="sm" onClick={handleSplit} disabled={!selectedScene}><Scissors className="w-3.5 h-3.5" /> Split</Button>
            <Button variant="secondary" size="sm" onClick={handleDuplicate} disabled={!selectedScene}><Copy className="w-3.5 h-3.5" /> Duplicate</Button>
            <Button variant="danger" size="sm" onClick={handleDelete} disabled={!selectedScene}><Trash2 className="w-3.5 h-3.5" /> Delete</Button>
          </div>
        </div>

        <div className="space-y-2 overflow-x-auto pb-1">
          <div className="flex items-center gap-2">
            <span className="w-16 text-[11px] text-[#969CB3] shrink-0">VIDEO</span>
            <div className="flex gap-1.5">
              {scenes.map((sc) => (
                <button
                  key={sc._id}
                  onClick={() => setSelectedId(sc._id)}
                  style={{ width: Math.max(100, Math.round(sc.durationSec * 12)) }}
                  className={`h-10 rounded-lg px-2 text-left text-[11px] truncate border transition-all ${
                    sc._id === selectedId
                      ? "bg-[#8057F5]/35 border-[#C56AFF] text-white"
                      : "bg-[#1A1F36] border-white/10 text-[#969CB3]"
                  }`}
                >
                  #{sc.order} {sc.title}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-16 text-[11px] text-[#969CB3] shrink-0 flex items-center gap-1"><Volume2 className="w-3 h-3" /> AUDIO</span>
            <div className="flex gap-1.5">
              {scenes.map((sc) => (
                <div
                  key={sc._id}
                  style={{ width: Math.max(100, Math.round(sc.durationSec * 12)) }}
                  className={`h-6 rounded-md px-2 flex items-center text-[10px] truncate ${
                    sc.audioDurationSec ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30" : "bg-white/5 text-[#969CB3]"
                  }`}
                >
                  {sc.audioDurationSec ? `VO ${sc.audioDurationSec.toFixed(1)}s` : "Auto on render"}
                </div>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-16 text-[11px] text-[#969CB3] shrink-0">SUBS</span>
            <div className="flex gap-1.5">
              {scenes.map((sc) => (
                <div
                  key={sc._id}
                  style={{ width: Math.max(100, Math.round(sc.durationSec * 12)) }}
                  className="h-5 rounded bg-[#3A8DFF]/15 border border-[#3A8DFF]/25 px-2 text-[10px] text-blue-200 truncate flex items-center"
                >
                  {sc.narration.slice(0, 28)}…
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
