import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, api } from "@/lib/api";
import type { Me } from "@/lib/types";

const SAMPLES = [
  {
    loginId: "owner",
    password: "meridian",
    role: "Super admin",
    name: "Product owner",
    sees: "Every workspace and every customer",
  },
  {
    loginId: "abc.manager",
    password: "clinic123",
    role: "Manager",
    name: "Meera Shah",
    sees: "ABC Dental Clinic only",
  },
  {
    loginId: "abc.reception",
    password: "clinic123",
    role: "Receptionist",
    name: "Neelam Joshi",
    sees: "ABC Dental Clinic only",
  },
];

export function LoginPage({ onSignedIn }: { onSignedIn: (me: Me) => void }) {
  const [loginId, setLoginId] = useState("abc.reception");
  const [password, setPassword] = useState("clinic123");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const me = await api<Me>("/api/login", { method: "POST", body: JSON.stringify({ loginId, password }) });
      onSignedIn(me);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Sign-in failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-6">
          <p className="text-sm font-medium text-muted-foreground">Meridian</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Sign in to your desk</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            A clinic manager or receptionist stays inside that clinic. The product owner can open every workspace.
          </p>
        </div>
        <form onSubmit={(event) => void submit(event)} className="space-y-4 rounded-lg border bg-card p-4">
          <div className="space-y-1.5">
            <Label htmlFor="login-id">User ID</Label>
            <Input
              id="login-id"
              autoComplete="username"
              value={loginId}
              onChange={(event) => setLoginId(event.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={pending || loginId.trim().length < 2 || password.length < 4}>
            {pending ? "Signing in…" : "Sign in"}
          </Button>
        </form>
        <div className="mt-4 rounded-lg border bg-card">
          <p className="border-b px-4 py-3 text-sm font-medium">Sample user IDs</p>
          <ul>
            {SAMPLES.map((sample) => (
              <li key={sample.loginId} className="border-b last:border-0">
                <button
                  type="button"
                  className="flex w-full flex-col gap-0.5 px-4 py-3 text-left hover:bg-muted"
                  onClick={() => {
                    setLoginId(sample.loginId);
                    setPassword(sample.password);
                    setError("");
                  }}
                >
                  <span className="text-sm font-medium">
                    {sample.loginId}
                    <span className="ml-2 font-normal text-muted-foreground">{sample.role}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {sample.name} · password {sample.password} · {sample.sees}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
