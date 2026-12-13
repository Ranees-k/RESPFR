import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/states";
import { microphoneError, pcm16FromBuffer, PcmPlayer, startMicrophone, type MicCapture } from "@/lib/voice-audio";
import { useWorkspace } from "@/workspace";

function audioBytes(payload: unknown): ArrayBuffer | null {
  if (payload instanceof ArrayBuffer) return payload;
  if (ArrayBuffer.isView(payload)) {
    const copy = new ArrayBuffer(payload.byteLength);
    new Uint8Array(copy).set(new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength));
    return copy;
  }
  return null;
}

type VoiceState = "DISCONNECTED" | "CONNECTING" | "LISTENING" | "PROCESSING" | "SPEAKING" | "ERROR";

type TranscriptLine = {
  id: number;
  role: "user" | "agent";
  text: string;
  finished: boolean;
};

const STATUS_LABEL: Record<VoiceState, string> = {
  DISCONNECTED: "Not connected",
  CONNECTING: "Connecting",
  LISTENING: "Listening",
  PROCESSING: "Thinking",
  SPEAKING: "Speaking",
  ERROR: "Needs attention",
};

export function VoicePage() {
  const { tenant } = useWorkspace();
  const [state, setState] = useState<VoiceState>("DISCONNECTED");
  const [level, setLevel] = useState(0);
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [error, setError] = useState("");
  const socketRef = useRef<Socket | null>(null);
  const micRef = useRef<MicCapture | null>(null);
  const playerRef = useRef<PcmPlayer | null>(null);
  const stateRef = useRef<VoiceState>("DISCONNECTED");
  const turnDoneRef = useRef(false);
  const lineId = useRef(0);
  const transcriptRef = useRef<HTMLDivElement | null>(null);

  const hangUp = () => {
    micRef.current?.stop();
    micRef.current = null;
    void playerRef.current?.close();
    playerRef.current = null;
    const socket = socketRef.current;
    socketRef.current = null;
    if (socket) {
      socket.removeAllListeners();
      socket.emit("voice:stop");
      socket.disconnect();
    }
    setLevel(0);
  };

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight });
  }, [lines]);

  useEffect(() => {
    return () => {
      hangUp();
    };
  }, []);

  if (!tenant) return null;
  const live = state === "CONNECTING" || state === "LISTENING" || state === "PROCESSING" || state === "SPEAKING";

  const finishPlayback = () => {
    if (stateRef.current === "SPEAKING" && turnDoneRef.current) setState("LISTENING");
  };

  const start = async () => {
    setError("");
    setLines([]);
    setState("CONNECTING");
    hangUp();
    setState("CONNECTING");
    const player = new PcmPlayer();
    player.onIdle = finishPlayback;
    playerRef.current = player;
    try {
      await player.resume();
    } catch {
      setError("Audio playback could not start in this browser.");
      setState("ERROR");
      return;
    }
    const socket = io("/voice", { path: "/socket.io", transports: ["websocket", "polling"] });
    socketRef.current = socket;
    const current = () => socketRef.current === socket;
    socket.on("connect_error", (connectError: Error) => {
      if (!current()) return;
      setError(connectError.message || "The voice connection was refused.");
      setState("ERROR");
      hangUp();
    });
    socket.on("voice:ready", () => {
      if (!current()) return;
      setState("LISTENING");
      void openMic(socket);
    });
    socket.on("voice:audio", (payload: unknown) => {
      if (!current()) return;
      const bytes = audioBytes(payload);
      if (!bytes) return;
      turnDoneRef.current = false;
      setState("SPEAKING");
      player.enqueue(pcm16FromBuffer(bytes));
    });
    socket.on("voice:transcript", (payload: { role?: "user" | "agent"; text?: string; finished?: boolean }) => {
      if (!current()) return;
      if ((payload.role !== "user" && payload.role !== "agent") || typeof payload.text !== "string" || payload.text.trim() === "") return;
      rememberLine(payload.role, payload.text, payload.finished === true);
      if (payload.role === "user" && payload.finished && stateRef.current === "LISTENING") setState("PROCESSING");
    });
    socket.on("voice:interrupted", () => {
      if (!current()) return;
      player.interrupt();
      turnDoneRef.current = false;
      setState("LISTENING");
    });
    socket.on("voice:turn-complete", () => {
      if (!current()) return;
      turnDoneRef.current = true;
      setLines((existing) => existing.map((line, index) => (index === existing.length - 1 ? { ...line, finished: true } : line)));
      if (!player.playing) setState("LISTENING");
    });
    socket.on("voice:error", (payload: { message?: string }) => {
      if (!current()) return;
      setError(payload?.message || "The voice conversation stopped.");
      setState("ERROR");
      hangUp();
    });
    socket.on("voice:ended", (payload: { message?: string }) => {
      if (!current()) return;
      if (payload?.message) setError(payload.message);
      setState("DISCONNECTED");
      hangUp();
    });
    socket.on("connect", () => {
      socket.emit("voice:start", { tenantId: tenant.id });
    });
  };

  const openMic = async (socket: Socket) => {
    try {
      const capture = await startMicrophone(
        (pcm) => {
          if (socketRef.current === socket && socket.connected) socket.emit("voice:audio", pcm);
        },
        (next) => {
          setLevel(next);
          if (next > 0.22 && stateRef.current === "SPEAKING") {
            playerRef.current?.interrupt();
            turnDoneRef.current = false;
            setState("LISTENING");
          }
        },
      );
      if (socketRef.current !== socket) {
        capture.stop();
        return;
      }
      micRef.current = capture;
    } catch (micError) {
      setError(microphoneError(micError));
      setState("ERROR");
      hangUp();
    }
  };

  const rememberLine = (role: "user" | "agent", text: string, finished: boolean) => {
    setLines((current) => {
      const last = current[current.length - 1];
      if (last && last.role === role && !last.finished) {
        const merged = text.startsWith(last.text) ? text : `${last.text}${text}`;
        return [...current.slice(0, -1), { ...last, text: merged, finished }];
      }
      lineId.current += 1;
      return [...current, { id: lineId.current, role, text, finished }];
    });
  };

  const end = () => {
    setError("");
    setState("DISCONNECTED");
    hangUp();
  };

  return (
    <div>
      <PageHeader
        title="Voice receptionist"
        description={`Talk with the ${tenant.name} receptionist in Kannur Malayalam, Manglish, or English. The reply is spoken back as you go.`}
        action={
          live ? (
            <Button variant="destructive" onClick={end}>
              End conversation
            </Button>
          ) : (
            <Button onClick={() => void start()}>Start conversation</Button>
          )
        }
      />
      <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
        <section className="rounded-lg border bg-card p-4">
          <p className="text-sm font-medium">Connection</p>
          <p className="mt-1 text-sm text-muted-foreground">{STATUS_LABEL[state]}</p>
          <div className="mt-4">
            <p className="text-sm font-medium">Microphone</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-[width] duration-75" style={{ width: `${Math.round(level * 100)}%` }} />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <span className={`size-2.5 rounded-full ${state === "SPEAKING" ? "animate-pulse bg-primary" : "bg-muted-foreground/40"}`} />
            <p className="text-sm">{state === "SPEAKING" ? "Receptionist is speaking" : "Receptionist is quiet"}</p>
          </div>
          {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}
          <p className="mt-4 text-xs text-muted-foreground">Headphones keep the microphone from hearing the reply.</p>
        </section>
        <section className="flex min-h-80 flex-col rounded-lg border bg-card">
          <div className="border-b px-4 py-3 text-sm font-medium">Conversation</div>
          <div ref={transcriptRef} className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
            {lines.length === 0 ? (
              <p className="text-sm text-muted-foreground">The conversation will appear here as you talk. Start, allow the microphone, then speak naturally.</p>
            ) : (
              lines.map((line) => (
                <p key={line.id} className="text-sm">
                  <span className="font-medium">{line.role === "user" ? "You" : "Receptionist"}</span>
                  <span className="text-muted-foreground"> · </span>
                  {line.text}
                </p>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
