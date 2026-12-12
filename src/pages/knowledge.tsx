import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/states";
import { api } from "@/lib/api";
import { documentSchema, faqSchema, profileSchema } from "@shared/schemas.ts";
import { useWorkspace } from "@/workspace";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

type Knowledge = {
  profile: z.infer<typeof profileSchema> | null;
  faqs: { id: string; question: string; answer: string }[];
  documents: { id: string; title: string; status: string; note: string; content: string | null }[];
};

export function KnowledgePage() {
  const { tenant } = useWorkspace();
  const query = useQuery({
    queryKey: ["tenant", tenant?.id, "knowledge"],
    enabled: Boolean(tenant),
    queryFn: () => api<Knowledge>(`/api/tenants/${tenant!.id}/knowledge`),
  });
  if (!tenant) return null;
  if (query.isLoading) return <LoadingBlock />;
  if (query.error || !query.data?.profile) return <ErrorBlock error={query.error ?? new Error("Business profile is missing")} />;
  return (
    <div className="space-y-4">
      <PageHeader title="Knowledge Base" description="The agent answers from this approved information. If it cannot, it asks a clarifying question or hands the conversation to staff." />
      <ProfileForm profile={query.data.profile} />
      <FaqList faqs={query.data.faqs} />
      <Documents documents={query.data.documents} />
    </div>
  );
}

