import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/states";
import { api } from "@/lib/api";
import { when } from "@/lib/format";
import { INDUSTRIES } from "@shared/industry.ts";
import { useWorkspace } from "@/workspace";

type Audit = { id: string; actor: string; action: string; entity: string; createdAt: string };

export function SettingsPage() {
  const { tenant, me, setTenantId } = useWorkspace();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState<(typeof INDUSTRIES)[number]>("salon");
  const audit = useQuery({
    queryKey: ["tenant", tenant?.id, "audit"],
    enabled: Boolean(tenant),
    queryFn: () => api<Audit[]>(`/api/tenants/${tenant!.id}/audit`),
  });
  const create = useMutation({
    mutationFn: () => api<{ id: string }>("/api/tenants", { method: "POST", body: JSON.stringify({ name, industry }) }),
    onSuccess: async (created) => {
      toast.success("Workspace created");
      await queryClient.invalidateQueries({ queryKey: ["tenants"] });
      setTenantId(created.id);
      setName("");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (!tenant) return null;
  return (
    <div className="space-y-4">
      <PageHeader title="Settings" description="Workspace identity, AI mode, and the audit trail for booking changes." />
      <section className="rounded-lg border bg-card p-4 text-sm">
        <h2 className="font-medium">{tenant.name}</h2>
        <p className="text-muted-foreground">
          {tenant.terminology.industryLabel} · {tenant.timezone} · {tenant.slug}
        </p>
        <p className="mt-2">
          Signed in as {me?.name} · user ID {me?.loginId} · {me?.role === "super_admin" ? "Super admin" : me?.role === "manager" ? "Manager" : "Receptionist"}.
        </p>
        <p className="mt-1 text-muted-foreground">
          AI: {me?.aiMode === "live" ? `Gemini live (${me.model})` : "Demo mode until GEMINI_API_KEY is set. Demo replies are labelled and still write real bookings."}
        </p>
      </section>
      {me?.role === "super_admin" ? <section className="rounded-lg border bg-card p-4">
        <h2 className="text-sm font-medium">New workspace</h2>
        <p className="mt-1 text-sm text-muted-foreground">Salon and other service businesses start from the shared platform with their own terminology.</p>
        <form
          className="mt-3 flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
        >
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Business name" className="sm:max-w-xs" />
          <Select value={industry} onValueChange={(value) => setIndustry((value ?? "salon") as (typeof INDUSTRIES)[number])}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INDUSTRIES.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="submit" disabled={name.trim().length < 2 || create.isPending}>
            Create
          </Button>
        </form>
      </section> : null}
      <section className="rounded-lg border bg-card">
        <h2 className="border-b px-4 py-3 text-sm font-medium">Audit log</h2>
        {audit.isLoading ? <LoadingBlock /> : null}
        {audit.error ? <ErrorBlock error={audit.error} /> : null}
        <ul className="divide-y">
          {audit.data?.length === 0 ? <li className="px-4 py-6 text-sm text-muted-foreground">No booking changes yet.</li> : null}
          {audit.data?.map((item) => (
            <li key={item.id} className="px-4 py-3 text-sm">
              <p>
                {item.actor} · {item.action}
              </p>
              <p className="text-xs text-muted-foreground">{when(item.createdAt, tenant.timezone)}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
