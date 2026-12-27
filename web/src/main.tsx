import "@fontsource-variable/dm-sans";
import "@fontsource-variable/bricolage-grotesque";
import "./styles.css";
import "./world-theme.css";
import "./auth/auth.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import { wakeApi } from "./api-origin";
import { App } from "./App";
import { AuthProvider } from "./auth/AuthProvider";
import { hasStoredSession } from "./auth/supabase";
import { ThemeProvider } from "./theme/ThemeProvider";
import { preloadWorkspace } from "./workspace-screens";

wakeApi();
if (hasStoredSession()) preloadWorkspace(window.location.pathname);

const queryClient = new QueryClient();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ThemeProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
