import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe, MessageCircle, Phone, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBlock, LoadingBlock, PageHeader, StatusPill } from "@/components/states";
import { api } from "@/lib/api";
import { initials, when } from "@/lib/format";
import type { Conversation, InboxMessage } from "@/lib/types";
import { useWorkspace } from "@/workspace";

const FILTERS = [
  ["all", "All"],
  ["ai_handling", "AI handling"],
  ["waiting_staff", "Waiting for staff"],
  ["staff_handling", "Staff handling"],
  ["resolved", "Resolved"],
] as const;

type Detail = Conversation & {
  email: string;
  notes: string;
  task: Record<string, unknown>;
  messages: InboxMessage[];
  bookings: { id: string; reference: string; status: string; startsAt: string }[];
};

export function InboxPage() {
  const { tenant } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const selected = params.get("conversation") ?? "";
  const list = useQuery({
    queryKey: ["tenant", tenant?.id, "conversations", filter, q],
    enabled: Boolean(tenant),
    queryFn: () => api<Conversation[]>(`/api/tenants/${tenant!.id}/conversations?filter=${filter}&q=${encodeURIComponent(q)}`),
  });
  if (!tenant) return null;
  return (
    <div className="flex h-[calc(100vh-7.5rem)] min-h-[32rem] flex-col">
      <PageHeader title="AI Inbox" description="Customer conversations across channels. Taking over pauses the agent for that thread." />
      <div className="grid min-h-0 min-w-0 flex-1 grid-cols-1 overflow-hidden rounded-lg border bg-card lg:grid-cols-[280px_minmax(0,1fr)_300px]">
        <section className={`min-h-0 min-w-0 border-r ${selected ? "hidden lg:flex lg:flex-col" : "flex flex-col"}`}>
          <div className="space-y-2 border-b p-3">
            <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search conversations" />
            <div className="flex flex-wrap gap-1">
              {FILTERS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`rounded-full px-2 py-0.5 text-xs ${filter === value ? "bg-foreground text-background" : "bg-muted text-muted-foreground"}`}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {list.isLoading ? <LoadingBlock /> : null}
            {list.error ? <ErrorBlock error={list.error} onRetry={() => void list.refetch()} /> : null}
            {list.data?.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No conversations in this filter.</p> : null}
            {list.data?.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setParams({ conversation: item.id })}
                className={`flex w-full gap-2 border-b px-3 py-2.5 text-left hover:bg-muted/60 ${selected === item.id ? "bg-muted" : ""}`}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-xs font-medium">{initials(item.customerName)}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1">
                    <span className="truncate text-sm font-medium">{item.customerName}</span>
                    <ChannelIcon channel={item.channel} />
                    {item.unread > 0 ? <span className="ml-auto size-2 rounded-full bg-primary" /> : null}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">{item.lastMessage || item.summary || item.subject}</span>
                  <span className="mt-1 flex items-center justify-between gap-2">
                    <StatusPill status={item.status} />
                    <span className="text-[11px] text-muted-foreground">{when(item.lastMessageAt, tenant.timezone)}</span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
        <Thread
          conversationId={selected}
          onBack={() => setParams({})}
          className={selected ? "flex" : "hidden lg:flex"}
        />
        <Details conversationId={selected} className="hidden border-l lg:flex" />
      </div>
    </div>
  );
}

