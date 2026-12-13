import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBlock, LoadingBlock, PageHeader } from "@/components/states";
import { api } from "@/lib/api";
import { when } from "@/lib/format";
import type { Conversation, InboxMessage } from "@/lib/types";
import { TOOL_NAMES } from "@shared/industry.ts";
import { agentSchema } from "@shared/schemas.ts";
import { useWorkspace } from "@/workspace";

const TOOL_LABELS: Record<(typeof TOOL_NAMES)[number], string> = {
  getBusinessInformation: "Answer from the knowledge base",
  getCustomerDetails: "Look up a customer",
  checkAvailability: "Check availability",
  createAppointment: "Create a booking",
  rescheduleAppointment: "Reschedule a booking",
  cancelAppointment: "Cancel a booking",
  getAppointmentDetails: "Read a booking",
  requestHumanHandover: "Ask for a staff member",
};

type Agent = z.infer<typeof agentSchema> & {
  id: string;
  mode: "live" | "demo";
  model: string;
  activity: { body: string; origin: string; createdAt: string }[];
};

type Turn = {
  mode: "live" | "demo";
  reply: string | null;
  traces: { name: string; ok: boolean; result?: unknown; error?: string }[];
  conversation: Conversation & { messages: InboxMessage[] };
};

export function AgentsPage() {
  const { tenant, me } = useWorkspace();
  const query = useQuery({
    queryKey: ["tenant", tenant?.id, "agent"],
    enabled: Boolean(tenant),
    queryFn: () => api<Agent>(`/api/tenants/${tenant!.id}/agent`),
  });
  if (!tenant) return null;
  return (
    <div>
      <PageHeader
        title="AI Agents"
        description={`${query.data?.name ?? "The agent"} books, reschedules, and cancels appointments, answers from every service, and hands the conversation to a person when it cannot finish.`}
      />
      <p className="mb-4 text-sm text-muted-foreground">
        {me?.aiMode === "live"
          ? `Gemini is configured (${me.model}). The playground can run live or stay in demo mode.`
          : "Demo mode is on because GEMINI_API_KEY is not set. Replies follow the booking policy and are labelled Demo mode."}
      </p>
      {query.isLoading ? <LoadingBlock /> : null}
      {query.error ? <ErrorBlock error={query.error} /> : null}
      {query.data ? (
        <Tabs defaultValue="playground">
          <TabsList>
            <TabsTrigger value="playground">Playground</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>
          <TabsContent value="playground" className="pt-4">
            <Playground liveAvailable={me?.aiMode === "live"} />
          </TabsContent>
          <TabsContent value="settings" className="pt-4">
            <AgentForm agent={query.data} />
          </TabsContent>
          <TabsContent value="activity" className="pt-4">
            <ul className="divide-y rounded-lg border bg-card">
              {query.data.activity.length === 0 ? <li className="p-4 text-sm text-muted-foreground">No agent replies yet.</li> : null}
              {query.data.activity.map((item, index) => (
                <li key={`${item.createdAt}-${index}`} className="px-4 py-3 text-sm">
                  <p>{item.body}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.origin || "demo"} · {when(item.createdAt, tenant.timezone)}
                  </p>
                </li>
              ))}
            </ul>
          </TabsContent>
        </Tabs>
      ) : null}
    </div>
  );
}

