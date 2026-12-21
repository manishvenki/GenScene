import React, { useEffect, useState } from "react";
import { Mic, Play, CheckCircle2, XCircle } from "lucide-react";
import { apiFetch, withAuthToken } from "../lib/api";
import { VoiceItem, VoiceProviderInfo } from "../types";
import { AlertBox, Button, Card, PageHeader } from "../components/ui";
import { useErrorModal } from "../context/ErrorContext";

export const VoiceStudioPage: React.FC = () => {
  const { showError } = useErrorModal();
  const [providers, setProviders] = useState<VoiceProviderInfo[]>([]);
  const [voices, setVoices] = useState<VoiceItem[]>([]);
  const [selected, setSelected] = useState<VoiceItem | null>(null);
  const [sampleText, setSampleText] = useState(
    "Welcome to GenScene — turning business information into clear, engaging narrated video presentations."
  );
  const [rate, setRate] = useState(1.0);
  const [pitch, setPitch] = useState(0);
  const [audioUrl, setAudioUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{ providers: VoiceProviderInfo[]; voices: VoiceItem[] }>("/api/voices/providers")
      .then((d) => {
        setProviders(d.providers || []);
        setVoices(d.voices || []);
        setSelected(d.voices?.[0] || null);
      })
      .catch((e) => setError(e.message));
  }, []);

  const handlePreview = async () => {
    if (!selected) return;
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ audioUrl: string }>("/api/voices/preview", {
        method: "POST",
        body: JSON.stringify({
          text: sampleText,
          provider: selected.provider,
          voice: selected.id,
          rate,
          pitch,
        }),
      });
      setAudioUrl(withAuthToken(res.audioUrl));
    } catch (e) {
      setError("");
      showError(e, { context: "voice preview", onRetry: handlePreview });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Voice Studio"
        subtitle="Browse real configured TTS providers, tune speaking speed & pitch, and audition narration before rendering."
      />
      {error && <AlertBox type="error">{error}</AlertBox>}

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {providers.map((p) => (
          <Card key={p.id} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">{p.name}</span>
              {p.available ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <XCircle className="w-4 h-4 text-[#969CB3]" />
              )}
            </div>
            <div className="text-xs text-[#969CB3] mt-1">{p.reason}</div>
          </Card>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2">
          <h3 className="text-sm font-semibold mb-3">Available Voices ({voices.length})</h3>
          <div className="grid sm:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
            {voices.map((v) => (
              <button
                key={`${v.provider}-${v.id}`}
                onClick={() => setSelected(v)}
                className={`text-left p-3.5 rounded-xl border transition-all ${
                  selected?.id === v.id
                    ? "bg-[#8057F5]/20 border-[#8057F5]"
                    : "bg-white/5 border-transparent hover:bg-white/10"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{v.name}</span>
                  <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-white/10 text-[#C56AFF]">{v.provider}</span>
                </div>
                <div className="text-xs text-[#969CB3] mt-1">
                  {v.gender} · {v.accent} · {v.language} · {v.style}
                </div>
              </button>
            ))}
          </div>
        </Card>

        <Card className="space-y-4 h-fit">
          <div className="flex items-center gap-2 text-sm font-semibold"><Mic className="w-4 h-4 text-[#8057F5]" /> Voice Preview</div>
          {selected && (
            <div className="p-3 rounded-xl bg-white/5 text-xs">
              <div className="font-semibold">{selected.name}</div>
              <div className="text-[#969CB3]">{selected.style} · {selected.language}</div>
            </div>
          )}
          <div>
            <label className="text-xs text-[#969CB3] block mb-1.5">Preview Text</label>
            <textarea rows={4} value={sampleText} onChange={(e) => setSampleText(e.target.value)} className="gs-input w-full text-xs" />
          </div>
          <div>
            <label className="text-xs text-[#969CB3] flex justify-between mb-1"><span>Speed</span><span>{rate.toFixed(2)}x</span></label>
            <input type="range" min={0.7} max={1.4} step={0.05} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full accent-[#8057F5]" />
          </div>
          <div>
            <label className="text-xs text-[#969CB3] flex justify-between mb-1"><span>Pitch</span><span>{pitch}Hz</span></label>
            <input type="range" min={-15} max={15} step={1} value={pitch} onChange={(e) => setPitch(Number(e.target.value))} className="w-full accent-[#3A8DFF]" />
          </div>
          <Button className="w-full" onClick={handlePreview} loading={loading} disabled={!selected}>
            <Play className="w-4 h-4" /> Generate Preview
          </Button>
          {audioUrl && <audio controls autoPlay src={audioUrl} className="w-full h-10" />}
        </Card>
      </div>
    </div>
  );
};
