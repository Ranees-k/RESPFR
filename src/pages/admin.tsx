import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/states";
import { api } from "@/lib/api";
import type { Tenant } from "@/lib/types";
import {
  MODULES,
  SETUP_PRESETS,
  presetFor,
  resolveTerminology,
  setupFromTerminology,
  type EntityKind,
  type Industry,
  type ModuleId,
  type TenantSetup,
  TERMINOLOGY,
} from "@shared/industry.ts";
import { tenantSetupSchema } from "@shared/schemas.ts";
import { useWorkspace } from "@/workspace";

const INDUSTRY_ORDER = Object.keys(SETUP_PRESETS) as Industry[];

export function AdminPage() {
  const { me, tenants, setTenantId } = useWorkspace();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Tenant | null>(null);

  if (me?.role !== "super_admin") return <Navigate to="/" replace />;

  return (
    <div>
      <PageHeader
        title="Admin"
        description="When a workspace is added, name the people it serves and the roles that can be booked. The sidebar, catalog, and customer list use those names."
        action={<Button onClick={() => setCreating(true)}>New workspace</Button>}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {tenants.map((tenant) => (
          <article key={tenant.id} className="rounded-lg border bg-card p-4">
            <h2 className="font-medium">{tenant.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{tenant.terminology.industryLabel}</p>
            <p className="mt-3 text-sm">
              {tenant.terminology.customers} · {tenant.terminology.resources}
            </p>
            <p className="text-sm text-muted-foreground">
              {tenant.terminology.bookings} · {tenant.terminology.services} · {tenant.terminology.team}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(tenant)}>
                Edit setup
              </Button>
              {tenant.name === "ABC Dental Clinic" || tenant.name === "Grand Horizon Hotel" || tenant.name === "FitZone Gym" ? null : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (!window.confirm(`Remove ${tenant.name}? This deletes its people, bookings, and setup.`)) return;
                    void api(`/api/tenants/${tenant.id}`, { method: "DELETE" })
                      .then(async () => {
                        await queryClient.refetchQueries({ queryKey: ["tenants"] });
                        toast.success(`${tenant.name} was removed`);
                      })
                      .catch((error: Error) => toast.error(error.message));
                  }}
                >
                  Remove
                </Button>
              )}
            </div>
          </article>
        ))}
      </div>
      <SetupDialog
        open={creating}
        title="New workspace"
        submitLabel="Create workspace"
        industryEditable
        initialName=""
        initialIndustry="gym"
        initialSetup={presetFor("gym")}
        resetKey="create"
        onOpenChange={setCreating}
        onSubmit={async (name, industry, setup) => {
          const created = await api<Tenant>("/api/tenants", {
            method: "POST",
            body: JSON.stringify({ name, industry, setup }),
          });
          await queryClient.refetchQueries({ queryKey: ["tenants"] });
          setTenantId(created.id);
          toast.success(`${created.name} is ready. The desk is using these names.`);
          void navigate("/catalog");
        }}
      />
      <SetupDialog
        open={Boolean(editing)}
        title={editing ? `Setup for ${editing.name}` : "Setup"}
        submitLabel="Save setup"
        industryEditable={false}
        initialName={editing?.name ?? ""}
        initialIndustry={editing?.industry ?? "clinic"}
        initialSetup={editing ? setupFromTerminology(editing.terminology) : presetFor("clinic")}
        resetKey={editing?.id ?? "edit"}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        onSubmit={async (_name, _industry, setup) => {
          if (!editing) return;
          await api(`/api/tenants/${editing.id}/setup`, { method: "PATCH", body: JSON.stringify(setup) });
          await queryClient.refetchQueries({ queryKey: ["tenants"] });
          toast.success("Saved. The desk is using these names.");
          setEditing(null);
        }}
      />
    </div>
  );
}

