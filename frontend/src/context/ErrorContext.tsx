import React, { createContext, useCallback, useContext, useState } from "react";
import { ErrorModal, formatPoliteError, PoliteErrorInfo } from "../components/ui/ErrorModal";

interface ShowErrorOptions {
  context?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

interface ErrorModalContextValue {
  showError: (err: unknown, options?: ShowErrorOptions) => void;
  clearError: () => void;
}

const ErrorModalContext = createContext<ErrorModalContextValue | null>(null);

export const ErrorModalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [error, setError] = useState<PoliteErrorInfo | null>(null);

  const showError = useCallback((err: unknown, options?: ShowErrorOptions) => {
    const info = formatPoliteError(err, options?.context);
    if (options?.onRetry) info.onRetry = options.onRetry;
    if (options?.retryLabel) info.retryLabel = options.retryLabel;
    setError(info);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return (
    <ErrorModalContext.Provider value={{ showError, clearError }}>
      {children}
      <ErrorModal error={error} onClose={clearError} />
    </ErrorModalContext.Provider>
  );
};

export function useErrorModal() {
  const ctx = useContext(ErrorModalContext);
  if (!ctx) throw new Error("useErrorModal must be used inside ErrorModalProvider");
  return ctx;
}
