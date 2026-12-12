import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBlock, LoadingBlock, PageHeader, StatusPill } from "@/components/states";
import { api } from "@/lib/api";
import { clock, dateKey, money, shiftDate, todayKey, when } from "@/lib/format";
import type { Appointment } from "@/lib/types";
import { appointmentSchema, rescheduleSchema } from "@shared/schemas.ts";
import { SOURCE_LABELS, STATUS_LABELS } from "@shared/industry.ts";
import { useWorkspace } from "@/workspace";

type Catalog = {
  services: { id: string; name: string; durationMin: number; priceCents: number }[];
  resources: { id: string; name: string; kind: string }[];
};

const STATUSES = ["pending", "confirmed", "completed", "no_show", "cancelled"] as const;

export function BookingsPage() {
  const { tenant } = useWorkspace();
  const [mode, setMode] = useState<"day" | "week" | "month" | "list">("week");
  const [cursor, setCursor] = useState(() => todayKey(tenant?.timezone ?? "Asia/Kolkata"));
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Appointment | null>(null);
  const range = useMemo(() => rangeFor(mode, cursor), [mode, cursor]);
  const query = useQuery({
    queryKey: ["tenant", tenant?.id, "appointments", range.from, range.to, status, q],
    enabled: Boolean(tenant),
    queryFn: () => {
      const params = new URLSearchParams({ from: range.from, to: range.to });
      if (status !== "all") params.set("status", status);
      if (q.trim()) params.set("q", q.trim());
      return api<Appointment[]>(`/api/tenants/${tenant!.id}/appointments?${params}`);
    },
  });
  if (!tenant) return null;
  const terms = tenant.terminology;

  return (
    <div>
      <PageHeader
        title={terms.bookings}
        description={`Create, reschedule, and update ${terms.bookings.toLowerCase()}. The form uses ${terms.industryLabel.toLowerCase()} labels.`}
        action={<Button onClick={() => setOpen(true)}>New {terms.booking.toLowerCase()}</Button>}
      />
      <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="flex rounded-lg border bg-card p-0.5">
          {(["day", "week", "month", "list"] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={`rounded-md px-3 py-1 text-sm capitalize ${mode === item ? "bg-muted font-medium" : "text-muted-foreground"}`}
              onClick={() => setMode(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setCursor(shiftDate(cursor, mode === "month" ? -28 : mode === "week" ? -7 : -1))}>
            Previous
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCursor(todayKey(tenant.timezone))}>
            Today
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCursor(shiftDate(cursor, mode === "month" ? 28 : mode === "week" ? 7 : 1))}>
            Next
          </Button>
          <span className="text-sm text-muted-foreground">{range.label}</span>
        </div>
        <div className="flex flex-1 gap-2 lg:justify-end">
          <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search name or reference" className="max-w-xs" />
          <Select value={status} onValueChange={(value) => setStatus(value ?? "all")}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All statuses">{status === "all" ? "All statuses" : (STATUS_LABELS[status] ?? status)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {STATUSES.map((item) => (
                <SelectItem key={item} value={item}>
                  {STATUS_LABELS[item] ?? item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {query.isLoading ? <LoadingBlock /> : null}
      {query.error ? <ErrorBlock error={query.error} onRetry={() => void query.refetch()} /> : null}
      {query.data ? (
        mode === "list" ? (
          <BookingTable rows={query.data} timezone={tenant.timezone} terms={terms} onOpen={setSelected} />
        ) : (
          <Calendar
            mode={mode}
            cursor={cursor}
            rows={query.data}
            timezone={tenant.timezone}
            onOpen={setSelected}
            onPickDay={(day) => {
              setCursor(day);
              setMode("day");
            }}
          />
        )
      ) : null}
      <BookingDialog open={open} onOpenChange={setOpen} />
      <BookingDetail booking={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function BookingTable({
  rows,
  timezone,
  terms,
  onOpen,
}: {
  rows: Appointment[];
  timezone: string;
  terms: { customer: string; resource: string; service: string };
  onOpen: (row: Appointment) => void;
}) {
  if (rows.length === 0) return <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">Nothing in this range.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="border-b text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Reference</th>
            <th className="px-3 py-2 font-medium">{terms.customer}</th>
            <th className="px-3 py-2 font-medium">{terms.service}</th>
            <th className="px-3 py-2 font-medium">{terms.resource}</th>
            <th className="px-3 py-2 font-medium">When</th>
            <th className="px-3 py-2 font-medium">Source</th>
            <th className="px-3 py-2 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="cursor-pointer border-b last:border-0 hover:bg-muted/50" onClick={() => onOpen(row)}>
              <td className="px-3 py-2 font-medium">{row.reference}</td>
              <td className="px-3 py-2">{row.customerName}</td>
              <td className="px-3 py-2">{row.serviceName}</td>
              <td className="px-3 py-2">{row.resourceName}</td>
              <td className="px-3 py-2">{when(row.startsAt, timezone)}</td>
              <td className="px-3 py-2">{row.sourceLabel}</td>
              <td className="px-3 py-2">
                <StatusPill status={row.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Calendar({
  mode,
  cursor,
  rows,
  timezone,
  onOpen,
  onPickDay,
}: {
  mode: "day" | "week" | "month";
  cursor: string;
  rows: Appointment[];
  timezone: string;
  onOpen: (row: Appointment) => void;
  onPickDay: (day: string) => void;
}) {
  const days = mode === "day" ? [cursor] : mode === "week" ? Array.from({ length: 7 }, (_, index) => shiftDate(weekStart(cursor), index)) : monthDays(cursor);
  return (
    <div className={mode === "month" ? "grid grid-cols-7 gap-px overflow-hidden rounded-lg border bg-border" : "grid gap-3 md:grid-cols-7"}>
      {mode === "month"
        ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label) => (
            <div key={label} className="bg-card px-2 py-1 text-xs text-muted-foreground">
              {label}
            </div>
          ))
        : null}
      {days.map((day, index) => {
        const items = day ? rows.filter((row) => dateKey(row.startsAt, timezone) === day) : [];
        if (!day) return <div key={`pad-${index}`} className="min-h-24 bg-muted/30" />;
        return (
          <button
            key={day}
            type="button"
            className="min-h-28 bg-card p-2 text-left"
            onClick={() => (mode === "month" ? onPickDay(day) : undefined)}
          >
            <p className="text-xs text-muted-foreground">{day.slice(8)} {mode !== "month" ? day.slice(5, 7) : ""}</p>
            <div className="mt-1 space-y-1">
              {items.slice(0, mode === "month" ? 3 : 8).map((item) => (
                <span
                  key={item.id}
                  role="link"
                  className="block truncate rounded bg-muted px-1.5 py-0.5 text-xs"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpen(item);
                  }}
                >
                  {mode !== "month" ? `${clock(item.startsAt, timezone)} ` : ""}
                  {item.customerName}
                </span>
              ))}
              {items.length > 3 && mode === "month" ? <span className="text-xs text-muted-foreground">+{items.length - 3}</span> : null}
            </div>
          </button>
        );
      })}
    </div>
  );
}

function BookingDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { tenant } = useWorkspace();
  const queryClient = useQueryClient();
  const catalog = useQuery({
    queryKey: ["tenant", tenant?.id, "catalog"],
    enabled: Boolean(tenant) && open,
    queryFn: () => api<Catalog>(`/api/tenants/${tenant!.id}/catalog`),
  });
  const hotel = tenant?.industry === "hotel";
  const schema = appointmentSchema.superRefine((value, ctx) => {
    if (!value.customerId && !value.customerName) ctx.addIssue({ code: "custom", message: "Enter a name", path: ["customerName"] });
    if (hotel && !value.checkOut) ctx.addIssue({ code: "custom", message: "Check-out is required", path: ["checkOut"] });
    if (!hotel && !value.time) ctx.addIssue({ code: "custom", message: "A start time is required", path: ["time"] });
  });
  const form = useForm<z.input<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { customerName: "", date: todayKey(tenant?.timezone ?? "Asia/Kolkata"), time: "10:00", notes: "", source: "manual", serviceId: "" },
  });
  const mutation = useMutation({
    mutationFn: (body: z.infer<typeof schema>) => api(`/api/tenants/${tenant!.id}/appointments`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (created) => {
      const booking = created as Appointment;
      toast.success(`${booking.reference} saved`);
      onOpenChange(false);
      void queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (!tenant) return null;
  const terms = tenant.terminology;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New {terms.booking.toLowerCase()}</DialogTitle>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={form.handleSubmit((values) => mutation.mutate(schema.parse(values)))}>
          <Field label={terms.customer} error={form.formState.errors.customerName?.message}>
            <Input {...form.register("customerName")} />
          </Field>
          <Field label={terms.service} error={form.formState.errors.serviceId?.message}>
            <Select value={form.watch("serviceId")} onValueChange={(value) => form.setValue("serviceId", value ?? "", { shouldValidate: true })}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={`Choose a ${terms.service.toLowerCase()}`}>
                  {(value: string | null) =>
                    catalog.data?.services.find((service) => service.id === value)?.name ?? `Choose a ${terms.service.toLowerCase()}`
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(catalog.data?.services ?? []).map((service) => (
                  <SelectItem key={service.id} value={service.id}>
                    {service.name} · {money(service.priceCents)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={terms.resource}>
            <Select value={form.watch("resourceId") ?? ""} onValueChange={(value) => form.setValue("resourceId", value || undefined)}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="First available">
                  {(value: string | null) =>
                    catalog.data?.resources.find((resource) => resource.id === value)?.name ?? "First available"
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(catalog.data?.resources ?? []).map((resource) => (
                  <SelectItem key={resource.id} value={resource.id}>
                    {resource.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={hotel ? "Check-in" : "Date"} error={form.formState.errors.date?.message}>
              <Input type="date" {...form.register("date")} />
            </Field>
            {hotel ? (
              <Field label="Check-out" error={form.formState.errors.checkOut?.message}>
                <Input type="date" {...form.register("checkOut")} />
              </Field>
            ) : (
              <Field label="Time" error={form.formState.errors.time?.message}>
                <Input type="time" {...form.register("time")} />
              </Field>
            )}
          </div>
          <Field label="Notes">
            <Textarea {...form.register("notes")} />
          </Field>
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving…" : `Save ${terms.booking.toLowerCase()}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BookingDetail({ booking, onClose }: { booking: Appointment | null; onClose: () => void }) {
  const { tenant } = useWorkspace();
  const queryClient = useQueryClient();
  const form = useForm<z.input<typeof rescheduleSchema>>({
    resolver: zodResolver(rescheduleSchema),
    values: booking
      ? {
          date: dateKey(booking.startsAt, tenant?.timezone ?? "Asia/Kolkata"),
          time: new Intl.DateTimeFormat("en-GB", { timeZone: tenant?.timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(booking.startsAt)),
        }
      : undefined,
  });
  const run = useMutation({
    mutationFn: async (action: { kind: "status"; status: string } | { kind: "move"; body: z.infer<typeof rescheduleSchema> }) => {
      if (!tenant || !booking) return;
      if (action.kind === "status") {
        return api(`/api/tenants/${tenant.id}/appointments/${booking.id}/status`, { method: "POST", body: JSON.stringify({ status: action.status }) });
      }
      return api(`/api/tenants/${tenant.id}/appointments/${booking.id}/reschedule`, { method: "POST", body: JSON.stringify(action.body) });
    },
    onSuccess: () => {
      toast.success("Booking updated");
      onClose();
      void queryClient.invalidateQueries({ queryKey: ["tenant", tenant?.id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (!tenant) return null;
  return (
    <Dialog open={Boolean(booking)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {booking ? (
          <>
            <DialogHeader>
              <DialogTitle>
                {booking.reference} · {booking.customerName}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-1 text-sm">
              <p>
                {booking.serviceName} with {booking.resourceName}
              </p>
              <p className="text-muted-foreground">
                {when(booking.startsAt, tenant.timezone)} – {clock(booking.endsAt, tenant.timezone)}
              </p>
              <p className="text-muted-foreground">{SOURCE_LABELS[booking.source] ?? booking.source}</p>
              <StatusPill status={booking.status} />
              {booking.notes ? <p>{booking.notes}</p> : null}
            </div>
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={form.handleSubmit((values) => run.mutate({ kind: "move", body: rescheduleSchema.parse(values) }))}
            >
              <Field label="Move to date">
                <Input type="date" {...form.register("date")} />
              </Field>
              {tenant.industry === "hotel" ? (
                <Field label="Check-out">
                  <Input type="date" {...form.register("checkOut")} />
                </Field>
              ) : (
                <Field label="Time">
                  <Input type="time" {...form.register("time")} />
                </Field>
              )}
              <Button type="submit" variant="outline" disabled={run.isPending}>
                Reschedule
              </Button>
            </form>
            <div className="flex flex-wrap gap-2">
              {STATUSES.filter((status) => status !== booking.status).map((status) => (
                <Button key={status} variant="outline" size="sm" disabled={run.isPending} onClick={() => run.mutate({ kind: "status", status })}>
                  Mark {status.replace("_", " ")}
                </Button>
              ))}
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-sm">
      <Label>{label}</Label>
      {children}
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </label>
  );
}

function rangeFor(mode: "day" | "week" | "month" | "list", cursor: string) {
  if (mode === "day") return { from: cursor, to: cursor, label: cursor };
  if (mode === "list") return { from: shiftDate(cursor, -21), to: shiftDate(cursor, 45), label: "Recent and upcoming" };
  if (mode === "week") {
    const start = weekStart(cursor);
    return { from: start, to: shiftDate(start, 6), label: `${start} – ${shiftDate(start, 6)}` };
  }
  const start = `${cursor.slice(0, 8)}01`;
  const [year, month] = start.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const end = `${cursor.slice(0, 8)}${String(last).padStart(2, "0")}`;
  return { from: start, to: end, label: start.slice(0, 7) };
}

function weekStart(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return shiftDate(date, -weekday);
}

function monthDays(cursor: string) {
  const start = `${cursor.slice(0, 8)}01`;
  const pad = new Date(Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, 1)).getUTCDay();
  const [year, month] = start.split("-").map(Number);
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: pad }, () => null);
  for (let day = 1; day <= count; day += 1) cells.push(`${start.slice(0, 8)}${String(day).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  return cells;
}