function ProfileForm({ profile }: { profile: z.infer<typeof profileSchema> }) {
  const { tenant } = useWorkspace();
  const queryClient = useQueryClient();
  const form = useForm<z.input<typeof profileSchema>>({ resolver: zodResolver(profileSchema), values: profile });
  const save = useMutation({
    mutationFn: (body: z.infer<typeof profileSchema>) =>
      api(`/api/tenants/${tenant!.id}/profile`, { method: "PUT", body: JSON.stringify(body) }),
    onSuccess: () => {
      toast.success("Business profile saved");
      void queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id, "knowledge"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const hours = form.watch("hours") ?? {};
  return (
    <form className="grid gap-3 rounded-lg border bg-card p-4" onSubmit={form.handleSubmit((values) => save.mutate(profileSchema.parse(values)))}>
      <h2 className="text-sm font-medium">Business profile</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input {...form.register("legalName")} placeholder="Legal name" />
        <Input {...form.register("phone")} placeholder="Phone" />
        <Input {...form.register("email")} placeholder="Email" />
        <Input {...form.register("city")} placeholder="City" />
      </div>
      <Input {...form.register("address")} placeholder="Address" />
      <Textarea {...form.register("description")} placeholder="Description" />
      <Textarea {...form.register("locationNotes")} placeholder="Location notes" />
      <Textarea {...form.register("policies")} placeholder="Policies" />
      <div className="grid gap-2 sm:grid-cols-2">
        {DAYS.map((day) => {
          const value = hours[day];
          return (
            <label key={day} className="grid grid-cols-[3rem_1fr_1fr] items-center gap-2 text-sm">
              <span className="uppercase text-muted-foreground">{day}</span>
              <Input
                type="time"
                value={value?.[0] ?? ""}
                onChange={(event) => {
                  const close = value?.[1] ?? "18:00";
                  form.setValue(`hours.${day}`, event.target.value ? [event.target.value, close] : null);
                }}
              />
              <Input
                type="time"
                value={value?.[1] ?? ""}
                onChange={(event) => {
                  const open = value?.[0] ?? "09:00";
                  form.setValue(`hours.${day}`, event.target.value ? [open, event.target.value] : null);
                }}
              />
            </label>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">Clear a day's opening time to mark it closed.</p>
      <Button type="submit" disabled={save.isPending} className="w-fit">
        Save profile
      </Button>
    </form>
  );
}

function FaqList({ faqs }: { faqs: Knowledge["faqs"] }) {
  const { tenant } = useWorkspace();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const form = useForm<z.input<typeof faqSchema>>({ resolver: zodResolver(faqSchema), defaultValues: { question: "", answer: "" } });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["tenant", tenant?.id, "knowledge"] });
  return (
    <section className="rounded-lg border bg-card p-4">
      <h2 className="text-sm font-medium">FAQs</h2>
      <ul className="mt-2 divide-y">
        {faqs.length === 0 ? <li className="py-3 text-sm text-muted-foreground">No FAQs yet.</li> : null}
        {faqs.map((faq) => (
          <li key={faq.id} className="py-3 text-sm">
            {editing === faq.id ? (
              <FaqEditor
                initial={faq}
                onCancel={() => setEditing(null)}
                onSave={async (body) => {
                  await api(`/api/tenants/${tenant!.id}/faqs/${faq.id}`, { method: "PATCH", body: JSON.stringify(body) });
                  setEditing(null);
                  await refresh();
                }}
              />
            ) : (
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{faq.question}</p>
                  <p className="text-muted-foreground">{faq.answer}</p>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(faq.id)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      void api(`/api/tenants/${tenant!.id}/faqs/${faq.id}`, { method: "DELETE" }).then(refresh);
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <form
        className="mt-3 grid gap-2"
        onSubmit={form.handleSubmit(async (values) => {
          await api(`/api/tenants/${tenant!.id}/faqs`, { method: "POST", body: JSON.stringify(values) });
          form.reset();
          toast.success("FAQ added");
          await refresh();
        })}
      >
        <Input {...form.register("question")} placeholder="Question" />
        <Textarea {...form.register("answer")} placeholder="Approved answer" />
        <Button type="submit" variant="outline" className="w-fit">
          Add FAQ
        </Button>
      </form>
    </section>
  );
}

function FaqEditor({
  initial,
  onSave,
  onCancel,
}: {
  initial: { question: string; answer: string };
  onSave: (body: z.infer<typeof faqSchema>) => Promise<void>;
  onCancel: () => void;
}) {
  const form = useForm<z.input<typeof faqSchema>>({ resolver: zodResolver(faqSchema), defaultValues: initial });
  return (
    <form className="grid gap-2" onSubmit={form.handleSubmit((values) => void onSave(faqSchema.parse(values)))}>
      <Input {...form.register("question")} />
      <Textarea {...form.register("answer")} />
      <div className="flex gap-2">
        <Button type="submit" size="sm">
          Save
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function Documents({ documents }: { documents: Knowledge["documents"] }) {
  const { tenant } = useWorkspace();
  const queryClient = useQueryClient();
  const form = useForm<z.input<typeof documentSchema>>({
    resolver: zodResolver(documentSchema),
    defaultValues: { title: "", content: "", status: "draft" },
  });
  return (
    <section className="rounded-lg border bg-card p-4">
      <h2 className="text-sm font-medium">Knowledge documents</h2>
      <p className="mt-1 text-xs text-muted-foreground">Only approved documents are included when the agent reads business information.</p>
      <ul className="mt-2 divide-y">
        {documents.length === 0 ? <li className="py-3 text-sm text-muted-foreground">No documents.</li> : null}
        {documents.map((document) => (
          <li key={document.id} className="flex items-start justify-between gap-3 py-3 text-sm">
            <div>
              <p className="font-medium">
                {document.title} · {document.status}
              </p>
              <p className="text-muted-foreground">{document.note}</p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                void api(`/api/tenants/${tenant!.id}/documents/${document.id}`, { method: "DELETE" }).then(() =>
                  queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id, "knowledge"] }),
                );
              }}
            >
              Delete
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 grid gap-2"
        onSubmit={form.handleSubmit(async (values) => {
          await api(`/api/tenants/${tenant!.id}/documents`, { method: "POST", body: JSON.stringify(values) });
          form.reset();
          toast.success("Document added");
          await queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id, "knowledge"] });
        })}
      >
        <Input {...form.register("title")} placeholder="Title" />
        <Textarea {...form.register("content")} placeholder="Document text" />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            onChange={(event) => form.setValue("status", event.target.checked ? "approved" : "draft")}
          />
          Approved for the agent
        </label>
        <Button type="submit" variant="outline" className="w-fit">
          Add document
        </Button>
      </form>
    </section>
  );
}
