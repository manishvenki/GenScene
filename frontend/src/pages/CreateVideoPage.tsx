import React from "react";
import { Link } from "react-router-dom";
import { Globe, FileText, Sparkles, Presentation, ClipboardCheck, Film, ArrowRight } from "lucide-react";
import { Card, PageHeader } from "../components/ui";

const WORKFLOWS = [
  {
    to: "/document-to-video",
    title: "Document & Dataset to Video",
    desc: "Upload PDF, DOCX, XLSX, CSV, PPTX, or multiple combined sources to build fact-grounded videos.",
    badge: "Multi-Source",
    icon: FileText,
    color: "text-[#8057F5]",
  },
  {
    to: "/website-to-video",
    title: "Website to Video",
    desc: "Safely crawl public URLs with robots.txt checks, SSRF protection, and AI-powered company summaries.",
    badge: "SSRF Protected",
    icon: Globe,
    color: "text-[#3A8DFF]",
  },
  {
    to: "/ai-generator",
    title: "AI Video Generator",
    desc: "Enter a topic, audience, tone, duration, and aspect ratio to produce scripts, slides, and storyboards.",
    badge: "Gemini + Groq",
    icon: Sparkles,
    color: "text-[#C56AFF]",
  },
  {
    to: "/presentation-studio",
    title: "Presentation Studio",
    desc: "Create executive slide decks rendered cleanly via Remotion with corporate themes and narration.",
    badge: "5 Themes",
    icon: Presentation,
    color: "text-cyan-400",
  },
  {
    to: "/sop-studio",
    title: "SOP Studio",
    desc: "Turn Standard Operating Procedures into step-by-step instructional videos with warnings & checklists.",
    badge: "Training Ready",
    icon: ClipboardCheck,
    color: "text-emerald-400",
  },
  {
    to: "/editor",
    title: "Open Video Editor",
    desc: "Fine-tune existing projects on the multitrack timeline with trim, split, reorder, overlays, and render.",
    badge: "Interactive",
    icon: Film,
    color: "text-amber-400",
  },
];

export const CreateVideoPage: React.FC = () => (
  <div>
    <PageHeader
      title="Create Video"
      subtitle="Choose your input source or studio workflow to begin producing a verified MP4 video."
    />
    <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
      {WORKFLOWS.map((w) => (
        <Link key={w.to} to={w.to}>
          <Card className="h-full hover:border-[#8057F5]/50 transition-all flex flex-col justify-between group">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-11 h-11 rounded-xl bg-white/5 flex items-center justify-center">
                  <w.icon className={`w-5 h-5 ${w.color}`} />
                </div>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/5 text-[#969CB3] border border-white/10">
                  {w.badge}
                </span>
              </div>
              <h3 className="text-base font-semibold mb-1.5">{w.title}</h3>
              <p className="text-sm text-[#969CB3] leading-relaxed">{w.desc}</p>
            </div>
            <div className="mt-5 flex items-center gap-1.5 text-xs font-medium text-[#C56AFF] group-hover:translate-x-1 transition-transform">
              Launch workflow <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Card>
        </Link>
      ))}
    </div>
  </div>
);
