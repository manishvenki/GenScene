import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Sparkles, ShieldCheck, Film, Mic, FileText } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { AlertBox, Button } from "../components/ui";

export const AuthPage: React.FC = () => {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (mode === "login") await login(email, password);
      else await register(name, email, password);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090B16] flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-[560px] h-[560px] rounded-full bg-[#8057F5]/20 blur-[120px] pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-[560px] h-[560px] rounded-full bg-[#3A8DFF]/20 blur-[120px] pointer-events-none" />

      <div className="w-full max-w-5xl grid md:grid-cols-2 gap-8 items-center relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6 hidden md:block"
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#8057F5] via-[#3A8DFF] to-[#C56AFF] flex items-center justify-center shadow-lg">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight">GenScene</h1>
              <p className="text-sm text-[#969CB3]">From information to imagination.</p>
            </div>
          </div>
          <p className="text-lg text-[#F7F7FC]/90 leading-relaxed">
            Transform websites, Excel datasets, SOP documents, presentations, and ideas into polished,
            narrated MP4 videos with synchronized subtitles and animated slides.
          </p>
          <div className="grid grid-cols-2 gap-3 text-sm text-[#969CB3]">
            <div className="gs-panel p-3.5 flex items-center gap-2.5"><FileText className="w-4 h-4 text-[#8057F5]" /> Multi-format ingestion</div>
            <div className="gs-panel p-3.5 flex items-center gap-2.5"><Mic className="w-4 h-4 text-[#3A8DFF]" /> Neural voice-over</div>
            <div className="gs-panel p-3.5 flex items-center gap-2.5"><Film className="w-4 h-4 text-[#C56AFF]" /> Remotion + FFmpeg</div>
            <div className="gs-panel p-3.5 flex items-center gap-2.5"><ShieldCheck className="w-4 h-4 text-emerald-400" /> Verified MP4 exports</div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="gs-panel p-8"
        >
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold">{mode === "login" ? "Welcome back" : "Create account"}</h2>
              <p className="text-xs text-[#969CB3] mt-1">
                {mode === "login" ? "Sign in to your GenScene studio" : "Start producing AI-powered videos"}
              </p>
            </div>
            <div className="flex rounded-xl bg-[#090B16] p-1 border border-white/10">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`px-3 py-1 rounded-lg text-xs font-medium ${mode === "login" ? "bg-[#8057F5] text-white" : "text-[#969CB3]"}`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`px-3 py-1 rounded-lg text-xs font-medium ${mode === "register" ? "bg-[#8057F5] text-white" : "text-[#969CB3]"}`}
              >
                Register
              </button>
            </div>
          </div>

          {error && <div className="mb-4"><AlertBox type="error">{error}</AlertBox></div>}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div>
                <label className="text-xs text-[#969CB3] block mb-1.5">Full Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="gs-input w-full"
                  placeholder="Alex Rivera"
                />
              </div>
            )}
            <div>
              <label className="text-xs text-[#969CB3] block mb-1.5">Email Address</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="gs-input w-full"
                placeholder="you@company.com"
              />
            </div>
            <div>
              <label className="text-xs text-[#969CB3] block mb-1.5">Password</label>
              <input
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="gs-input w-full"
                placeholder="••••••••"
              />
            </div>
            <Button type="submit" className="w-full" size="lg" loading={loading}>
              {mode === "login" ? "Sign in to GenScene" : "Create Account"}
            </Button>
          </form>
        </motion.div>
      </div>
    </div>
  );
};
