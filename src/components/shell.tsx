import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AudioLines,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Building2,
  CalendarDays,
  ChevronsLeft,
  ChevronsRight,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Plug,
  Search,
  Settings,
  SlidersHorizontal,
  Users,
  UsersRound,
  Wrench,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { modulesOf, type Terminology } from "@shared/industry.ts";
import { api } from "@/lib/api";
import { useWorkspace } from "@/workspace";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/admin", label: "Admin", icon: SlidersHorizontal, ownerOnly: true },
  { to: "/platform", label: "All customers", icon: Building2, ownerOnly: true },
  { to: "/inbox", label: "AI Inbox", icon: Inbox, module: "inbox" },
  { to: "/bookings", label: "Bookings", icon: CalendarDays, term: "bookings" as const, module: "bookings" },
  { to: "/customers", label: "Customers", icon: Users, term: "customers" as const, module: "people" },
  { to: "/catalog", label: "Services & resources", icon: Wrench, term: "catalog" as const, module: "catalog" },
  { to: "/agents", label: "AI Agents", icon: Bot, module: "agent" },
  { to: "/voice", label: "Voice receptionist", icon: AudioLines, module: "agent" },
  { to: "/knowledge", label: "Knowledge Base", icon: BookOpen, module: "knowledge" },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/integrations", label: "Integrations", icon: Plug },
  { to: "/team", label: "Team", icon: UsersRound, term: "team" as const, module: "team" },
  { to: "/settings", label: "Settings", icon: Settings },
];

function navVisible(item: { module?: string }, modules: readonly string[]) {
  if (item.module === "catalog") return modules.includes("resources") || modules.includes("services");
  if (!item.module) return true;
  return modules.includes(item.module);
}

function crumb(path: string, terms: Terminology) {
  if (path.startsWith("/customers/")) return terms.customer;
  if (path === "/customers") return terms.customers;
  if (path === "/bookings") return terms.bookings;
  if (path === "/catalog") return terms.catalog;
  if (path === "/team") return terms.team;
  return CRUMB[path] ?? "Meridian";
}

const ROLE_LABEL = {
  super_admin: "Super admin",
  manager: "Manager",
  receptionist: "Receptionist",
} as const;

const CRUMB: Record<string, string> = {
  "/": "Overview",
  "/admin": "Admin",
  "/platform": "All customers",
  "/inbox": "AI Inbox",
  "/bookings": "Bookings",
  "/customers": "Customers",
  "/catalog": "Services & resources",
  "/agents": "AI Agents",
  "/voice": "Voice receptionist",
  "/knowledge": "Knowledge Base",
  "/analytics": "Analytics",
  "/integrations": "Integrations",
  "/team": "Team & staff",
  "/settings": "Settings",
};

