import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { clock, money, shortDate, when } from "@/lib/format";
import type { Overview } from "@/lib/types";
import { useWorkspace } from "@/workspace";
import { ErrorBlock, LoadingBlock, PageHeader, StatusPill } from "@/components/states";

export function OverviewPage() {
  const { tenant } = useWorkspace();
  const query = useQuery({
    queryKey: ["tenant", tenant?.id, "overview"],
    enabled: Boolean(tenant),
    queryFn: () => api<Overview>(`/api/tenants/${tenant!.id}/overview`),
  });
  if (!tenant) return null;
  if (query.isLoading) return <LoadingBlock />;
  if (query.error) return <ErrorBlock error={query.error} onRetry={() => void query.refetch()} />;
  const data = query.data!;
  const terms = tenant.terminology;
  const cards = [
    { label: `Active ${terms.customers.toLowerCase()}`, value: String(data.cards.customers) },
    { label: `Today's ${terms.bookings.toLowerCase()}`, value: String(data.cards.todayBookings) },
    { label: `Upcoming ${terms.bookings.toLowerCase()}`, value: String(data.cards.upcomingBookings) },
    { label: "AI-handled conversations", value: String(data.cards.aiConversations) },
    { label: "Pending handovers", value: String(data.cards.pendingHandovers) },
    { label: "Confirmed revenue this month", value: money(data.cards.estimatedRevenueCents, data.cards.currency) },
  ];
  const handling = [
    { name: "AI", value: data.handling.ai, color: "var(--chart-1)" },
    { name: "Staff", value: data.handling.human, color: "var(--chart-2)" },
    { name: "Waiting", value: data.handling.waiting, color: "var(--chart-4)" },
    { name: "Resolved", value: data.handling.resolved, color: "var(--chart-3)" },
  ].filter((item) => item.value > 0);

  return (
    <div>
      <PageHeader
        title={`${tenant.name}`}
        description={`${terms.industryLabel} workspace. Figures below come from this business's bookings, conversations, and messages.`}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <div key={card.label} className="rounded-lg border bg-card px-4 py-3">
            <p className="text-xs text-muted-foreground">{card.label}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{card.value}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-3 xl:grid-cols-2">
        <ChartCard title={`${terms.bookings} over the last 14 days`}>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={data.bookingsOverTime}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11 }} interval={1} />
              <YAxis allowDecimals={false} width={28} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="var(--chart-1)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title={`${terms.customer} messages over the last 14 days`}>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={data.enquiriesOverTime}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 11 }} interval={1} />
              <YAxis allowDecimals={false} width={28} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="var(--chart-2)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title={`AI and staff conversations · ${data.resolutionRate}% resolved`}>
          {handling.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No conversations yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={handling} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72}>
                  {handling.map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
        <ChartCard title={`${terms.booking} sources`}>
          {data.sources.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No bookings in this window.</p>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={data.sources} layout="vertical" margin={{ left: 24 }}>
                <CartesianGrid horizontal={false} stroke="var(--border)" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="label" width={110} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="var(--chart-3)" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <ListCard title="Today's schedule" empty={`No ${terms.bookings.toLowerCase()} today.`} items={data.schedule}>
          {data.schedule.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 py-2">
              <div>
                <p className="text-sm font-medium">{item.customerName}</p>
                <p className="text-xs text-muted-foreground">
                  {clock(item.startsAt, data.timezone)} · {item.serviceName} · {item.resourceName}
                </p>
              </div>
              <StatusPill status={item.status} />
            </li>
          ))}
        </ListCard>
        <ListCard title="Recent conversations" empty="No conversations yet." items={data.recentConversations}>
          {data.recentConversations.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 py-2">
              <div>
                <Link to={`/inbox?conversation=${item.id}`} className="text-sm font-medium hover:underline">
                  {item.customerName}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {item.channel} · {when(item.lastMessageAt, data.timezone)}
                </p>
              </div>
              <StatusPill status={item.status} />
            </li>
          ))}
        </ListCard>
        <ListCard title={`Recent ${terms.bookings.toLowerCase()}`} empty="No recent bookings." items={data.recentBookings}>
          {data.recentBookings.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 py-2">
              <div>
                <p className="text-sm font-medium">
                  {item.reference} · {item.customerName}
                </p>
                <p className="text-xs text-muted-foreground">
                  {item.serviceName} · {when(item.startsAt, data.timezone)}
                </p>
              </div>
              <StatusPill status={item.status} />
            </li>
          ))}
        </ListCard>
        <ListCard
          title="Agent activity and pending staff actions"
          empty="Nothing waiting."
          items={[...data.pendingActions, ...data.activity]}
        >
          {data.pendingActions.map((item) => (
            <li key={item.id} className="py-2 text-sm">
              <Link to="/inbox" className="hover:underline">
                {item.text}
              </Link>
            </li>
          ))}
          {data.activity.map((item) => (
            <li key={item.id} className="py-2">
              <p className="text-sm">{item.text}</p>
              <p className="text-xs text-muted-foreground">{when(item.at, data.timezone)}</p>
            </li>
          ))}
        </ListCard>
      </div>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <h2 className="mb-2 text-sm font-medium">{title}</h2>
      {children}
    </section>
  );
}

function ListCard({ title, empty, items, children }: { title: string; empty: string; items: unknown[]; children: ReactNode }) {
  return (
    <section className="rounded-lg border bg-card px-4 py-3">
      <h2 className="text-sm font-medium">{title}</h2>
      {items.length === 0 ? <p className="py-6 text-sm text-muted-foreground">{empty}</p> : <ul className="divide-y">{children}</ul>}
    </section>
  );
}
