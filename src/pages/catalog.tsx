import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useFieldArray, useForm, type FieldErrors, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/states";
import { api } from "@/lib/api";
import { modulesOf, resourceKindsOf, type Terminology } from "@shared/industry.ts";
import { resourceSchema } from "@shared/schemas.ts";
import { money, when } from "@/lib/format";
import { useWorkspace } from "@/workspace";

type Catalog = {
  industry: string;
  services: { id: string; name: string; description: string; durationMin: number; priceCents: number; category: string }[];
  resources: {
    id: string;
    name: string;
    kind: string;
    capacity: number;
    staffName?: string | null;
    specialty?: string;
    registrationNo?: string;
    roomNumber?: string;
    category?: string;
    floor?: number;
    beds?: number;
    meta?: { key: string; value: string }[];
    serviceNames?: string[];
    serviceIds?: string[];
    about?: string;
    hours?: Record<string, [string, string] | null>;
    breaks?: { day: string; from: string; to: string; note: string }[];
    leave?: { from: string; to: string; note: string }[];
    notes?: string;
    active: boolean;
  }[];
  classes: { id: string; name: string; startsAt: string; durationMin: number; capacity: number; trainerName: string | null }[];
  memberships: { plan_name: string; status: string; members: number }[];
};

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

function roleName(kind: string, terms: Terminology) {
  return resourceKindsOf(terms).find((item) => item.singular.toLowerCase() === kind.toLowerCase())?.singular ?? (kind || terms.resource);
}

function addResourceLabel(terms: Terminology) {
  const kinds = resourceKindsOf(terms);
  if (kinds.length <= 1) return `Add ${kinds[0].singular.toLowerCase()}`;
  return `Add ${kinds.map((kind) => kind.singular.toLowerCase()).join(" or ")}`;
}

function catalogDescription(terms: Terminology, showServices: boolean, showResources: boolean) {
  if (showServices && showResources) return `${terms.services} and ${terms.resources.toLowerCase()} the agent is allowed to book.`;
  if (showResources) return `${terms.resources} the agent is allowed to book.`;
  return `${terms.services} the agent is allowed to book.`;
}

function kindOptions(kinds: { singular: string; plural: string }[], current: string | undefined) {
  if (current && !kinds.some((kind) => kind.singular.toLowerCase() === current.toLowerCase())) {
    return [...kinds, { singular: current, plural: current }];
  }
  return kinds;
}

function WeekGrid({
  form,
  name,
  startLabel,
  endLabel,
  emptyEnd,
  emptyStart,
}: {
  form: UseFormReturn<z.input<typeof resourceSchema>>;
  name: "hours";
  startLabel: string;
  endLabel: string;
  emptyStart: string;
  emptyEnd: string;
}) {
  const windows = form.watch(name);
  return (
    <div className="grid gap-2">
      {WEEKDAYS.map((day) => {
        const value = windows?.[day];
        return (
          <label key={day} className="grid items-center gap-2 text-sm sm:grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)]">
            <span className="uppercase text-muted-foreground">{day}</span>
            <Input
              type="time"
              className="min-w-0"
              aria-label={`${day} ${startLabel}`}
              value={value?.[0] ?? ""}
              onChange={(event) => {
                const end = value?.[1] ?? emptyEnd;
                const current = form.getValues(name) ?? {};
                form.setValue(name, { ...current, [day]: event.target.value ? [event.target.value, end] : null });
              }}
            />
            <Input
              type="time"
              className="min-w-0"
              aria-label={`${day} ${endLabel}`}
              value={value?.[1] ?? ""}
              onChange={(event) => {
                const start = value?.[0] ?? emptyStart;
                const current = form.getValues(name) ?? {};
                form.setValue(name, { ...current, [day]: event.target.value ? [start, event.target.value] : null });
              }}
            />
          </label>
        );
      })}
    </div>
  );
}

function breakSummary(breaks?: { day: string; from: string; to: string; note?: string }[]) {
  if (!breaks?.length) return "";
  const order = WEEKDAYS as readonly string[];
  return [...breaks]
    .sort((left, right) => order.indexOf(left.day) - order.indexOf(right.day) || left.from.localeCompare(right.from))
    .map((span) => `${span.day} ${span.from.slice(0, 5)}–${span.to.slice(0, 5)}${span.note ? ` (${span.note})` : ""}`)
    .join(" · ");
}

