import type { ReactNode } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { STATUS_LABELS } from "@shared/industry.ts";

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function LoadingBlock() {
  return (
    <div className="grid gap-3">
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

export function ErrorBlock({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div className="rounded-lg border bg-card p-6">
      <p className="text-sm font-medium">This section could not be loaded</p>
      <p className="mt-1 text-sm text-muted-foreground">{error.message}</p>
      {onRetry ? (
        <Button className="mt-3" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function EmptyBlock({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-lg border border-dashed bg-card px-6 py-10 text-center">
      <p className="text-sm font-medium">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{body}</p>
    </div>
  );
}

export function statusClass(status: string) {
  if (status === "confirmed" || status === "resolved" || status === "active" || status === "completed") {
    return "bg-emerald-50 text-emerald-800";
  }
  if (status === "waiting_staff" || status === "pending") return "bg-amber-50 text-amber-800";
  if (status === "cancelled" || status === "no_show" || status === "inactive") return "bg-rose-50 text-rose-800";
  if (status === "staff_handling") return "bg-sky-50 text-sky-800";
  return "bg-muted text-foreground";
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusClass(status)}`}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}
