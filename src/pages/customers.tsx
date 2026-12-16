import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBlock, LoadingBlock, PageHeader, StatusPill } from "@/components/states";
import { api } from "@/lib/api";
import { when } from "@/lib/format";
import type { Customer } from "@/lib/types";
import { customerSchema } from "@shared/schemas.ts";
import { useWorkspace } from "@/workspace";

type CustomerDetail = Customer & {
  bookings: { id: string; reference: string; status: string; startsAt: string; source: string; serviceName: string; resourceName: string }[];
  conversations: { id: string; subject: string; status: string; channel: string; summary: string; lastMessageAt: string }[];
  memberships: { plan_name: string; status: string; starts_on: string; ends_on: string }[];
};

export function CustomersPage() {
  const { tenant } = useWorkspace();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ["tenant", tenant?.id, "customers", q],
    enabled: Boolean(tenant),
    queryFn: () => api<Customer[]>(`/api/tenants/${tenant!.id}/customers?q=${encodeURIComponent(q)}`),
  });
  if (!tenant) return null;
  const terms = tenant.terminology;
  return (
    <div>
      <PageHeader
        title={terms.customers}
        description={`People this ${terms.industryLabel.toLowerCase()} can book and message.`}
        action={<Button onClick={() => setOpen(true)}>Add {terms.customer.toLowerCase()}</Button>}
      />
      <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder={`Search ${terms.customers.toLowerCase()}`} className="mb-3 max-w-sm" />
      {query.isLoading ? <LoadingBlock /> : null}
      {query.error ? <ErrorBlock error={query.error} onRetry={() => void query.refetch()} /> : null}
      {query.data?.length === 0 ? <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">No matches.</p> : null}
      {query.data && query.data.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Phone</th>
                <th className="px-3 py-2 font-medium">Email</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">{terms.bookings}</th>
                <th className="px-3 py-2 font-medium">Last interaction</th>
                <th className="px-3 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {query.data.map((customer) => (
                <tr key={customer.id} className="border-b last:border-0">
                  <td className="px-3 py-2">
                    <Link className="font-medium hover:underline" to={`/customers/${customer.id}`}>
                      {customer.name}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{customer.phone || "—"}</td>
                  <td className="px-3 py-2">{customer.email || "—"}</td>
                  <td className="px-3 py-2">{customer.customerType}</td>
                  <td className="px-3 py-2">{customer.bookingCount}</td>
                  <td className="px-3 py-2">{customer.lastInteraction ? when(customer.lastInteraction, tenant.timezone) : "—"}</td>
                  <td className="px-3 py-2">
                    <StatusPill status={customer.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <CustomerDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

export function CustomerPage() {
  const { tenant } = useWorkspace();
  const { customerId = "" } = useParams();
  const query = useQuery({
    queryKey: ["tenant", tenant?.id, "customer", customerId],
    enabled: Boolean(tenant && customerId),
    queryFn: () => api<CustomerDetail>(`/api/tenants/${tenant!.id}/customers/${customerId}`),
  });
  if (!tenant) return null;
  if (query.isLoading) return <LoadingBlock />;
  if (query.error) return <ErrorBlock error={query.error} />;
  const customer = query.data!;
  return (
    <div>
      <PageHeader title={customer.name} description={`${customer.customerType} · registered ${when(customer.registeredAt, tenant.timezone, false)}`} />
      <div className="grid gap-3 lg:grid-cols-3">
        <section className="rounded-lg border bg-card p-4 lg:col-span-1">
          <p className="text-sm">{customer.phone || "No phone"}</p>
          <p className="text-sm">{customer.email || "No email"}</p>
          <div className="mt-2">
            <StatusPill status={customer.status} />
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            {customer.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-muted px-2 py-0.5 text-xs">
                {tag}
              </span>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">{customer.notes || "No notes."}</p>
          {customer.memberships?.length ? (
            <div className="mt-3 text-sm">
              {customer.memberships.map((plan) => (
                <p key={plan.plan_name}>
                  {plan.plan_name} · {plan.status}
                </p>
              ))}
            </div>
          ) : null}
        </section>
        <section className="rounded-lg border bg-card p-4">
          <h2 className="text-sm font-medium">{tenant.terminology.bookings}</h2>
          {customer.bookings.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No bookings yet.</p> : null}
          <ul className="mt-2 divide-y">
            {customer.bookings.map((booking) => (
              <li key={booking.id} className="py-2 text-sm">
                <p className="font-medium">{booking.reference}</p>
                <p className="text-muted-foreground">
                  {booking.serviceName} · {booking.resourceName} · {when(booking.startsAt, tenant.timezone)}
                </p>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-lg border bg-card p-4">
          <h2 className="text-sm font-medium">Conversations</h2>
          {customer.conversations.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No conversations yet.</p> : null}
          <ul className="mt-2 divide-y">
            {customer.conversations.map((item) => (
              <li key={item.id} className="py-2 text-sm">
                <Link className="font-medium hover:underline" to={`/inbox?conversation=${item.id}`}>
                  {item.subject || item.channel}
                </Link>
                <p className="text-muted-foreground">{item.summary}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function CustomerDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { tenant } = useWorkspace();
  const queryClient = useQueryClient();
  const form = useForm<z.input<typeof customerSchema>>({
    resolver: zodResolver(customerSchema),
    defaultValues: { name: "", phone: "", email: "", notes: "", status: "active", tags: [], customerType: "" },
  });
  const mutation = useMutation({
    mutationFn: (body: z.infer<typeof customerSchema>) =>
      api(`/api/tenants/${tenant!.id}/customers`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      toast.success("Saved");
      onOpenChange(false);
      form.reset();
      void queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id, "customers"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (!tenant) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add {tenant.terminology.customer.toLowerCase()}</DialogTitle>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={form.handleSubmit((values) => mutation.mutate(customerSchema.parse(values)))}>
          <label className="grid gap-1 text-sm">
            <Label>Name</Label>
            <Input {...form.register("name")} />
            <span className="text-xs text-destructive">{form.formState.errors.name?.message}</span>
          </label>
          <label className="grid gap-1 text-sm">
            <Label>Phone</Label>
            <Input {...form.register("phone")} />
          </label>
          <label className="grid gap-1 text-sm">
            <Label>Email</Label>
            <Input {...form.register("email")} />
          </label>
          <label className="grid gap-1 text-sm">
            <Label>Notes</Label>
            <Textarea {...form.register("notes")} />
          </label>
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
