import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Trash2, Edit3, Search } from "lucide-react";
import { apiFetch } from "../lib/api";
import { formatDate, formatDuration } from "../lib/utils";
import { Project } from "../types";
import { Button, Card, PageHeader, StatusBadge } from "../components/ui";

export const ProjectsPage: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const load = async () => {
    const q = new URLSearchParams();
    if (status !== "all") q.set("status", status);
    if (search.trim()) q.set("search", search.trim());
    const d = await apiFetch<{ projects: Project[] }>(`/api/projects?${q.toString()}`);
    setProjects(d.projects || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, [status]);

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this project and its scenes?")) return;
    await apiFetch(`/api/projects/${id}`, { method: "DELETE" });
    setProjects((prev) => prev.filter((p) => p._id !== id));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        subtitle="Manage all video projects, track pipeline status, and reopen any session in the editor."
        actions={
          <Link to="/create">
            <Button><Plus className="w-4 h-4" /> New Project</Button>
          </Link>
        }
      />

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#969CB3]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load()}
            placeholder="Search projects..."
            className="gs-input w-full pl-9"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="gs-input">
          {["all", "Draft", "Analysing", "Script Ready", "Generating", "Rendering", "Completed", "Failed"].map((s) => (
            <option key={s} value={s}>{s === "all" ? "All Statuses" : s}</option>
          ))}
        </select>
        <Button variant="secondary" onClick={load}>Filter</Button>
      </div>

      {!projects.length ? (
        <Card className="py-12 text-center text-sm text-[#969CB3]">No projects match your filter.</Card>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {projects.map((p) => (
            <Card key={p._id} className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h3 className="font-semibold text-sm line-clamp-2">{p.title}</h3>
                  <StatusBadge status={p.status} />
                </div>
                <div className="text-xs text-[#969CB3]">
                  {p.category} · {p.resolution} · {p.fps} FPS
                </div>
                <div className="text-xs text-[#969CB3] mt-1">
                  Duration: {formatDuration(p.actualDurationSec || p.durationTargetSec)} · Updated {formatDate(p.updatedAt)}
                </div>
              </div>
              <div className="flex items-center gap-2 pt-3 border-t border-white/10">
                <Link to={`/editor?projectId=${p._id}`} className="flex-1">
                  <Button variant="secondary" size="sm" className="w-full"><Edit3 className="w-3.5 h-3.5" /> Open Editor</Button>
                </Link>
                <Button variant="danger" size="sm" onClick={() => handleDelete(p._id)}><Trash2 className="w-3.5 h-3.5" /></Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
