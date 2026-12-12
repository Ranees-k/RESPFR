import { useQuery } from "@tanstack/react-query";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/states";
import { api } from "@/lib/api";
import { money, when } from "@/lib/format";
import { useWorkspace } from "@/workspace";

type Catalog = {
  industry: string;
  services: { id: string; name: string; description: string; durationMin: number; priceCents: number; category: string }[];
  resources: { id: string; name: string; kind: string; capacity: number; specialty?: string; roomNumber?: string; category?: string; floor?: number; beds?: number }[];
  classes: { id: string; name: string; startsAt: string; durationMin: number; capacity: number; trainerName: string | null }[];
  memberships: { plan_name: string; status: string; members: number }[];
};

export function CatalogPage() {
  const { tenant } = useWorkspace();
  const query = useQuery({
    queryKey: ["tenant", tenant?.id, "catalog"],
    enabled: Boolean(tenant),
    queryFn: () => api<Catalog>(`/api/tenants/${tenant!.id}/catalog`),
  });
  if (!tenant) return null;
  if (query.isLoading) return <LoadingBlock />;
  if (query.error) return <ErrorBlock error={query.error} onRetry={() => void query.refetch()} />;
  const data = query.data!;
  const terms = tenant.terminology;
  return (
    <div>
      <PageHeader title={terms.catalog} description={`${terms.services} and ${terms.resources.toLowerCase()} the agent is allowed to book.`} />
      <div className="grid gap-3 lg:grid-cols-2">
        <section className="rounded-lg border bg-card">
          <h2 className="border-b px-4 py-3 text-sm font-medium">{terms.services}</h2>
          {data.services.length === 0 ? <p className="p-4 text-sm text-muted-foreground">None yet.</p> : null}
          <ul className="divide-y">
            {data.services.map((service) => (
              <li key={service.id} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-medium">{service.name}</p>
                  <p className="text-sm">{money(service.priceCents)}</p>
                </div>
                <p className="text-xs text-muted-foreground">
                  {service.durationMin ? `${service.durationMin} min` : "Stay"}
                  {service.category ? ` · ${service.category}` : ""}
                </p>
                {service.description ? <p className="mt-1 text-sm text-muted-foreground">{service.description}</p> : null}
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-lg border bg-card">
          <h2 className="border-b px-4 py-3 text-sm font-medium">{terms.resources}</h2>
          <ul className="divide-y">
            {data.resources.map((resource) => (
              <li key={resource.id} className="px-4 py-3 text-sm">
                <p className="font-medium">{resource.name}</p>
                <p className="text-xs text-muted-foreground">
                  {resource.specialty || resource.kind}
                  {resource.roomNumber ? ` · Room ${resource.roomNumber}` : ""}
                  {resource.floor ? ` · Floor ${resource.floor}` : ""}
                  {resource.beds ? ` · ${resource.beds} beds` : ""}
                  {` · capacity ${resource.capacity}`}
                </p>
              </li>
            ))}
          </ul>
        </section>
        {data.classes.length > 0 ? (
          <section className="rounded-lg border bg-card">
            <h2 className="border-b px-4 py-3 text-sm font-medium">Class schedule</h2>
            <ul className="divide-y">
              {data.classes.map((item) => (
                <li key={item.id} className="px-4 py-3 text-sm">
                  <p className="font-medium">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {when(item.startsAt, tenant.timezone)} · {item.durationMin} min · {item.trainerName} · {item.capacity} spots
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {data.memberships.length > 0 ? (
          <section className="rounded-lg border bg-card">
            <h2 className="border-b px-4 py-3 text-sm font-medium">Membership plans</h2>
            <ul className="divide-y">
              {data.memberships.map((item) => (
                <li key={`${item.plan_name}-${item.status}`} className="flex justify-between px-4 py-3 text-sm">
                  <span>{item.plan_name}</span>
                  <span className="text-muted-foreground">
                    {item.members} {item.status}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