export function Shell({ children }: { children: ReactNode }) {
  const { tenant, tenants, setTenantId, me, loading, error } = useWorkspace();
  const queryClient = useQueryClient();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const canSwitch = me?.role === "super_admin" && tenants.length > 1;
  const signOut = () => {
    void api("/api/logout", { method: "POST" }).finally(() => {
      queryClient.setQueryData(["me"], null);
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
    });
  };

  if (loading) {
    return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading workspace…</div>;
  }
  if (error || !tenant) {
    return (
      <div className="grid min-h-screen place-items-center px-6">
        <div className="max-w-md rounded-lg border bg-card p-6">
          <p className="font-medium">Workspace unavailable</p>
          <p className="mt-1 text-sm text-muted-foreground">{error?.message ?? "No business workspace was returned."}</p>
        </div>
      </div>
    );
  }

  const nav = (
    <WorkspaceNav
      collapsed={collapsed}
      tenantName={tenant.name}
      industry={tenant.terminology.industryLabel}
      customers={tenant.terminology.customers}
      bookings={tenant.terminology.bookings}
      catalog={tenant.terminology.catalog}
      team={tenant.terminology.team}
      modules={modulesOf(tenant.terminology)}
      tenants={tenants.map((item) => ({ id: item.id, name: item.name, industry: item.terminology.industryLabel }))}
      tenantId={tenant.id}
      canSwitch={canSwitch}
      role={me ? ROLE_LABEL[me.role] : ""}
      owner={me?.role === "super_admin"}
      onSwitch={setTenantId}
      onNavigate={() => setMobileOpen(false)}
      onSignOut={signOut}
    />
  );

  const section = crumb(location.pathname, tenant.terminology);

  return (
    <div className="flex min-h-screen bg-background">
      <aside className={cn("sticky top-0 hidden h-screen shrink-0 border-r bg-card md:flex md:flex-col", collapsed ? "w-16" : "w-60")}>
        {nav}
        <button
          type="button"
          className="flex h-10 items-center justify-center border-t text-muted-foreground hover:text-foreground"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
        </button>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-card/95 px-3 backdrop-blur md:px-5">
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Menu />
          </Button>
          <div className="hidden min-w-0 text-sm text-muted-foreground sm:block">
            <span>{tenant.name}</span>
            <span className="px-1.5">/</span>
            <span className="text-foreground">{section}</span>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <GlobalSearch tenantId={tenant.id} />
            <Notifications tenantId={tenant.id} />
            <Profile me={me} />
            <Button variant="outline" size="sm" onClick={signOut}>
              <LogOut />
              Sign out
            </Button>
          </div>
        </header>
        <main className="flex-1 px-3 py-4 md:px-6 md:py-6">{children}</main>
      </div>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation</SheetTitle>
          </SheetHeader>
          {nav}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function WorkspaceNav({
  collapsed,
  tenantName,
  industry,
  customers,
  bookings,
  catalog,
  team,
  modules,
  tenants,
  tenantId,
  canSwitch,
  role,
  owner,
  onSwitch,
  onNavigate,
  onSignOut,
}: {
  collapsed: boolean;
  tenantName: string;
  industry: string;
  customers: string;
  bookings: string;
  catalog: string;
  team: string;
  modules: readonly string[];
  tenants: { id: string; name: string; industry: string }[];
  tenantId: string;
  canSwitch: boolean;
  role: string;
  owner: boolean;
  onSwitch: (id: string) => void;
  onNavigate: () => void;
  onSignOut: () => void;
}) {
  const labels: Record<string, string> = { customers, bookings, catalog, team };
  const identity = (
    <span className={cn("flex w-full items-center gap-2 rounded-lg border bg-background px-2 py-1.5 text-left", collapsed && "justify-center px-0")}>
      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
        {tenantName.slice(0, 1)}
      </span>
      {collapsed ? null : (
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{tenantName}</span>
          <span className="block truncate text-xs text-muted-foreground">{role ? `${role} · ${industry}` : industry}</span>
        </span>
      )}
    </span>
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={cn("border-b p-3", collapsed && "px-2")}>
        {canSwitch ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                "flex w-full items-center gap-2 rounded-lg border bg-background px-2 py-1.5 text-left hover:bg-muted",
                collapsed && "justify-center px-0",
              )}
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
                {tenantName.slice(0, 1)}
              </span>
              {collapsed ? null : (
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{tenantName}</span>
                  <span className="block truncate text-xs text-muted-foreground">{role ? `${role} · ${industry}` : industry}</span>
                </span>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-64">
              <DropdownMenuGroup>
              <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
              {tenants.map((item) => (
                <DropdownMenuItem key={item.id} onClick={() => onSwitch(item.id)}>
                  <span className="min-w-0">
                    <span className="block truncate">{item.name}</span>
                    <span className="text-xs text-muted-foreground">{item.industry}</span>
                  </span>
                  {item.id === tenantId ? <span className="ml-auto text-xs text-muted-foreground">Active</span> : null}
                </DropdownMenuItem>
              ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          identity
        )}
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-2">
        {NAV.filter((item) => (!("ownerOnly" in item) || !item.ownerOnly || owner) && navVisible(item, modules)).map((item) => {
          const label = item.term ? labels[item.term] : item.label;
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={label}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  "flex items-start gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground",
                  collapsed && "justify-center",
                  isActive && "bg-muted font-medium text-foreground",
                )
              }
            >
              <Icon className="mt-0.5 size-4 shrink-0" />
              {collapsed ? null : <span className="min-w-0 whitespace-normal leading-snug">{label}</span>}
            </NavLink>
          );
        })}
      </nav>
      <div className={cn("border-t p-2", collapsed && "px-1")}>
        <button
          type="button"
          title="Sign out"
          onClick={onSignOut}
          className={cn(
            "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground",
            collapsed && "justify-center px-0",
          )}
        >
          <LogOut className="size-4 shrink-0" />
          {collapsed ? null : <span>Sign out</span>}
        </button>
      </div>
    </div>
  );
}

function GlobalSearch({ tenantId }: { tenantId: string }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const results = useQuery({
    queryKey: ["tenant", tenantId, "search", q],
    queryFn: () => api<{ type: string; id: string; label: string; hint: string; href: string }[]>(`/api/tenants/${tenantId}/search?q=${encodeURIComponent(q)}`),
    enabled: q.trim().length >= 2,
  });
  return (
    <div className="relative hidden w-64 sm:block">
      <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
      <Input
        value={q}
        onChange={(event) => {
          setQ(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Search customers, bookings"
        className="h-8 pl-8"
        aria-label="Search"
      />
      {open && q.trim().length >= 2 ? (
        <div className="absolute top-10 z-30 w-full rounded-lg border bg-popover p-1 shadow-md">
          {(results.data ?? []).length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">{results.isFetching ? "Searching…" : "No matches"}</p>
          ) : (
            results.data?.map((item) => (
              <button
                key={`${item.type}-${item.id}`}
                type="button"
                className="flex w-full flex-col rounded-md px-2 py-1.5 text-left hover:bg-muted"
                onClick={() => {
                  setOpen(false);
                  setQ("");
                  void navigate(item.href);
                }}
              >
                <span className="text-sm">{item.label}</span>
                <span className="text-xs text-muted-foreground">{item.hint}</span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}

function Notifications({ tenantId }: { tenantId: string }) {
  const queryClient = useQueryClient();
  const notes = useQuery({
    queryKey: ["tenant", tenantId, "notifications"],
    queryFn: () => api<{ id: string; title: string; body: string; read: boolean; createdAt: string }[]>(`/api/tenants/${tenantId}/notifications`),
  });
  const unread = (notes.data ?? []).filter((item) => !item.read).length;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="relative grid size-8 place-items-center rounded-lg hover:bg-muted" aria-label="Notifications">
        <Bell className="size-4" />
        {unread > 0 ? <span className="absolute top-1 right-1 size-2 rounded-full bg-amber-500" /> : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuGroup>
        <DropdownMenuLabel className="flex items-center justify-between">
          Notifications
          {unread > 0 ? (
            <button
              type="button"
              className="text-xs font-normal text-muted-foreground hover:text-foreground"
              onClick={() => {
                void api(`/api/tenants/${tenantId}/notifications/read`, { method: "POST" }).then(() =>
                  queryClient.invalidateQueries({ queryKey: ["tenant", tenantId, "notifications"] }),
                );
              }}
            >
              Mark read
            </button>
          ) : null}
        </DropdownMenuLabel>
        {(notes.data ?? []).length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted-foreground">No notifications yet.</p>
        ) : (
          notes.data?.slice(0, 8).map((item) => (
            <DropdownMenuItem key={item.id} className="items-start">
              <span>
                <span className="block text-sm">{item.title}</span>
                <span className="block text-xs text-muted-foreground">{item.body}</span>
              </span>
            </DropdownMenuItem>
          ))
        )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Profile({ me }: { me: { name: string; loginId: string; role: keyof typeof ROLE_LABEL; aiMode: string } | undefined }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="ml-1 flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-muted">
        <span className="grid size-7 place-items-center rounded-full bg-muted text-xs font-medium">{(me?.name ?? "U").slice(0, 1)}</span>
        <span className="hidden text-left md:block">
          <span className="block text-sm leading-tight">{me?.name ?? "Signed out"}</span>
          <span className="block text-xs text-muted-foreground">{me ? ROLE_LABEL[me.role] : ""}</span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
        <DropdownMenuLabel>
          <span className="block">{me?.name}</span>
          <span className="block font-normal text-muted-foreground">User ID {me?.loginId}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled>AI mode: {me?.aiMode === "live" ? "Gemini live" : "Demo"}</DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