function SetupDialog({
  open,
  title,
  submitLabel,
  industryEditable,
  initialName,
  initialIndustry,
  initialSetup,
  resetKey,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  title: string;
  submitLabel: string;
  industryEditable: boolean;
  initialName: string;
  initialIndustry: Industry;
  initialSetup: TenantSetup;
  resetKey: string;
  onOpenChange: (open: boolean) => void;
  onSubmit: (name: string, industry: Industry, setup: TenantSetup) => Promise<void>;
}) {
  const [name, setName] = useState(initialName);
  const [industry, setIndustry] = useState<Industry>(initialIndustry);
  const [setup, setSetup] = useState<TenantSetup>(initialSetup);
  const snapshot = useRef({ initialName, initialIndustry, initialSetup });
  snapshot.current = { initialName, initialIndustry, initialSetup };
  const mutation = useMutation({
    mutationFn: (body: TenantSetup) => onSubmit(name.trim(), industry, body),
    onError: (error: Error) => toast.error(error.message),
  });

  useEffect(() => {
    if (!open) return;
    setName(snapshot.current.initialName);
    setIndustry(snapshot.current.initialIndustry);
    setSetup(snapshot.current.initialSetup);
  }, [open, resetKey]);

  const preview = tenantSetupSchema.safeParse(setup);
  const terms = preview.success ? resolveTerminology(industry, preview.data) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          className="grid min-w-0 gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (industryEditable && name.trim().length < 2) {
              toast.error("Name the workspace");
              return;
            }
            const parsed = tenantSetupSchema.safeParse(setup);
            if (!parsed.success) {
              toast.error(parsed.error.issues[0]?.message ?? "Check the names");
              return;
            }
            mutation.mutate(parsed.data);
          }}
        >
          <div className="grid max-h-[60vh] min-w-0 gap-4 overflow-y-auto overflow-x-hidden pr-1">
            {industryEditable ? (
              <label className="grid gap-1 text-sm font-medium">
                Workspace name
                <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="FitZone Indiranagar" />
              </label>
            ) : null}
            <label className="grid gap-1 text-sm font-medium">
              Industry
              {industryEditable ? (
                <select
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm"
                  aria-label="Industry"
                  value={industry}
                  onChange={(event) => {
                    const next = event.target.value as Industry;
                    setIndustry(next);
                    setSetup(presetFor(next));
                  }}
                >
                  {INDUSTRY_ORDER.map((item) => (
                    <option key={item} value={item}>
                      {TERMINOLOGY[item].industryLabel}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-sm font-normal text-muted-foreground">{TERMINOLOGY[industry].industryLabel}</span>
              )}
            </label>
            <p className="text-xs text-muted-foreground">
              A clinic starts as patients and doctors. A gym starts as customers, coaches, and personal trainers. Change any name before you save.
            </p>
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">People served</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="grid gap-1 text-sm">
                  Singular
                  <Input
                    aria-label="Person singular"
                    value={setup.customer}
                    onChange={(event) => setSetup({ ...setup, customer: event.target.value })}
                  />
                </label>
                <label className="grid gap-1 text-sm">
                  Plural
                  <Input
                    aria-label="People plural"
                    value={setup.customers}
                    onChange={(event) => setSetup({ ...setup, customers: event.target.value })}
                  />
                </label>
              </div>
            </fieldset>
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">Bookable roles</legend>
              {setup.resourceKinds.map((kind, index) => (
                <div key={index} className="grid gap-2 rounded-lg border p-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="grid gap-1 text-sm">
                      Singular
                      <Input
                        aria-label={`Role ${index + 1} singular`}
                        value={kind.singular}
                        onChange={(event) => setKind(setSetup, index, { singular: event.target.value })}
                      />
                    </label>
                    <label className="grid gap-1 text-sm">
                      Plural
                      <Input
                        aria-label={`Role ${index + 1} plural`}
                        value={kind.plural}
                        onChange={(event) => setKind(setSetup, index, { plural: event.target.value })}
                      />
                    </label>
                  </div>
                  {setup.resourceKinds.length > 1 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setSetup((current) => ({
                          ...current,
                          resourceKinds: current.resourceKinds.filter((_, item) => item !== index),
                        }))
                      }
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
              ))}
              {setup.resourceKinds.length < 6 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setSetup((current) => ({
                      ...current,
                      resourceKinds: [...current.resourceKinds, { singular: "", plural: "" }],
                    }))
                  }
                >
                  Add a role
                </Button>
              ) : null}
            </fieldset>
            <Pair
              legend="Services"
              singular={setup.service}
              plural={setup.services}
              onSingular={(value) => setSetup({ ...setup, service: value })}
              onPlural={(value) => setSetup({ ...setup, services: value })}
            />
            <Pair
              legend="Bookings"
              singular={setup.booking}
              plural={setup.bookings}
              onSingular={(value) => setSetup({ ...setup, booking: value })}
              onPlural={(value) => setSetup({ ...setup, bookings: value })}
            />
            <label className="grid gap-1 text-sm font-medium">
              Team name
              <Input value={setup.team} onChange={(event) => setSetup({ ...setup, team: event.target.value })} />
            </label>
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">Modules on the desk</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {MODULES.map((id) => (
                  <label key={id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={setup.modules.includes(id)}
                      onChange={() =>
                        setSetup((current) => ({
                          ...current,
                          modules: current.modules.includes(id)
                            ? current.modules.filter((item) => item !== id)
                            : [...current.modules, id],
                        }))
                      }
                    />
                    {moduleName(id, setup)}
                  </label>
                ))}
              </div>
            </fieldset>
            {terms ? (
              <p className="rounded-lg bg-muted px-3 py-2 text-sm">{deskPreview(terms)}</p>
            ) : (
              <p className="text-sm text-muted-foreground">Finish each name to see how the desk will read.</p>
            )}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={mutation.isPending}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Pair({
  legend,
  singular,
  plural,
  onSingular,
  onPlural,
}: {
  legend: string;
  singular: string;
  plural: string;
  onSingular: (value: string) => void;
  onPlural: (value: string) => void;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Singular
          <Input aria-label={`${legend} singular`} value={singular} onChange={(event) => onSingular(event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">
          Plural
          <Input aria-label={`${legend} plural`} value={plural} onChange={(event) => onPlural(event.target.value)} />
        </label>
      </div>
    </fieldset>
  );
}

function setKind(setSetup: (value: TenantSetup | ((current: TenantSetup) => TenantSetup)) => void, index: number, patch: Partial<EntityKind>) {
  setSetup((current) => ({
    ...current,
    resourceKinds: current.resourceKinds.map((kind, item) => (item === index ? { ...kind, ...patch } : kind)),
  }));
}

function deskPreview(terms: ReturnType<typeof resolveTerminology>) {
  const modules = terms.modules ?? [];
  const parts = [
    modules.includes("people") ? terms.customers : "",
    modules.includes("resources") ? terms.resources : "",
    modules.includes("services") ? terms.services : "",
    modules.includes("bookings") ? terms.bookings : "",
  ].filter(Boolean);
  const team = modules.includes("team") ? ` The team page is ${terms.team}.` : "";
  return `The desk will show ${parts.join(", ")}.${team}`;
}

function moduleName(id: ModuleId, setup: TenantSetup) {
  if (id === "people") return setup.customers.trim() || "People";
  if (id === "resources") return setup.resourceKinds.map((kind) => kind.plural.trim()).filter(Boolean).join(" & ") || "Bookable roles";
  if (id === "services") return setup.services.trim() || "Services";
  if (id === "bookings") return setup.bookings.trim() || "Bookings";
  if (id === "team") return setup.team.trim() || "Team";
  if (id === "knowledge") return "Knowledge base";
  if (id === "agent") return "AI agent";
  return "AI inbox";
}
