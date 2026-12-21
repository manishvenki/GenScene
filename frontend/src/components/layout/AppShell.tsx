import React, { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  PlusCircle,
  Globe,
  FileText,
  Sparkles,
  Presentation,
  ClipboardCheck,
  Film,
  Mic,
  Subtitles,
  FolderOpen,
  FolderKanban,
  Download,
  Settings,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { cn } from "../../lib/utils";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/create", label: "Create Video", icon: PlusCircle },
  { to: "/website-to-video", label: "Website to Video", icon: Globe },
  { to: "/document-to-video", label: "Document to Video", icon: FileText },
  { to: "/ai-generator", label: "AI Video Generator", icon: Sparkles },
  { to: "/presentation-studio", label: "Presentation Studio", icon: Presentation },
  { to: "/sop-studio", label: "SOP Studio", icon: ClipboardCheck },
  { to: "/editor", label: "Video Editor", icon: Film },
  { to: "/voice-studio", label: "Voice Studio", icon: Mic },
  { to: "/subtitle-studio", label: "Subtitle Studio", icon: Subtitles },
  { to: "/media-library", label: "Media Library", icon: FolderOpen },
  { to: "/projects", label: "Projects", icon: FolderKanban },
  { to: "/exports", label: "Export Center", icon: Download },
  { to: "/settings", label: "Settings", icon: Settings },
];

export const AppShell: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/auth");
  };

  return (
    <div className="min-h-screen bg-[#090B16] text-[#F7F7FC] flex">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-[#0D1020] border-r border-white/10 flex flex-col transition-transform lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="px-5 py-5 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8057F5] via-[#3A8DFF] to-[#C56AFF] flex items-center justify-center shadow-lg">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-base leading-tight">GenScene</div>
              <div className="text-[10px] text-[#969CB3] tracking-wide">From information to imagination</div>
            </div>
          </div>
          <button className="lg:hidden text-[#969CB3]" onClick={() => setMobileOpen(false)}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-all",
                  isActive
                    ? "bg-gradient-to-r from-[#8057F5]/25 to-[#3A8DFF]/15 text-white border border-[#8057F5]/35"
                    : "text-[#969CB3] hover:text-white hover:bg-white/5 border border-transparent"
                )
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-white/10">
          <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-white/5 mb-2">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#8057F5] to-[#3A8DFF] flex items-center justify-center text-xs font-bold">
              {user?.name?.charAt(0).toUpperCase() || "U"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold truncate">{user?.name}</div>
              <div className="text-[11px] text-[#969CB3] truncate">{user?.email}</div>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl text-xs text-[#969CB3] hover:text-red-300 hover:bg-red-500/10 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden sticky top-0 z-20 h-14 bg-[#0D1020]/90 backdrop-blur border-b border-white/10 flex items-center justify-between px-4">
          <button onClick={() => setMobileOpen(true)} className="text-[#F7F7FC]">
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-sm">GenScene</span>
          <div className="w-5" />
        </header>

        <main className="flex-1 p-5 lg:p-8 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
