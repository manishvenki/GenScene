import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";
import { ProjectStatus } from "../../types";

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: "primary" | "secondary" | "ghost" | "danger";
    size?: "sm" | "md" | "lg";
    loading?: boolean;
  }
> = ({ className, variant = "primary", size = "md", loading, children, disabled, ...props }) => {
  const base = "inline-flex items-center justify-center gap-2 font-medium rounded-xl transition-all select-none";
  const variants = {
    primary: "gs-gradient-btn",
    secondary: "bg-[#1A1F36] border border-white/10 text-[#F7F7FC] hover:bg-[#232948]",
    ghost: "text-[#969CB3] hover:text-[#F7F7FC] hover:bg-white/5",
    danger: "bg-red-500/15 border border-red-500/30 text-red-300 hover:bg-red-500/25",
  };
  const sizes = {
    sm: "text-xs px-3 py-1.5",
    md: "text-sm px-4 py-2",
    lg: "text-sm px-5 py-2.5",
  };
  return (
    <button
      className={cn(base, variants[variant], sizes[size], className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
};

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...props }) => (
  <div className={cn("gs-panel p-5", className)} {...props} />
);

export const StatusBadge: React.FC<{ status: ProjectStatus | string }> = ({ status }) => {
  const map: Record<string, string> = {
    Draft: "bg-slate-500/15 text-slate-300 border-slate-500/30",
    Analysing: "bg-blue-500/15 text-blue-300 border-blue-500/30",
    "Script Ready": "bg-purple-500/15 text-purple-300 border-purple-500/30",
    Generating: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    Rendering: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    Completed: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    completed: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    Failed: "bg-red-500/15 text-red-300 border-red-500/30",
    failed: "bg-red-500/15 text-red-300 border-red-500/30",
    queued: "bg-slate-500/15 text-slate-300 border-slate-500/30",
    preparing: "bg-blue-500/15 text-blue-300 border-blue-500/30",
    narrating: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    composing: "bg-purple-500/15 text-purple-300 border-purple-500/30",
    encoding: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    verifying: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
    cancelled: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap",
        map[status] || map.Draft
      )}
    >
      {status}
    </span>
  );
};

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-[#F7F7FC]">{title}</h1>
      {subtitle && <p className="text-sm text-[#969CB3] mt-1">{subtitle}</p>}
    </div>
    {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
  </div>
);

export const AlertBox: React.FC<{ type?: "error" | "info" | "success" | "warning"; children: React.ReactNode }> = ({
  type = "info",
  children,
}) => {
  const styles = {
    error: "bg-red-500/10 border-red-500/30 text-red-200",
    info: "bg-blue-500/10 border-blue-500/30 text-blue-200",
    success: "bg-emerald-500/10 border-emerald-500/30 text-emerald-200",
    warning: "bg-amber-500/10 border-amber-500/30 text-amber-200",
  };
  return <div className={cn("p-3.5 rounded-xl border text-sm", styles[type])}>{children}</div>;
};
