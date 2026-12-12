import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/states";
import { api } from "@/lib/api";
import { shiftDate, shortDate, todayKey } from "@/lib/format";
import { useWorkspace } from "@/workspace";

type Analytics = {
  from: string;
  to: string;
  enquiries: number;
  bookings: number;
  aiConversations: number;
  handovers: number;
  averageResponseSeconds: number | null;
  bookingConversion: number;
  channels: { channel: string; count: number }[];
  daily: { date: string; bookings: number; enquiries: number }[];
};

export function AnalyticsPage() {
  const { tenant } = useWorkspace();
  const today = todayKey(tenant?.timezone ?? "Asia/Kolkata");
  const [from, setFrom] = useState(shiftDate(today, -29));
  const [to, setTo] = useState(today);
  const [channel, setChannel] = useState("all");
  const query = useQuery({
    queryKey: ["tenant", tenant?.id, "analytics", from, to, channel],
    enabled: Boolean(tenant),
    queryFn: () =>
      api<Analytics>(
        `/api/tenants/${tenant!.id}/analytics?from=${from}&to=${to}&channel=${channel === "all" ? "" : channel}`,
      ),
  });
  if (!tenant) return null;
  return (
    <div>
      <PageHeader title="Analytics" description="Counts are calculated from conversations and bookings in the selected range." />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="w-40" />
        <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="w-40" />
        <Select value={channel} onValueChange={(value) => setChannel(value ?? "all")}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All channels</SelectItem>
            <SelectItem value="whatsapp">WhatsApp</SelectItem>
            <SelectItem value="phone">Phone</SelectItem>
            <SelectItem value="web">Web</SelectItem>
            <SelectItem value="manual">Manual</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {query.isLoading ? <LoadingBlock /> : null}
      {query.error ? <ErrorBlock error={query.error} onRetry={() => void query.refetch()} /> : null}
      {query.data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Metric label="Enquiries" value={String(query.data.enquiries)} />
            <Metric label="Bookings" value={String(query.data.bookings)} />
            <Metric label="AI or resolved conversations" value={String(query.data.aiConversations)} />
            <Metric label="Human handovers" value={String(query.data.handovers)} />
            <Metric
              label="Average response"
              value={query.data.averageResponseSeconds == null ? "—" : `${query.data.averageResponseSeconds}s`}
            />
            <Metric label="AI bookings per 100 conversations" value={String(query.data.bookingConversion)} />
          </div>
          <section className="mt-4 rounded-lg border bg-card p-4">
            <h2 className="mb-2 text-sm font-medium">Daily enquiries and bookings</h2>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={query.data.daily}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11 }} interval={3} />
                <YAxis allowDecimals={false} width={28} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="enquiries" fill="var(--chart-2)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="bookings" fill="var(--chart-1)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </section>
          <section className="mt-4 rounded-lg border bg-card p-4">
            <h2 className="mb-2 text-sm font-medium">Channel breakdown</h2>
            <ul className="grid gap-2 sm:grid-cols-4">
              {query.data.channels.map((item) => (
                <li key={item.channel} className="rounded-md bg-muted px-3 py-2 text-sm">
                  <p className="capitalize">{item.channel}</p>
                  <p className="text-lg font-semibold">{item.count}</p>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}
