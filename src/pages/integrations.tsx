import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/states";
import { api } from "@/lib/api";
import { when } from "@/lib/format";
import { useWorkspace } from "@/workspace";

type Integration = {
  provider: string;
  status: "not_connected" | "demo_ready" | "connected";
  connected: boolean;
  simulated: boolean;
  credentialsPresent: boolean;
  description: string;
  lastSyncAt: string | null;
};

const TITLES: Record<string, string> = {
  whatsapp: "WhatsApp Business Platform",
  phone: "Phone and voice",
  web: "Website chat",
  google_calendar: "Google Calendar",
  payments: "Payment gateway",
};

export function IntegrationsPage() {
  const { tenant } = useWorkspace();
  const [note, setNote] = useState<Integration | null>(null);
  const query = useQuery({
    queryKey: ["tenant", tenant?.id, "integrations"],
    enabled: Boolean(tenant),
    queryFn: () => api<Integration[]>(`/api/tenants/${tenant!.id}/integrations`),
  });
  if (!tenant) return null;
  if (query.isLoading) return <LoadingBlock />;
  if (query.error) return <ErrorBlock error={query.error} onRetry={() => void query.refetch()} />;
  return (
    <div>
      <PageHeader
        title="Integrations"
        description="A channel is marked connected only after a real connection is stored. Demo-ready cards are simulated."
      />
      <div className="grid gap-3 md:grid-cols-2">
        {(query.data ?? []).map((item) => (
          <article key={item.provider} className="rounded-lg border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-sm font-medium">{TITLES[item.provider] ?? item.provider}</h2>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{label(item)}</span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{item.description}</p>
            {item.lastSyncAt ? <p className="mt-2 text-xs text-muted-foreground">Last sync {when(item.lastSyncAt, tenant.timezone)}</p> : null}
            {item.provider === "whatsapp" && item.credentialsPresent && !item.connected ? (
              <p className="mt-2 text-xs text-muted-foreground">Credentials are present. This build does not open a live WhatsApp session.</p>
            ) : null}
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setNote(item)}>
                Configure
              </Button>
              <Button size="sm" variant="ghost" disabled={!item.connected} title={item.connected ? "Disconnect" : "Nothing is connected"}>
                Disconnect
              </Button>
            </div>
          </article>
        ))}
      </div>
      <Dialog open={Boolean(note)} onOpenChange={(open) => !open && setNote(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{note ? (TITLES[note.provider] ?? note.provider) : "Integration"}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {note?.connected
              ? "This channel is connected."
              : note?.simulated
                ? "This card is demo-ready. It is not a live connection, so there is nothing to authenticate."
                : "This integration is not connected. A future release can store credentials here without marking it connected early."}
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function label(item: Integration) {
  if (item.connected) return "Connected";
  if (item.simulated) return "Demo ready";
  return "Not connected";
}
