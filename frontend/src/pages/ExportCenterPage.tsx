import React, { useEffect, useState } from "react";
import { Download, RefreshCw, Trash2, CheckCircle2, Film, Package } from "lucide-react";
import { apiFetch, withAuthToken } from "../lib/api";
import { formatBytes, formatDate, formatDuration } from "../lib/utils";
import { ExportRecord } from "../types";
import { AlertBox, Button, Card, PageHeader, StatusBadge } from "../components/ui";

export const ExportCenterPage: React.FC = () => {
  const [exportsList, setExportsList] = useState<ExportRecord[]>([]);
  const [previewExp, setPreviewExp] = useState<ExportRecord | null>(null);
  const [message, setMessage] = useState("");

  const load = async () => {
    const d = await apiFetch<{ exports: ExportRecord[] }>("/api/exports");
    setExportsList(d.exports || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const handleReExport = async (id: string) => {
    await apiFetch(`/api/exports/${id}/re-export`, { method: "POST" });
    setMessage("Re-export job queued in the rendering pipeline.");
    setTimeout(() => setMessage(""), 3000);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this export and its local files?")) return;
    await apiFetch(`/api/exports/${id}`, { method: "DELETE" });
    setExportsList((prev) => prev.filter((e) => e._id !== id));
    if (previewExp?._id === id) setPreviewExp(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Export Center"
        subtitle="Preview FFprobe-verified MP4 videos and download MP4, SRT, VTT, or full project bundles."
      />
      {message && <AlertBox type="success">{message}</AlertBox>}

      {previewExp && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold">{previewExp.projectTitle}</h3>
              <p className="text-xs text-[#969CB3]">
                {previewExp.resolution} · {previewExp.videoCodec.toUpperCase()} / {(previewExp.audioCodec || "none").toUpperCase()} · {formatDuration(previewExp.durationSec)}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setPreviewExp(null)}>Close</Button>
          </div>
          <video
            controls
            src={withAuthToken(`/api/exports/${previewExp._id}/stream`)}
            className="w-full max-h-[480px] rounded-xl bg-black"
          />
        </Card>
      )}

      {!exportsList.length ? (
        <Card className="py-12 text-center text-sm text-[#969CB3]">
          No completed exports yet. Open a project in the Video Editor and click <strong>Render MP4</strong>.
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {exportsList.map((e) => (
            <Card key={e._id} className="p-4 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <button
                  onClick={() => setPreviewExp(e)}
                  className="w-full aspect-video rounded-xl bg-[#090B16] overflow-hidden relative group flex items-center justify-center border border-white/10"
                >
                  <img
                    src={withAuthToken(`/api/exports/${e._id}/thumbnail`)}
                    alt={e.projectTitle}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    onError={(ev) => { (ev.currentTarget as HTMLImageElement).style.display = "none"; }}
                  />
                  <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Film className="w-8 h-8 text-white" />
                  </div>
                </button>
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold line-clamp-1">{e.projectTitle}</h3>
                    <StatusBadge status={e.status} />
                  </div>
                  <div className="text-xs text-[#969CB3] mt-1">
                    {e.resolution} ({e.aspectRatio}) · {e.fps} FPS · {formatDuration(e.durationSec)} · {formatBytes(e.fileSizeBytes)}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 mt-1">
                    {e.verified && <><CheckCircle2 className="w-3.5 h-3.5" /> FFprobe verified ({e.videoCodec}/{e.audioCodec})</>}
                    <span className="text-[#969CB3] ml-auto">{formatDate(e.createdAt)}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <a href={withAuthToken(`/api/exports/${e._id}/download/mp4`)}>
                  <Button size="sm" className="w-full"><Download className="w-3.5 h-3.5" /> MP4</Button>
                </a>
                <a href={withAuthToken(`/api/exports/${e._id}/download/bundle`)}>
                  <Button variant="secondary" size="sm" className="w-full"><Package className="w-3.5 h-3.5" /> Bundle</Button>
                </a>
                <a href={withAuthToken(`/api/exports/${e._id}/download/srt`)}>
                  <Button variant="secondary" size="sm" className="w-full">SRT</Button>
                </a>
                <a href={withAuthToken(`/api/exports/${e._id}/download/vtt`)}>
                  <Button variant="secondary" size="sm" className="w-full">VTT</Button>
                </a>
                <Button variant="ghost" size="sm" onClick={() => handleReExport(e._id)}><RefreshCw className="w-3.5 h-3.5" /> Re-export</Button>
                <Button variant="danger" size="sm" onClick={() => handleDelete(e._id)}><Trash2 className="w-3.5 h-3.5" /> Delete</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
