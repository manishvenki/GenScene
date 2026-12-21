import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, ChevronDown, ChevronUp, RefreshCw, Sparkles, WifiOff, X } from "lucide-react";
import { Button } from "./index";

export interface PoliteErrorInfo {
  title: string;
  message: string;
  suggestion: string;
  technicalDetails?: string;
  kind: "busy" | "rate_limit" | "network" | "voice" | "auth" | "general";
  retryLabel?: string;
  onRetry?: () => void;
}

export function formatPoliteError(err: unknown, context?: string): PoliteErrorInfo {
  const raw = err instanceof Error ? err.message : String(err || "Unexpected error");
  let cleanRaw = raw;

  // Extract clean inner message if backend/provider returned nested JSON
  const match = raw.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]) as { error?: { message?: string }; message?: string };
      if (parsed.error?.message) cleanRaw = parsed.error.message;
      else if (parsed.message) cleanRaw = parsed.message;
    } catch {
      // keep raw
    }
  }

  const lower = `${raw} ${cleanRaw}`.toLowerCase();

  if (
    lower.includes("503") ||
    lower.includes("high demand") ||
    lower.includes("unavailable") ||
    lower.includes("overloaded") ||
    lower.includes("temporarily busy")
  ) {
    return {
      title: "Our AI studio is briefly busy",
      message:
        "The AI model is currently experiencing a temporary spike in demand. Your uploaded documents and project settings are completely safe.",
      suggestion: "Please wait a few seconds and try again — it usually clears up right away.",
      technicalDetails: cleanRaw,
      kind: "busy",
      retryLabel: "Try Again",
    };
  }

  if (lower.includes("429") || lower.includes("rate limit") || lower.includes("quota")) {
    return {
      title: "Taking a short breather",
      message:
        "Too many AI requests were sent in a short window, so our provider asked us to pause briefly.",
      suggestion: "Give it about 15–30 seconds and click Try Again to continue.",
      technicalDetails: cleanRaw,
      kind: "rate_limit",
      retryLabel: "Try Again",
    };
  }

  if (lower.includes("failed to fetch") || lower.includes("networkerror") || lower.includes("econnrefused")) {
    return {
      title: "We couldn't reach the server",
      message:
        "It looks like the connection to the GenScene backend service was interrupted or isn't running yet.",
      suggestion: "Check your internet connection or make sure GenScene services are running, then try again.",
      technicalDetails: cleanRaw,
      kind: "network",
      retryLabel: "Retry Connection",
    };
  }

  if (lower.includes("tts") || lower.includes("close code 1006") || lower.includes("edge tts") || lower.includes("voice")) {
    return {
      title: "Voice narration hit a small hiccup",
      message:
        "The speech service closed the connection before finishing audio generation. This is usually a momentary network issue.",
      suggestion: "Please try again — GenScene will retry and switch to a backup voice automatically if needed.",
      technicalDetails: cleanRaw,
      kind: "voice",
      retryLabel: "Try Again",
    };
  }

  if (lower.includes("401") || lower.includes("invalid or expired") || lower.includes("authentication required")) {
    return {
      title: "Your session has expired",
      message: "For your security, please sign in again to continue working on your projects.",
      suggestion: "Your saved work in the database remains completely intact.",
      technicalDetails: cleanRaw,
      kind: "auth",
    };
  }

  return {
    title: context ? `Couldn't complete ${context}` : "Something didn't go as planned",
    message:
      cleanRaw.length > 0 && cleanRaw.length < 220
        ? cleanRaw
        : "We ran into an unexpected issue while processing your request. Nothing has been lost.",
    suggestion: "Please review your inputs and try again. If this keeps happening, check the details below.",
    technicalDetails: raw !== cleanRaw ? raw : cleanRaw,
    kind: "general",
    retryLabel: "Try Again",
  };
}

interface ErrorModalProps {
  error: PoliteErrorInfo | null;
  onClose: () => void;
}

export const ErrorModal: React.FC<ErrorModalProps> = ({ error, onClose }) => {
  const [showDetails, setShowDetails] = useState(false);

  const icon = (() => {
    if (!error) return null;
    if (error.kind === "busy" || error.kind === "rate_limit") {
      return <Sparkles className="w-6 h-6 text-[#C56AFF]" />;
    }
    if (error.kind === "network") {
      return <WifiOff className="w-6 h-6 text-amber-300" />;
    }
    return <AlertCircle className="w-6 h-6 text-[#3A8DFF]" />;
  })();

  return (
    <AnimatePresence>
      {error && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="genscene-error-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              setShowDetails(false);
              onClose();
            }}
            className="absolute inset-0 bg-[#05070E]/75 backdrop-blur-sm"
          />

          {/* Modal Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="relative w-full max-w-md rounded-2xl bg-[#14182A] border border-white/15 shadow-2xl overflow-hidden"
          >
            {/* Subtle top accent gradient */}
            <div className="h-1 w-full bg-gradient-to-r from-[#8057F5] via-[#3A8DFF] to-[#C56AFF]" />

            <button
              onClick={() => {
                setShowDetails(false);
                onClose();
              }}
              aria-label="Close dialog"
              className="absolute top-4 right-4 p-1.5 rounded-lg text-[#969CB3] hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3.5 pr-6">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#8057F5]/20 to-[#3A8DFF]/15 border border-white/10 flex items-center justify-center shrink-0">
                  {icon}
                </div>
                <div>
                  <h3 id="genscene-error-title" className="text-base font-semibold text-[#F7F7FC]">
                    {error.title}
                  </h3>
                  <p className="text-sm text-[#969CB3] mt-1 leading-relaxed">{error.message}</p>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#090B16]/70 border border-white/10 text-xs text-[#F7F7FC]/85 leading-relaxed">
                {error.suggestion}
              </div>

              {error.technicalDetails && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowDetails((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs text-[#969CB3] hover:text-[#F7F7FC] transition-colors"
                  >
                    {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    {showDetails ? "Hide details" : "Show technical details"}
                  </button>
                  {showDetails && (
                    <pre className="mt-2 p-2.5 rounded-lg bg-[#090B16] border border-white/10 text-[11px] text-[#969CB3] max-h-28 overflow-auto whitespace-pre-wrap break-words">
                      {error.technicalDetails}
                    </pre>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setShowDetails(false);
                    onClose();
                  }}
                >
                  Close
                </Button>
                {error.onRetry && (
                  <Button
                    size="sm"
                    onClick={() => {
                      const retryFn = error.onRetry;
                      setShowDetails(false);
                      onClose();
                      retryFn?.();
                    }}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {error.retryLabel || "Try Again"}
                  </Button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
