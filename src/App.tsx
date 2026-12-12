import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Shell } from "@/components/shell";
import { AgentsPage } from "@/pages/agents";
import { AnalyticsPage } from "@/pages/analytics";
import { BookingsPage } from "@/pages/bookings";
import { CatalogPage } from "@/pages/catalog";
import { CustomerPage, CustomersPage } from "@/pages/customers";
import { InboxPage } from "@/pages/inbox";
import { IntegrationsPage } from "@/pages/integrations";
import { KnowledgePage } from "@/pages/knowledge";
import { OverviewPage } from "@/pages/overview";
import { SettingsPage } from "@/pages/settings";
import { TeamPage } from "@/pages/team";
import { WorkspaceProvider } from "@/workspace";

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <BrowserRouter>
          <WorkspaceProvider>
            <Shell>
              <Routes>
                <Route path="/" element={<OverviewPage />} />
                <Route path="/inbox" element={<InboxPage />} />
                <Route path="/bookings" element={<BookingsPage />} />
                <Route path="/customers" element={<CustomersPage />} />
                <Route path="/customers/:customerId" element={<CustomerPage />} />
                <Route path="/catalog" element={<CatalogPage />} />
                <Route path="/agents" element={<AgentsPage />} />
                <Route path="/knowledge" element={<KnowledgePage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/integrations" element={<IntegrationsPage />} />
                <Route path="/team" element={<TeamPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Routes>
            </Shell>
          </WorkspaceProvider>
        </BrowserRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
