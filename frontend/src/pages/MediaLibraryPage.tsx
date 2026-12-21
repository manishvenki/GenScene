import React, { useEffect, useState } from "react";
import { Upload, Trash2, Image, Film, Music, FileText } from "lucide-react";
import { apiFetch, withAuthToken } from "../lib/api";
import { formatBytes } from "../lib/utils";
import { MediaAsset } from "../types";
import { AlertBox, Button, Card, PageHeader } from "../components/ui";

export const MediaLibraryPage: React.FC = () => {
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [filterType, setFilterType] = useState("all");
  const [folder, setFolder] = useState("General");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const loadAssets = async () => {
    const d = await apiFetch<{ assets: MediaAsset[] }>(`/api/media?type=${filterType}`);
    setAssets(d.assets || []);
  };

  useEffect(() => {
    loadAssets().catch((e) => setError(e.message));
  }, [filterType]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("folder", folder);
      Array.from(files).forEach((f) => fd.append("files", f));
      await apiFetch("/api/media/upload", { method: "POST", body: fd });
      await loadAssets();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/media/${id}`, { method: "DELETE" });
    setAssets((prev) => prev.filter((a) => a._id !== id));
  };

  const iconFor = (t: string) => {
    if (t === "image" || t === "logo") return Image;
    if (t === "video") return Film;
    if (t === "audio") return Music;
    return FileText;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Media Library"
        subtitle="Manage images, logos, videos, and audio clips with clear usage-rights tracking."
        actions={
          <div className="flex items-center gap-2">
            <input value={folder} onChange={(e) => setFolder(e.target.value)} className="gs-input text-xs py-1.5 w-32" placeholder="Folder" />
            <label className="cursor-pointer">
              <span className="gs-gradient-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium">
                <Upload className="w-4 h-4" /> {uploading ? "Uploading..." : "Upload Assets"}
              </span>
              <input type="file" multiple accept="image/*,video/*,audio/*" onChange={handleUpload} className="hidden" />
            </label>
          </div>
        }
      />
      {error && <AlertBox type="error">{error}</AlertBox>}

      <div className="flex gap-2">
        {["all", "image", "logo", "video", "audio"].map((t) => (
          <Button key={t} variant={filterType === t ? "primary" : "secondary"} size="sm" onClick={() => setFilterType(t)}>
            {t.toUpperCase()}
          </Button>
        ))}
      </div>

      {!assets.length ? (
        <Card className="text-center py-12 text-sm text-[#969CB3]">No media assets uploaded yet.</Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {assets.map((a) => {
            const Icon = iconFor(a.assetType);
            return (
              <Card key={a._id} className="p-3 space-y-2.5">
                <div className="h-32 rounded-xl bg-[#090B16] flex items-center justify-center overflow-hidden">
                  {a.assetType === "image" || a.assetType === "logo" ? (
                    <img src={withAuthToken(`/api/media/${a._id}/file`)} alt={a.name} className="w-full h-full object-cover" />
                  ) : (
                    <Icon className="w-8 h-8 text-[#8057F5]" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{a.name}</div>
                  <div className="text-[11px] text-[#969CB3]">{a.folder} · {formatBytes(a.sizeBytes)}</div>
                </div>
                <div className="flex justify-end">
                  <Button variant="danger" size="sm" onClick={() => handleDelete(a._id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