function hoursSummary(hours?: Record<string, [string, string] | null>) {
  if (!hours) return "";
  return WEEKDAYS.flatMap((day) => {
    const window = hours[day];
    return window ? [`${day} ${window[0]}–${window[1]}`] : [];
  }).join(" · ");
}

export function CatalogPage() {
  const { tenant } = useWorkspace();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Catalog["resources"][number] | null>(null);
  const [removing, setRemoving] = useState<Catalog["resources"][number] | null>(null);
  const query = useQuery({
    queryKey: ["tenant", tenant?.id, "catalog"],
    enabled: Boolean(tenant),
    queryFn: () => api<Catalog>(`/api/tenants/${tenant!.id}/catalog`),
  });
  const remove = useMutation({
    mutationFn: (resource: Catalog["resources"][number]) =>
      api(`/api/tenants/${tenant!.id}/resources/${resource.id}`, { method: "DELETE" }),
    onSuccess: (_result, resource) => {
      toast.success(`${roleName(resource.kind, tenant!.terminology)} deleted`);
      setRemoving(null);
      void queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id, "catalog"] });
    },
    onError: (error: Error) => {
      toast.error(error.message);
      setRemoving(null);
    },
  });
  const toggle = useMutation({
    mutationFn: (resource: Catalog["resources"][number]) =>
      api(`/api/tenants/${tenant!.id}/resources/${resource.id}/active`, {
        method: "PATCH",
        body: JSON.stringify({ active: !resource.active }),
      }),
    onSuccess: (_result, resource) => {
      const label = roleName(resource.kind, tenant!.terminology);
      toast.success(resource.active ? `${label} disabled` : `${label} enabled`);
      void queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id, "catalog"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (!tenant) return null;
  if (query.isLoading) return <LoadingBlock />;
  if (query.error) return <ErrorBlock error={query.error} onRetry={() => void query.refetch()} />;
  const data = query.data!;
  const terms = tenant.terminology;
  const modules = modulesOf(terms);
  const showServices = modules.includes("services");
  const showResources = modules.includes("resources");
  return (
    <div>
      <PageHeader
        title={terms.catalog}
        description={catalogDescription(terms, showServices, showResources)}
        action={
          showResources ? (
            <Button
              onClick={() => {
                setEditing(null);
                setCreating(true);
              }}
            >
              {addResourceLabel(terms)}
            </Button>
          ) : null
        }
      />
      <div className={`grid gap-3 ${showServices && showResources ? "lg:grid-cols-2" : ""}`}>
        {showServices ? (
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
        ) : null}
        {showResources ? (
        <section className="rounded-lg border bg-card">
          <h2 className="border-b px-4 py-3 text-sm font-medium">{terms.resources}</h2>
          {data.resources.length === 0 ? <p className="p-4 text-sm text-muted-foreground">None yet.</p> : null}
          <ul className="divide-y">
            {data.resources.map((resource) => (
              <li key={resource.id} className={`px-4 py-3 text-sm ${resource.active ? "" : "opacity-60"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {resource.name}
                      {resource.active ? null : <span className="ml-2 text-xs font-normal text-muted-foreground">Disabled</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {resource.specialty || roleName(resource.kind, terms)}
                      {resource.roomNumber ? ` · Room ${resource.roomNumber}` : ""}
                      {resource.floor ? ` · Floor ${resource.floor}` : ""}
                      {resource.beds ? ` · ${resource.beds} beds` : ""}
                      {resource.registrationNo ? ` · ${resource.registrationNo}` : ""}
                      {` · capacity ${resource.capacity}`}
                      {resource.staffName ? ` · ${resource.staffName}` : ""}
                    </p>
                    {resource.about ? <p className="mt-1 text-xs text-muted-foreground">{resource.about}</p> : null}
                    {hoursSummary(resource.hours) ? <p className="mt-1 text-xs text-muted-foreground">Timing: {hoursSummary(resource.hours)}</p> : null}
                    {breakSummary(resource.breaks) ? <p className="mt-1 text-xs text-muted-foreground">Breaks: {breakSummary(resource.breaks)}</p> : null}
                    {resource.leave && resource.leave.length > 0 ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Leave: {resource.leave.map((span) => `${span.from} to ${span.to}${span.note ? ` (${span.note})` : ""}`).join("; ")}
                      </p>
                    ) : null}
                    {resource.notes ? <p className="mt-1 text-xs text-muted-foreground">{resource.notes}</p> : null}
                    {resource.serviceNames && resource.serviceNames.length > 0 ? (
                      <p className="mt-1 text-xs text-muted-foreground">{resource.serviceNames.join(", ")}</p>
                    ) : null}
                    {resource.meta && resource.meta.length > 0 ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {resource.meta.map((field) => `${field.key}: ${field.value}`).join(" · ")}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1">
                    <Button size="sm" variant="outline" onClick={() => setEditing(resource)}>
                      Edit
                    </Button>
                    <Button size="sm" variant="outline" disabled={toggle.isPending} onClick={() => toggle.mutate(resource)}>
                      {resource.active ? "Disable" : "Enable"}
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => setRemoving(resource)}>
                      Delete
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
        ) : null}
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
      <ResourceDialog
        open={creating || editing !== null}
        resource={editing}
        onOpenChange={(next) => {
          if (!next) {
            setCreating(false);
            setEditing(null);
          }
        }}
        services={data.services}
      />
      <Dialog open={removing !== null} onOpenChange={(next) => !next && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {removing?.name}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This removes the {removing ? roleName(removing.kind, terms).toLowerCase() : terms.resource.toLowerCase()} from the bookable list. If they already have appointments, disable them instead.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => removing && remove.mutate(removing)}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function serviceErrorMessage(errors: FieldErrors<z.input<typeof resourceSchema>>["newServices"]) {
  if (!errors || !Array.isArray(errors)) return "";
  for (const item of errors) {
    if (item?.name?.message) return item.name.message;
    if (item?.durationMin?.message) return item.durationMin.message;
    if (item?.priceRupees?.message) return item.priceRupees.message;
  }
  return "";
}

function fieldErrorMessage(errors: FieldErrors<z.input<typeof resourceSchema>>["fields"]) {
  if (!errors) return "";
  if (!Array.isArray(errors)) return errors.message || errors.root?.message || "";
  for (const item of errors) {
    if (item?.key?.message) return item.key.message;
    if (item?.value?.message) return item.value.message;
  }
  return "";
}

function ResourceDialog({
  open,
  onOpenChange,
  services,
  resource,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  services: Catalog["services"];
  resource: Catalog["resources"][number] | null;
}) {
  const { tenant } = useWorkspace();
  const queryClient = useQueryClient();
  const form = useForm<z.input<typeof resourceSchema>>({
    resolver: zodResolver(resourceSchema),
    defaultValues: {
      name: "",
      kind: "",
      capacity: 1,
      specialty: "",
      registrationNo: "",
      about: "",
      hours: {},
      breaks: [],
      leave: [],
      notes: "",
      staffId: "",
      serviceIds: [],
      newServices: [],
      fields: [{ key: "", value: "" }],
    },
  });
  useEffect(() => {
    if (!open || !tenant) return;
    form.reset({
      name: resource?.name ?? "",
      kind: resource?.kind || resourceKindsOf(tenant.terminology)[0]?.singular.toLowerCase() || "",
      capacity: resource?.capacity ?? 1,
      specialty: resource?.specialty ?? "",
      registrationNo: resource?.registrationNo ?? "",
      about: resource?.about ?? "",
      hours: resource?.hours ?? {},
      breaks: resource?.breaks ?? [],
      leave: resource?.leave ?? [],
      notes: resource?.notes ?? "",
      staffId: "",
      serviceIds: resource?.serviceIds ?? [],
      newServices: [],
      fields: resource?.meta?.length ? resource.meta : [{ key: "", value: "" }],
    });
  }, [open, resource, form, tenant]);
  const extra = useFieldArray({ control: form.control, name: "fields" });
  const addedServices = useFieldArray({ control: form.control, name: "newServices" });
  const breakRows = useFieldArray({ control: form.control, name: "breaks" });
  const leaveRows = useFieldArray({ control: form.control, name: "leave" });
  const save = useMutation({
    mutationFn: (body: z.input<typeof resourceSchema>) =>
      api(resource ? `/api/tenants/${tenant!.id}/resources/${resource.id}` : `/api/tenants/${tenant!.id}/resources`, {
        method: resource ? "PATCH" : "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: (_result, body) => {
      const label = roleName(String(body.kind), tenant!.terminology);
      toast.success(resource ? `${label} updated` : `${label} added`);
      onOpenChange(false);
      form.reset();
      void queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id, "catalog"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (!tenant) return null;
  const terms = tenant.terminology;
  const kinds = resourceKindsOf(terms);
  const currentKind = form.watch("kind");
  const selected = form.watch("serviceIds") ?? [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{resource ? `Edit ${roleName(resource.kind, terms).toLowerCase()}` : addResourceLabel(terms)}</DialogTitle>
        </DialogHeader>
        <form
          className="grid min-w-0 gap-3"
          onSubmit={form.handleSubmit(() => save.mutate(form.getValues()))}
        >
          <div className="grid max-h-[60vh] min-w-0 gap-3 overflow-y-auto overflow-x-hidden pr-1">
          <label className="grid gap-1 text-sm font-medium">
            Name
            <Input {...form.register("name")} />
          </label>
          {kinds.length > 1 ? (
            <label className="grid gap-1 text-sm font-medium">
              Role
              <select
                className="h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 text-sm"
                aria-label="Role"
                {...form.register("kind")}
              >
                {kindOptions(kinds, currentKind).map((kind) => (
                  <option key={kind.singular} value={kind.singular.toLowerCase()}>
                    {kind.singular}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <input type="hidden" {...form.register("kind")} />
          )}
          <label className="grid gap-1 text-sm font-medium">
            Capacity
            <Input type="number" min={1} {...form.register("capacity", { valueAsNumber: true })} />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            About
            <Textarea {...form.register("about")} placeholder="What a caller should know about this person or room" />
          </label>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Timing</legend>
            <p className="text-xs text-muted-foreground">When this person is available. A blank day follows the business hours. The receptionist answers customers from this.</p>
            <WeekGrid form={form} name="hours" startLabel="opening time" endLabel="closing time" emptyStart="09:00" emptyEnd="18:00" />
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Breaks</legend>
            <p className="text-xs text-muted-foreground">Add every gap in a day, such as tea and lunch. The receptionist will not offer any of those times.</p>
            {breakRows.fields.map((field, index) => (
              <div key={field.id} className="grid gap-2 rounded-lg border p-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[5.5rem_minmax(9.5rem,1fr)_minmax(9.5rem,1fr)_auto]">
                  <select
                    className="h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 text-sm"
                    aria-label="Break day"
                    {...form.register(`breaks.${index}.day`)}
                  >
                    <option value="">Day</option>
                    {WEEKDAYS.map((day) => (
                      <option key={day} value={day}>
                        {day.toUpperCase()}
                      </option>
                    ))}
                  </select>
                  <Input type="time" className="min-w-0" aria-label="Break start" {...form.register(`breaks.${index}.from`)} />
                  <Input type="time" className="min-w-0" aria-label="Break end" {...form.register(`breaks.${index}.to`)} />
                  <Button type="button" variant="outline" onClick={() => breakRows.remove(index)}>
                    Remove
                  </Button>
                </div>
                <Input aria-label="Break note" placeholder="Tea, lunch" {...form.register(`breaks.${index}.note`)} />
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => breakRows.append({ day: "", from: "", to: "", note: "" })}>
              Add break
            </Button>
            {Array.isArray(form.formState.errors.breaks)
              ? form.formState.errors.breaks.map((item, index) =>
                  item?.day?.message || item?.from?.message || item?.to?.message ? (
                    <p key={index} className="text-xs text-destructive">{item.day?.message || item.from?.message || item.to?.message}</p>
                  ) : null,
                )
              : null}
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Leave</legend>
            <p className="text-xs text-muted-foreground">Days this person is away. The receptionist tells customers and does not offer those dates.</p>
            {leaveRows.fields.map((field, index) => (
              <div key={field.id} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto]">
                <Input type="date" aria-label="Leave start" {...form.register(`leave.${index}.from`)} />
                <Input type="date" aria-label="Leave end" {...form.register(`leave.${index}.to`)} />
                <Input aria-label="Leave note" placeholder="Reason" {...form.register(`leave.${index}.note`)} />
                <Button type="button" variant="outline" onClick={() => leaveRows.remove(index)}>
                  Remove
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => leaveRows.append({ from: "", to: "", note: "" })}>
              Add leave
            </Button>
            {form.formState.errors.leave?.message || form.formState.errors.leave?.root?.message ? (
              <p className="text-xs text-destructive">{form.formState.errors.leave?.message || form.formState.errors.leave?.root?.message}</p>
            ) : null}
            {Array.isArray(form.formState.errors.leave)
              ? form.formState.errors.leave.map((item, index) =>
                  item?.from?.message || item?.to?.message ? (
                    <p key={index} className="text-xs text-destructive">{item.from?.message || item.to?.message}</p>
                  ) : null,
                )
              : null}
          </fieldset>
          <label className="grid gap-1 text-sm font-medium">
            Other details
            <Textarea {...form.register("notes")} placeholder="Languages, cases they do not take, room, or anything else a customer might ask" />
          </label>
          {tenant.industry === "clinic" ? (
            <>
              <label className="grid gap-1 text-sm font-medium">
                Specialty
                <Input {...form.register("specialty")} placeholder="Orthodontics" />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Registration
                <Input {...form.register("registrationNo")} placeholder="KAR-DEN-33811" />
              </label>
            </>
          ) : null}
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Services this {terms.resource.toLowerCase()} can perform</legend>
            {services.length === 0 ? <p className="text-sm text-muted-foreground">Add a service before this can be booked.</p> : null}
            {services.map((service) => (
              <label key={service.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={selected.includes(service.id)}
                  onChange={(event) => {
                    const next = event.target.checked ? [...selected, service.id] : selected.filter((id) => id !== service.id);
                    form.setValue("serviceIds", next, { shouldValidate: true });
                  }}
                />
                {service.name}
              </label>
            ))}
            {addedServices.fields.length > 0 ? (
              <div className="grid grid-cols-1 gap-2 text-xs text-muted-foreground sm:grid-cols-[minmax(0,1fr)_5.5rem_6.5rem_auto]">
                <span>Name</span>
                <span>Minutes</span>
                <span>Price ₹</span>
              </div>
            ) : null}
            {addedServices.fields.map((field, index) => (
              <div key={field.id} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_5.5rem_6.5rem_auto]">
                <Input {...form.register(`newServices.${index}.name`)} placeholder="New service name" aria-label="New service name" />
                <Input
                  type="number"
                  min={0}
                  {...form.register(`newServices.${index}.durationMin`, { valueAsNumber: true })}
                  placeholder="Min"
                  aria-label="Minutes"
                />
                <Input
                  type="number"
                  min={0}
                  {...form.register(`newServices.${index}.priceRupees`, { valueAsNumber: true })}
                  placeholder="₹"
                  aria-label="Price in rupees"
                />
                <Button type="button" variant="outline" onClick={() => addedServices.remove(index)}>
                  Remove
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => addedServices.append({ name: "", durationMin: 30, priceRupees: 0 })}>
              Add service
            </Button>
            {form.formState.errors.serviceIds?.message ? (
              <p className="text-xs text-destructive">{form.formState.errors.serviceIds.message}</p>
            ) : null}
            {serviceErrorMessage(form.formState.errors.newServices) ? (
              <p className="text-xs text-destructive">{serviceErrorMessage(form.formState.errors.newServices)}</p>
            ) : null}
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Extra fields</legend>
            {extra.fields.map((field, index) => (
              <div key={field.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
                <Input {...form.register(`fields.${index}.key`)} placeholder="Name" aria-label="Extra field name" />
                <Input {...form.register(`fields.${index}.value`)} placeholder="Value" aria-label="Extra field value" />
                <Button type="button" variant="outline" onClick={() => extra.remove(index)}>
                  Remove
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={() => extra.append({ key: "", value: "" })}>
              Add field
            </Button>
            {fieldErrorMessage(form.formState.errors.fields) ? (
              <p className="text-xs text-destructive">{fieldErrorMessage(form.formState.errors.fields)}</p>
            ) : null}
          </fieldset>
          {form.formState.errors.name?.message || form.formState.errors.kind?.message || form.formState.errors.capacity?.message ? (
            <p className="text-xs text-destructive">
              {form.formState.errors.name?.message || form.formState.errors.kind?.message || form.formState.errors.capacity?.message}
            </p>
          ) : null}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
