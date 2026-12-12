import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/states";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { TERMINOLOGY, type Industry } from "@shared/industry.ts";
import { useWorkspace } from "@/workspace";

type Directory = {
  tenants: { id: string; name: string; slug: string; industry: Industry; timezone: string; customers: number }[];
  customers: {
    id: string;
    name: string;
    phone: string;
    email: string;
    customerType: string;
    status: string;
    tenantId: string;
    tenantName: string;
    industry: Industry;
  }[];
};

export function PlatformPage() {
  const { me, setTenantId } = useWorkspace();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const query = useQuery({
    queryKey: ["platform", q],
    queryFn: () => api<Directory>(`/api/platform?q=${encodeURIComponent(q)}`),
    enabled: me?.role === "super_admin",
  });

  if (me?.role !== "super_admin") return <Navigate to="/" replace />;

  function openWorkspace(tenantId: string) {
    setTenantId(tenantId);
    void navigate("/");
  }

  function openCustomer(tenantId: string, customerId: string) {
    setTenantId(tenantId);
    void navigate(`/customers/${customerId}`);
  }

  return (
    <div>
      <PageHeader
        title="All customers"
        description="Every workspace on Meridian, and the people booked with each one. Open a workspace to work inside it."
      />
      {query.isLoading ? <LoadingBlock /> : null}
      {query.error ? <ErrorBlock error={query.error} onRetry={() => void query.refetch()} /> : null}
      {query.data ? (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {query.data.tenants.map((tenant) => (
              <button
                key={tenant.id}
                type="button"
                onClick={() => openWorkspace(tenant.id)}
                className="rounded-lg border bg-card p-4 text-left hover:bg-muted"
              >
                <span className="block font-medium">{tenant.name}</span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  {TERMINOLOGY[tenant.industry].industryLabel} · {tenant.customers} {TERMINOLOGY[tenant.industry].customers.toLowerCase()}
                </span>
              </button>
            ))}
          </div>
          <div>
            <Input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search people or workspaces"
              className="mb-3 max-w-sm"
              aria-label="Search every customer"
            />
            {query.data.customers.length === 0 ? (
              <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">No matches.</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border bg-card">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="border-b text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Name</th>
                      <th className="px-3 py-2 font-medium">Workspace</th>
                      <th className="px-3 py-2 font-medium">Phone</th>
                      <th className="px-3 py-2 font-medium">Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {query.data.customers.map((customer) => (
                      <tr key={customer.id} className="border-b last:border-0">
                        <td className="px-3 py-2">
                          <button type="button" className="font-medium hover:underline" onClick={() => openCustomer(customer.tenantId, customer.id)}>
                            {customer.name}
                          </button>
                        </td>
                        <td className="px-3 py-2">{customer.tenantName}</td>
                        <td className="px-3 py-2">{customer.phone || "—"}</td>
                        <td className="px-3 py-2">{customer.customerType || TERMINOLOGY[customer.industry].customer}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
