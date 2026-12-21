import React, { useEffect, useState } from "react";
import { CheckCircle2, XCircle, Save, Database, HardDrive, Shield } from "lucide-react";
import { apiFetch } from "../lib/api";
import { formatBytes, SLIDE_THEMES } from "../lib/utils";
import { AlertBox, Button, Card, PageHeader } from "../components/ui";

export const SettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [system, setSystem] = useState<Record<string, unknown> | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<{ settings: Record<string, unknown>; system: Record<string, unknown> }>("/api/settings")
      .then((d) => {
        setSettings(d.settings);
        setSystem(d.system);
      })
      .catch((e) => setError(e.message));
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setError("");
    try {
      const d = await apiFetch<{ settings: Record<string, unknown> }>("/api/settings", {
        method: "PUT",
        body: JSON.stringify(settings),
      });
      setSettings(d.settings);
      setMessage("Settings saved successfully.");
      setTimeout(() => setMessage(""), 2500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const providers = (system?.providers || {}) as Record<string, unknown>;
  const db = (system?.database || {}) as Record<string, unknown>;
  const storage = (system?.storage || {}) as { totalBytes?: number };

  const statusPill = (ok: unknown) =>
    ok ? (
      <span className="inline-flex items-center gap-1 text-emerald-400 text-xs font-medium"><CheckCircle2 className="w-3.5 h-3.5" /> Configured</span>
    ) : (
      <span className="inline-flex items-center gap-1 text-[#969CB3] text-xs"><XCircle className="w-3.5 h-3.5" /> Not set</span>
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Configure default video preferences and monitor backend provider health. API secrets stay strictly server-side."
        actions={<Button onClick={handleSave} loading={saving}><Save className="w-4 h-4" /> Save Defaults</Button>}
      />
      {error && <AlertBox type="error">{error}</AlertBox>}
      {message && <AlertBox type="success">{message}</AlertBox>}

      <div className="grid lg:grid-cols-2 gap-5">
        <Card className="space-y-4">
          <h3 className="text-sm font-semibold">Default Production Preferences</h3>
          {settings && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-[#969CB3] block mb-1">Default Voice Provider</label>
                <select
                  value={String(settings.defaultVoiceProvider || "edge")}
                  onChange={(e) => setSettings({ ...settings, defaultVoiceProvider: e.target.value })}
                  className="gs-input w-full"
                >
                  <option value="edge">Neural Edge TTS</option>
                  <option value="piper">Piper Local ONNX</option>
                  <option value="google">Google Cloud TTS</option>
                  <option value="elevenlabs">ElevenLabs</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[#969CB3] block mb-1">Default Voice ID</label>
                <input
                  value={String(settings.defaultVoiceId || "en-IN-PrabhatNeural")}
                  onChange={(e) => setSettings({ ...settings, defaultVoiceId: e.target.value })}
                  className="gs-input w-full"
                />
              </div>
              <div>
                <label className="text-xs text-[#969CB3] block mb-1">Default Resolution</label>
                <select
                  value={String(settings.defaultResolution || "1920x1080")}
                  onChange={(e) => setSettings({ ...settings, defaultResolution: e.target.value })}
                  className="gs-input w-full"
                >
                  <option value="1920x1080">1920×1080 (Landscape)</option>
                  <option value="1080x1920">1080×1920 (Portrait)</option>
                  <option value="1080x1080">1080×1080 (Square)</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[#969CB3] block mb-1">Default FPS</label>
                <select
                  value={Number(settings.defaultFps || 30)}
                  onChange={(e) => setSettings({ ...settings, defaultFps: Number(e.target.value) })}
                  className="gs-input w-full"
                >
                  <option value={24}>24 FPS</option>
                  <option value={25}>25 FPS</option>
                  <option value={30}>30 FPS</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[#969CB3] block mb-1">Default Visual Theme</label>
                <select
                  value={String(settings.defaultTheme || "midnight-purple")}
                  onChange={(e) => setSettings({ ...settings, defaultTheme: e.target.value })}
                  className="gs-input w-full"
                >
                  {SLIDE_THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-[#969CB3] block mb-1">Default Language</label>
                <input
                  value={String(settings.defaultLanguage || "en-IN")}
                  onChange={(e) => setSettings({ ...settings, defaultLanguage: e.target.value })}
                  className="gs-input w-full"
                />
              </div>
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <h3 className="text-sm font-semibold flex items-center gap-2"><Shield className="w-4 h-4 text-emerald-400" /> System & API Provider Status</h3>
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between p-2.5 rounded-xl bg-white/5">
              <span className="flex items-center gap-2"><Database className="w-4 h-4 text-[#3A8DFF]" /> MongoDB ({String(db.dbName || "—")})</span>
              <span className={db.state === "connected" ? "text-emerald-400 text-xs font-medium" : "text-amber-400 text-xs"}>{String(db.state || "unknown")}</span>
            </div>
            <div className="flex justify-between p-2.5 rounded-xl bg-white/5">
              <span className="flex items-center gap-2"><HardDrive className="w-4 h-4 text-[#8057F5]" /> Local Storage Used</span>
              <span className="text-xs font-medium">{formatBytes(storage.totalBytes || 0)}</span>
            </div>
            <div className="flex justify-between p-2.5 rounded-xl bg-white/5">
              <span>Google Gemini ({String(providers.geminiModel || "")})</span>
              {statusPill(providers.geminiConfigured)}
            </div>
            <div className="flex justify-between p-2.5 rounded-xl bg-white/5">
              <span>Groq API ({String(providers.groqChatModel || "")})</span>
              {statusPill(providers.groqConfigured)}
            </div>
            <div className="flex justify-between p-2.5 rounded-xl bg-white/5">
              <span>Groq Whisper ({String(providers.groqWhisperModel || "")})</span>
              {statusPill(providers.groqConfigured)}
            </div>
            <div className="flex justify-between p-2.5 rounded-xl bg-white/5">
              <span>Google Cloud TTS</span>
              {statusPill(providers.googleTtsConfigured)}
            </div>
            <div className="flex justify-between p-2.5 rounded-xl bg-white/5">
              <span>ElevenLabs TTS</span>
              {statusPill(providers.elevenLabsConfigured)}
            </div>
            <div className="flex justify-between p-2.5 rounded-xl bg-white/5">
              <span>FastAPI AI Service</span>
              {statusPill((system?.aiService as Record<string, unknown>)?.status === "ok")}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