function Thread({ conversationId, onBack, className }: { conversationId: string; onBack: () => void; className?: string }) {
  const { tenant, me } = useWorkspace();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const detail = useQuery({
    queryKey: ["tenant", tenant?.id, "conversation", conversationId],
    enabled: Boolean(tenant && conversationId),
    queryFn: () => api<Detail>(`/api/tenants/${tenant!.id}/conversations/${conversationId}`),
  });
  const reply = useMutation({
    mutationFn: (body: string) =>
      api<Detail>(`/api/tenants/${tenant!.id}/conversations/${conversationId}/messages`, { method: "POST", body: JSON.stringify({ body }) }),
    onSuccess: (data) => {
      setText("");
      queryClient.setQueryData(["tenant", tenant!.id, "conversation", conversationId], data);
      void queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id, "conversations"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const status = useMutation({
    mutationFn: (action: "takeover" | "release" | "resolve") =>
      api(`/api/tenants/${tenant!.id}/conversations/${conversationId}/${action}`, { method: "POST" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (!conversationId) {
    return <div className={`min-h-0 flex-1 items-center justify-center text-sm text-muted-foreground ${className ?? ""}`}>Select a conversation.</div>;
  }
  const data = detail.data;
  const canReply = data && data.status !== "ai_handling" && data.status !== "resolved";
  return (
    <section className={`min-h-0 min-w-0 flex-1 flex-col ${className ?? ""}`}>
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <Button variant="ghost" size="sm" className="lg:hidden" onClick={onBack}>
          Back
        </Button>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{data?.customerName ?? "Conversation"}</p>
          <p className="text-xs text-muted-foreground">
            {data?.channel} · {data?.subject}
            {data?.status === "waiting_staff" ? " · Waiting for a staff member" : ""}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap justify-end gap-1">
          {data?.status === "ai_handling" || data?.status === "waiting_staff" ? (
            <Button size="sm" variant="outline" onClick={() => status.mutate("takeover")}>
              Take over
            </Button>
          ) : null}
          {data?.status === "staff_handling" ? (
            <Button size="sm" variant="outline" onClick={() => status.mutate("release")}>
              Return to AI
            </Button>
          ) : null}
          {data && data.status !== "resolved" ? (
            <Button size="sm" variant="outline" onClick={() => status.mutate("resolve")}>
              Resolve
            </Button>
          ) : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {detail.isLoading ? <LoadingBlock /> : null}
        {detail.error ? <ErrorBlock error={detail.error} /> : null}
        {data?.messages.map((message) => (
          <MessageBubble key={message.id} message={message} timezone={tenant?.timezone ?? "Asia/Kolkata"} />
        ))}
        {reply.isPending ? <p className="text-xs text-muted-foreground">Sending…</p> : null}
      </div>
      <form
        className="flex gap-2 border-t p-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) reply.mutate(text.trim());
        }}
      >
        <Textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={canReply ? `Reply as ${me?.name ?? "staff"}` : "Take over before sending a staff reply"}
          disabled={!canReply}
          className="min-h-16"
        />
        <Button type="submit" disabled={!canReply || reply.isPending}>
          Send
        </Button>
      </form>
    </section>
  );
}

function MessageBubble({ message, timezone }: { message: InboxMessage; timezone: string }) {
  if (message.role === "tool") {
    const payload = message.toolPayload;
    return (
      <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs">
        <p className="font-medium">Tool · {message.toolName}</p>
        <p className="text-muted-foreground">{payload?.ok === false ? payload.error || "Failed" : "Completed"} · {message.origin || "demo"}</p>
        {payload?.result ? <pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap">{JSON.stringify(payload.result, null, 2)}</pre> : null}
      </div>
    );
  }
  const mine = message.role === "assistant" || message.role === "staff";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
        <p className="mb-1 text-[11px] opacity-70">
          {message.role === "assistant" ? `Agent · ${message.origin || "demo"}` : message.role === "staff" ? "Staff" : "Customer"} · {when(message.createdAt, timezone)}
        </p>
        <p className="whitespace-pre-wrap">{message.body}</p>
      </div>
    </div>
  );
}

function Details({ conversationId, className }: { conversationId: string; className?: string }) {
  const { tenant } = useWorkspace();
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: ["tenant", tenant?.id, "conversation", conversationId],
    enabled: Boolean(tenant && conversationId),
    queryFn: () => api<Detail>(`/api/tenants/${tenant!.id}/conversations/${conversationId}`),
  });
  const staff = useQuery({
    queryKey: ["tenant", tenant?.id, "staff"],
    enabled: Boolean(tenant && conversationId),
    queryFn: () => api<{ id: string; name: string }[]>(`/api/tenants/${tenant!.id}/staff`),
  });
  const [notes, setNotes] = useState("");
  useEffect(() => setNotes(detail.data?.notes ?? ""), [detail.data?.notes]);
  if (!conversationId) return <aside className={className} />;
  const data = detail.data;
  return (
    <aside className={`min-h-0 flex-col overflow-y-auto p-3 text-sm ${className ?? ""}`}>
      {!data ? <p className="text-muted-foreground">Customer details appear here.</p> : null}
      {data ? (
        <div className="space-y-4">
          <div>
            <p className="font-medium">{data.customerName}</p>
            <p className="text-muted-foreground">{data.customerPhone || "No phone"}</p>
            <p className="text-muted-foreground">{data.email || "No email"}</p>
            <div className="mt-2">
              <StatusPill status={data.status} />
            </div>
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Summary</p>
            <p>{data.summary || "No summary yet."}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Intent</p>
            <p>{data.intent || "Not classified"}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Previous bookings</p>
            {data.bookings.length === 0 ? <p className="text-muted-foreground">None linked.</p> : null}
            {data.bookings.map((booking) => (
              <p key={booking.id}>
                {booking.reference} · {booking.status}
              </p>
            ))}
          </div>
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Assign staff</p>
            <Select
              value={staff.data?.find((person) => person.name === data.assigneeName)?.id ?? ""}
              onValueChange={(value) => {
                void api(`/api/tenants/${tenant!.id}/conversations/${conversationId}/assign`, {
                  method: "POST",
                  body: JSON.stringify({ staffId: value || null }),
                }).then(() => queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id] }));
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder={data.assigneeName ?? "Unassigned"} />
              </SelectTrigger>
              <SelectContent>
                {staff.data?.map((person) => (
                  <SelectItem key={person.id} value={person.id}>
                    {person.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              void api(`/api/tenants/${tenant!.id}/conversations/${conversationId}/notes`, {
                method: "POST",
                body: JSON.stringify({ notes }),
              }).then(() => toast.success("Notes saved"));
            }}
          >
            <p className="text-xs font-medium text-muted-foreground">Internal notes</p>
            <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
            <Button type="submit" size="sm" variant="outline">
              Save notes
            </Button>
          </form>
        </div>
      ) : null}
    </aside>
  );
}

function ChannelIcon({ channel }: { channel: string }) {
  const Icon = channel === "whatsapp" ? MessageCircle : channel === "phone" ? Phone : channel === "manual" ? UserRound : Globe;
  return <Icon className="size-3.5 text-muted-foreground" />;
}
