import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Shell } from "@/components/shell";
import { ApiError, api } from "@/lib/api";
import type { Me } from "@/lib/types";
import { AdminPage } from "@/pages/admin";
import { AgentsPage } from "@/pages/agents";
import { AnalyticsPage } from "@/pages/analytics";
import { BookingsPage } from "@/pages/bookings";
import { CatalogPage } from "@/pages/catalog";
import { CustomerPage, CustomersPage } from "@/pages/customers";
import { InboxPage } from "@/pages/inbox";
import { IntegrationsPage } from "@/pages/integrations";
import { KnowledgePage } from "@/pages/knowledge";
import { LoginPage } from "@/pages/login";
import { OverviewPage } from "@/pages/overview";
import { PlatformPage } from "@/pages/platform";
import { SettingsPage } from "@/pages/settings";
import { TeamPage } from "@/pages/team";
import { VoicePage } from "@/pages/voice";
import { WorkspaceProvider } from "@/workspace";

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <BrowserRouter>
          <Desk />
        </BrowserRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function Desk() {
  const queryClient = useQueryClient();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async (): Promise<Me | null> => {
      try {
        return await api<Me>("/api/me");
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    retry: false,
  });
  if (me.isLoading) {
    return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading workspace…</div>;
  }
  if (!me.data) {
    if (me.error) {
      return (
        <div className="grid min-h-screen place-items-center px-6">
          <div className="max-w-md rounded-lg border bg-card p-6">
            <p className="font-medium">Sign-in unavailable</p>
            <p className="mt-1 text-sm text-muted-foreground">{me.error.message}</p>
          </div>
        </div>
      );
    }
    return (
      <Routes>
        <Route path="/login" element={<LoginPage onSignedIn={(profile) => queryClient.setQueryData(["me"], profile)} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }
  return (
    <WorkspaceProvider>
      <Shell>
        <Routes>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/" element={<OverviewPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/platform" element={<PlatformPage />} />
          <Route path="/inbox" element={<InboxPage />} />
          <Route path="/bookings" element={<BookingsPage />} />
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/customers/:customerId" element={<CustomerPage />} />
          <Route path="/catalog" element={<CatalogPage />} />
          <Route path="/agents" element={<AgentsPage />} />
          <Route path="/voice" element={<VoicePage />} />
          <Route path="/knowledge" element={<KnowledgePage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/integrations" element={<IntegrationsPage />} />
          <Route path="/team" element={<TeamPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </Shell>
    </WorkspaceProvider>
  );
}
