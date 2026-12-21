import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ErrorModalProvider } from "./context/ErrorContext";
import { AppShell } from "./components/layout/AppShell";
import { AuthPage } from "./pages/AuthPage";
import { DashboardPage } from "./pages/DashboardPage";
import { CreateVideoPage } from "./pages/CreateVideoPage";
import { WebsiteToVideoPage } from "./pages/WebsiteToVideoPage";
import { DocumentToVideoPage } from "./pages/DocumentToVideoPage";
import { AiVideoGeneratorPage } from "./pages/AiVideoGeneratorPage";
import { PresentationStudioPage } from "./pages/PresentationStudioPage";
import { SopStudioPage } from "./pages/SopStudioPage";
import { VideoEditorPage } from "./pages/VideoEditorPage";
import { VoiceStudioPage } from "./pages/VoiceStudioPage";
import { SubtitleStudioPage } from "./pages/SubtitleStudioPage";
import { MediaLibraryPage } from "./pages/MediaLibraryPage";
import { ProjectsPage } from "./pages/ProjectsPage";
import { ExportCenterPage } from "./pages/ExportCenterPage";
import { SettingsPage } from "./pages/SettingsPage";

const ProtectedRoutes: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#090B16] flex items-center justify-center text-[#969CB3] gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-[#8057F5]" /> Loading GenScene...
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  return <AppShell />;
};

export const App: React.FC = () => {
  return (
    <ErrorModalProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/auth" element={<AuthPage />} />
            <Route element={<ProtectedRoutes />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/create" element={<CreateVideoPage />} />
              <Route path="/website-to-video" element={<WebsiteToVideoPage />} />
              <Route path="/document-to-video" element={<DocumentToVideoPage />} />
              <Route path="/ai-generator" element={<AiVideoGeneratorPage />} />
              <Route path="/presentation-studio" element={<PresentationStudioPage />} />
              <Route path="/sop-studio" element={<SopStudioPage />} />
              <Route path="/editor" element={<VideoEditorPage />} />
              <Route path="/voice-studio" element={<VoiceStudioPage />} />
              <Route path="/subtitle-studio" element={<SubtitleStudioPage />} />
              <Route path="/media-library" element={<MediaLibraryPage />} />
              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/exports" element={<ExportCenterPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ErrorModalProvider>
  );
};

export default App;
