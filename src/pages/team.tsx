import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorBlock, LoadingBlock, PageHeader, StatusPill } from "@/components/states";
import { api } from "@/lib/api";
import { staffSchema } from "@shared/schemas.ts";
import { useWorkspace } from "@/workspace";

type Staff = {
  id: string;
  name: string;
  role: string;
  title: string;
  email: string;
  phone: string;
  status: string;
  openConversations: number;
  upcomingBookings: number;
};

const ROLES = ["owner", "admin", "manager", "receptionist", "staff"] as const;

export function TeamPage() {
  const { tenant } = useWorkspace();
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ["tenant", tenant?.id, "staff"],
    enabled: Boolean(tenant),
    queryFn: () => api<Staff[]>(`/api/tenants/${tenant!.id}/staff`),
  });
  if (!tenant) return null;
  return (
    <div>
      <PageHeader
        title="Team & staff"
        description={`${tenant.terminology.team}. Roles are owner, admin, manager, receptionist, and staff. Assignment happens in the inbox and on bookings.`}
        action={<Button onClick={() => setOpen(true)}>Add staff</Button>}
      />
      {query.isLoading ? <LoadingBlock /> : null}
      {query.error ? <ErrorBlock error={query.error} /> : null}
      {query.data ? (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Role</th>
                <th className="px-3 py-2 font-medium">Title</th>
                <th className="px-3 py-2 font-medium">Open conversations</th>
                <th className="px-3 py-2 font-medium">Upcoming bookings</th>
                <th className="px-3 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {query.data.map((person) => (
                <tr key={person.id} className="border-b last:border-0">
                  <td className="px-3 py-2">
                    <p className="font-medium">{person.name}</p>
                    <p className="text-xs text-muted-foreground">{person.email || person.phone}</p>
                  </td>
                  <td className="px-3 py-2 capitalize">{person.role}</td>
                  <td className="px-3 py-2">{person.title}</td>
                  <td className="px-3 py-2">{person.openConversations}</td>
                  <td className="px-3 py-2">{person.upcomingBookings}</td>
                  <td className="px-3 py-2">
                    <StatusPill status={person.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <StaffDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

function StaffDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { tenant } = useWorkspace();
  const queryClient = useQueryClient();
  const form = useForm<z.input<typeof staffSchema>>({
    resolver: zodResolver(staffSchema),
    defaultValues: { name: "", role: "staff", title: "", email: "", phone: "", status: "active" },
  });
  const save = useMutation({
    mutationFn: (body: z.infer<typeof staffSchema>) => api(`/api/tenants/${tenant!.id}/staff`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: () => {
      toast.success("Staff member added");
      onOpenChange(false);
      form.reset();
      void queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id, "staff"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add staff</DialogTitle>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={form.handleSubmit((values) => save.mutate(staffSchema.parse(values)))}>
          <Input {...form.register("name")} placeholder="Name" />
          <Select value={form.watch("role")} onValueChange={(value) => form.setValue("role", (value ?? "staff") as z.input<typeof staffSchema>["role"])}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROLES.map((role) => (
                <SelectItem key={role} value={role}>
                  {role}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input {...form.register("title")} placeholder="Title" />
          <Input {...form.register("email")} placeholder="Email" />
          <Input {...form.register("phone")} placeholder="Phone" />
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