function Playground({ liveAvailable }: { liveAvailable: boolean }) {
  const { tenant } = useWorkspace();
  const queryClient = useQueryClient();
  const [conversationId, setConversationId] = useState<string>();
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"demo" | "live">(liveAvailable ? "live" : "demo");
  const [turn, setTurn] = useState<Turn | null>(null);
  const send = useMutation({
    mutationFn: (body: string) =>
      api<Turn>(`/api/tenants/${tenant!.id}/playground/messages`, {
        method: "POST",
        body: JSON.stringify({ text: body, conversationId, mode }),
      }),
    onSuccess: (result) => {
      setTurn(result);
      setConversationId(result.conversation.id);
      setText("");
      void queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (!tenant) return null;
  const prompts = promptsFor(tenant.industry);
  const messages = turn?.conversation.messages ?? [];
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = scroller.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length, send.isPending]);
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="rounded-lg border bg-card">
        <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2 text-sm">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${mode === "live" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
            {mode === "live" ? "Live Gemini" : "Demo mode"}
          </span>
          <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setMode("demo")}>
            Use demo
          </button>
          <button
            type="button"
            className="text-xs text-muted-foreground underline disabled:opacity-40"
            disabled={!liveAvailable}
            onClick={() => setMode("live")}
          >
            Use Gemini
          </button>
          {!liveAvailable ? <span className="text-xs text-muted-foreground">Add GEMINI_API_KEY to enable live replies.</span> : null}
        </div>
        {turn?.conversation.status === "waiting_staff" ? (
          <p className="border-b bg-amber-50 px-3 py-2 text-sm text-amber-950">Handed to a staff member. Automated replies are paused. Open AI Inbox and choose Take over.</p>
        ) : null}
        <div ref={scroller} className="max-h-[28rem] space-y-3 overflow-y-auto p-3">
          {messages.length === 0 ? (
            <p className="text-sm text-muted-foreground">Send a customer message. The agent will call tools on the server and only confirm a booking after it is saved.</p>
          ) : null}
          {messages.map((message) =>
            message.role === "tool" ? (
              <div key={message.id} className="rounded-md border bg-muted/50 px-3 py-2 text-xs">
                <p className="font-medium">{message.toolName}</p>
                <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap">{JSON.stringify(message.toolPayload, null, 2)}</pre>
              </div>
            ) : (
              <div key={message.id} className={`flex ${message.role === "customer" ? "justify-start" : "justify-end"}`}>
                <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${message.role === "customer" ? "bg-muted" : "bg-primary text-primary-foreground"}`}>
                  <p className="mb-1 text-[11px] opacity-70">{message.role === "customer" ? "Customer" : `Agent · ${message.origin || mode}`}</p>
                  {message.body}
                </div>
              </div>
            ),
          )}
          {send.isPending ? <p className="text-xs text-muted-foreground">The agent is working…</p> : null}
        </div>
        <div className="flex flex-wrap gap-1 border-t px-3 py-2">
          {prompts.map((prompt) => (
            <button key={prompt} type="button" className="rounded-full bg-muted px-2 py-1 text-xs" onClick={() => setText(prompt)}>
              {prompt}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2 border-t p-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (text.trim()) send.mutate(text.trim());
          }}
        >
          <Textarea value={text} onChange={(event) => setText(event.target.value)} placeholder="Write as the customer" className="min-h-16" />
          <Button type="submit" disabled={send.isPending || !text.trim()}>
            Send
          </Button>
        </form>
      </section>
      <aside className="rounded-lg border bg-card p-3 text-sm">
        <h2 className="font-medium">Latest tool calls</h2>
        {!turn?.traces.length ? <p className="mt-2 text-muted-foreground">No tool has run on the latest turn.</p> : null}
        <ul className="mt-2 space-y-2">
          {turn?.traces.map((trace, index) => (
            <li key={`${trace.name}-${index}`} className="rounded-md border p-2">
              <p className="font-medium">{trace.name}</p>
              <p className="text-xs text-muted-foreground">{trace.ok ? "Server accepted the call" : trace.error}</p>
              {trace.result ? <pre className="mt-1 max-h-40 overflow-auto text-xs whitespace-pre-wrap">{JSON.stringify(trace.result, null, 2)}</pre> : null}
            </li>
          ))}
        </ul>
        <Button
          className="mt-3"
          variant="outline"
          size="sm"
          onClick={() => {
            setConversationId(undefined);
            setTurn(null);
          }}
        >
          New playground chat
        </Button>
      </aside>
    </div>
  );
}

function promptsFor(industry: string) {
  if (industry === "hotel") {
    return ["I need a room tomorrow for 2 nights.", "Deluxe King", "My name is Aisha Rahman.", "Yes, please confirm the booking.", "What time is check-out?"];
  }
  if (industry === "gym") {
    return ["Can I book HIIT tomorrow morning?", "HIIT", "My name is Kabir Sen.", "Yes, confirm it.", "I want to speak to a person."];
  }
  return [
    "Hi, I need a dental appointment tomorrow at 12 PM.",
    "Dental consultation.",
    "My name is Ananya Iyer.",
    "Yes, please confirm the booking.",
    "Please reschedule Priya Nair to Friday at 4 PM.",
    "Yes, confirm the change.",
    "Cancel Rohan Mehta's appointment.",
    "Yes, cancel it.",
    "What are your Saturday hours and where are you?",
    "I need to speak to a person about a billing dispute.",
  ];
}

function AgentForm({ agent }: { agent: Agent }) {
  const { tenant } = useWorkspace();
  const queryClient = useQueryClient();
  const form = useForm<z.input<typeof agentSchema>>({
    resolver: zodResolver(agentSchema),
    values: agent,
  });
  const save = useMutation({
    mutationFn: (body: z.infer<typeof agentSchema>) => api(`/api/tenants/${tenant!.id}/agent`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => {
      toast.success("Agent saved");
      void queryClient.invalidateQueries({ queryKey: ["tenant", tenant!.id, "agent"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const tools = form.watch("tools");
  return (
    <form className="grid max-w-3xl gap-4" onSubmit={form.handleSubmit((values) => save.mutate(agentSchema.parse(values)))}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Name
          <Input {...form.register("name")} />
        </label>
        <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
          Enabled
          <Switch checked={form.watch("enabled")} onCheckedChange={(checked) => form.setValue("enabled", checked)} />
        </label>
      </div>
      <label className="grid gap-1 text-sm">
        Description
        <Textarea {...form.register("description")} />
      </label>
      <label className="grid gap-1 text-sm">
        Personality and tone
        <Textarea {...form.register("tone")} />
      </label>
      <label className="grid gap-1 text-sm">
        Greeting
        <Textarea {...form.register("greeting")} />
      </label>
      <label className="grid gap-1 text-sm">
        Languages, comma separated
        <Input
          value={(form.watch("languages") ?? []).join(", ")}
          onChange={(event) =>
            form.setValue(
              "languages",
              event.target.value
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean),
            )
          }
        />
      </label>
      <label className="grid gap-1 text-sm">
        Default language
        <Input {...form.register("defaultLanguage")} />
      </label>
      <div className="flex flex-wrap gap-3 text-sm">
        {(["whatsapp", "phone", "web"] as const).map((channel) => {
          const selected = (form.watch("channels") ?? []).includes(channel);
          return (
            <label key={channel} className="flex items-center gap-2 rounded-lg border px-3 py-2">
              <Switch
                checked={selected}
                onCheckedChange={(checked) => {
                  const current = form.getValues("channels") ?? [];
                  form.setValue("channels", checked ? [...current, channel] : current.filter((item) => item !== channel));
                }}
              />
              {channel}
            </label>
          );
        })}
      </div>
      <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
        Require customer confirmation before booking changes
        <Switch checked={form.watch("requireConfirmation")} onCheckedChange={(checked) => form.setValue("requireConfirmation", checked)} />
      </label>
      <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
        Require human approval for booking changes
        <Switch checked={form.watch("requireApproval")} onCheckedChange={(checked) => form.setValue("requireApproval", checked)} />
      </label>
      <label className="grid gap-1 text-sm">
        Escalation rules
        <Textarea {...form.register("escalationRules")} />
      </label>
      <div className="grid gap-2">
        {TOOL_NAMES.map((name) => (
          <label key={name} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
            {TOOL_LABELS[name]}
            <Switch checked={Boolean(tools?.[name])} onCheckedChange={(checked) => form.setValue(`tools.${name}`, checked)} />
          </label>
        ))}
      </div>
      <Button type="submit" disabled={save.isPending} className="w-fit">
        Save agent
      </Button>
    </form>
  );
}
