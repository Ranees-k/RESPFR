import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { io } from "socket.io-client";
import { api } from "@/lib/api.ts";
import type { Me, Tenant } from "@/lib/types.ts";

type WorkspaceValue = {
  me: Me | undefined;
  tenants: Tenant[];
  tenant: Tenant | undefined;
  tenantId: string;
  setTenantId: (id: string) => void;
  loading: boolean;
  error: Error | null;
};

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const meQuery = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/api/me") });
  const tenantQuery = useQuery({ queryKey: ["tenants"], queryFn: () => api<Tenant[]>("/api/tenants") });
  const [tenantId, setTenantId] = useState(() => localStorage.getItem("meridian.tenant") ?? "");
  const tenants = tenantQuery.data ?? [];
  const tenant = tenants.find((item) => item.id === tenantId) ?? tenants[0];

  useEffect(() => {
    if (tenant && tenant.id !== tenantId) setTenantId(tenant.id);
  }, [tenant, tenantId]);

  useEffect(() => {
    if (tenantId) localStorage.setItem("meridian.tenant", tenantId);
  }, [tenantId]);

  useEffect(() => {
    if (!tenant?.id) return;
    const socket = io({ path: "/socket.io", transports: ["websocket", "polling"] });
    const join = () => socket.emit("join", { tenantId: tenant.id });
    socket.on("connect", join);
    socket.on("event", () => {
      void queryClient.invalidateQueries({ queryKey: ["tenant", tenant.id] });
    });
    return () => {
      socket.disconnect();
    };
  }, [queryClient, tenant?.id]);

  const value = useMemo<WorkspaceValue>(
    () => ({
      me: meQuery.data,
      tenants,
      tenant,
      tenantId: tenant?.id ?? "",
      setTenantId,
      loading: meQuery.isLoading || tenantQuery.isLoading,
      error: (meQuery.error as Error | null) ?? (tenantQuery.error as Error | null),
    }),
    [meQuery.data, meQuery.error, meQuery.isLoading, tenant, tenantQuery.error, tenantQuery.isLoading, tenants],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("Workspace is missing");
  return value;
}
