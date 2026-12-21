import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FolderKanban,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Clock,
  Globe,
  FileText,
  Sparkles,
  ClipboardCheck,
  HardDrive,
  Cpu,
  Download,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { apiFetch, withAuthToken } from "../lib/api";
import { formatBytes, formatDate, formatDuration } from "../lib/utils";
import { ExportRecord, Project } from "../types";
import { Button, Card, PageHeader, StatusBadge } from "../components/ui";

interface DashboardStats {
  totals: {
    totalProjects: number;
    completedVideos: number;
    processingVideos: number;
    failedGenerations: number;
    totalRenderingTimeSec: number;
  };
  statusCounts: Record<string, number>;
  aiUsage: { geminiCalls: number; groqCalls: number; tokensUsed: number; ttsCalls: number };
  storage: { totalBytes: number; breakdown: Record<string, number> };
  database: { state: string; dbName: string | null };
  recentProjects: Project[];
  recentExports: ExportRecord[];
}

export const DashboardPage: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<DashboardStats>("/api/dashboard/stats")
      .then(setStats)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const chartData = stats
    ? Object.entries(stats.statusCounts).map(([name, value]) => ({ name, value }))
    : [];

  const barColors = ["#94a3b8", "#3A8DFF", "#8057F5", "#6366f1", "#f59e0b", "#10b981", "#ef4444"];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Real-time overview of your GenScene projects, renders, AI usage, and local storage."
        actions={
          <Link to="/create">
            <Button>
              <Sparkles className="w-4 h-4" />
              Create Video
            </Button>
          </Link>
        }
      />

      {error && <div className="text-red-300 text-sm">{error}</div>}

      {/* Metric cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Total Projects", val: stats?.totals.totalProjects ?? 0, icon: FolderKanban, color: "text-[#8057F5]" },
          { label: "Completed Videos", val: stats?.totals.completedVideos ?? 0, icon: CheckCircle2, color: "text-emerald-400" },
          { label: "Processing", val: stats?.totals.processingVideos ?? 0, icon: Loader2, color: "text-amber-400" },
          { label: "Failed", val: stats?.totals.failedGenerations ?? 0, icon: AlertTriangle, color: "text-red-400" },
          { label: "Render Time", val: `${stats?.totals.totalRenderingTimeSec ?? 0}s`, icon: Clock, color: "text-[#3A8DFF]" },
        ].map((m) => (
          <Card key={m.label} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#969CB3]">{m.label}</span>
              <m.icon className={`w-4 h-4 ${m.color}`} />
            </div>
            <div className="text-2xl font-bold mt-2">{loading ? "…" : m.val}</div>
          </Card>
        ))}
      </div>

      {/* Quick Create */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { to: "/website-to-video", title: "Website to Video", desc: "Crawl & summarize URLs", icon: Globe, grad: "from-[#3A8DFF]/20 to-transparent" },
          { to: "/document-to-video", title: "Document to Video", desc: "PDF, DOCX, XLSX, CSV, PPTX", icon: FileText, grad: "from-[#8057F5]/20 to-transparent" },
          { to: "/ai-generator", title: "AI Video Generator", desc: "Text prompt to storyboard", icon: Sparkles, grad: "from-[#C56AFF]/20 to-transparent" },
          { to: "/sop-studio", title: "SOP Studio", desc: "Instructional procedure videos", icon: ClipboardCheck, grad: "from-emerald-500/20 to-transparent" },
        ].map((q) => (
          <Link key={q.to} to={q.to} className={`gs-panel p-4 hover:border-[#8057F5]/50 transition-all bg-gradient-to-br ${q.grad}`}>
            <q.icon className="w-5 h-5 text-[#F7F7FC] mb-2" />
            <div className="text-sm font-semibold">{q.title}</div>
            <div className="text-xs text-[#969CB3] mt-0.5">{q.desc}</div>
          </Link>
        ))}
      </div>

      {/* Analytics Row */}
      <div className="grid lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2">
          <h3 className="text-sm font-semibold mb-4">Project Pipeline Breakdown</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="name" stroke="#969CB3" fontSize={11} />
                <YAxis stroke="#969CB3" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ background: "#14182A", border: "1px solid #252B46", borderRadius: 10, color: "#fff" }}
                />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {chartData.map((_e, i) => (
                    <Cell key={i} fill={barColors[i % barColors.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="space-y-4">
          <h3 className="text-sm font-semibold flex items-center gap-2"><Cpu className="w-4 h-4 text-[#8057F5]" /> AI & Storage</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-white/5"><div className="text-[#969CB3]">Gemini Calls</div><div className="text-lg font-bold mt-0.5">{stats?.aiUsage.geminiCalls ?? 0}</div></div>
            <div className="p-3 rounded-xl bg-white/5"><div className="text-[#969CB3]">Groq Calls</div><div className="text-lg font-bold mt-0.5">{stats?.aiUsage.groqCalls ?? 0}</div></div>
            <div className="p-3 rounded-xl bg-white/5"><div className="text-[#969CB3]">TTS Calls</div><div className="text-lg font-bold mt-0.5">{stats?.aiUsage.ttsCalls ?? 0}</div></div>
            <div className="p-3 rounded-xl bg-white/5"><div className="text-[#969CB3]">Tokens Used</div><div className="text-lg font-bold mt-0.5">{stats?.aiUsage.tokensUsed ?? 0}</div></div>
          </div>
          <div className="p-3 rounded-xl bg-white/5 flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 text-[#969CB3]"><HardDrive className="w-4 h-4" /> Local Storage</span>
            <span className="font-semibold">{formatBytes(stats?.storage.totalBytes ?? 0)}</span>
          </div>
          <div className="text-xs flex items-center justify-between text-[#969CB3]">
            <span>MongoDB Status</span>
            <span className={stats?.database.state === "connected" ? "text-emerald-400 font-medium" : "text-amber-400"}>
              {stats?.database.state || "checking"} ({stats?.database.dbName || "—"})
            </span>
          </div>
        </Card>
      </div>

      {/* Recent Projects & Exports */}
      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold">Recent Projects</h3>
            <Link to="/projects" className="text-xs text-[#8057F5] hover:underline">View all</Link>
          </div>
          {!stats?.recentProjects.length ? (
            <div className="text-sm text-[#969CB3] py-6 text-center">No projects yet. Create your first video!</div>
          ) : (
            <div className="space-y-2.5">
              {stats.recentProjects.map((p) => (
                <Link
                  key={p._id}
                  to={`/editor?projectId=${p._id}`}
                  className="flex items-center justify-between p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{p.title}</div>
                    <div className="text-xs text-[#969CB3]">{p.category} · {p.resolution} · {formatDate(p.updatedAt)}</div>
                  </div>
                  <StatusBadge status={p.status} />
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold">Recent Exports</h3>
            <Link to="/exports" className="text-xs text-[#8057F5] hover:underline">Open Export Center</Link>
          </div>
          {!stats?.recentExports.length ? (
            <div className="text-sm text-[#969CB3] py-6 text-center">No exported MP4 videos yet.</div>
          ) : (
            <div className="space-y-2.5">
              {stats.recentExports.map((e) => (
                <div key={e._id} className="flex items-center justify-between p-3 rounded-xl bg-white/5">
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{e.projectTitle}</div>
                    <div className="text-xs text-[#969CB3]">
                      {e.resolution} · {formatDuration(e.durationSec)} · {formatBytes(e.fileSizeBytes)}
                    </div>
                  </div>
                  <a
                    href={withAuthToken(`/api/exports/${e._id}/download/mp4`)}
                    className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-[#8057F5]/20 text-[#C56AFF] hover:bg-[#8057F5]/30"
                  >
                    <Download className="w-3.5 h-3.5" /> MP4
                  </a>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
