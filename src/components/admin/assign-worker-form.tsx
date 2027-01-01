"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

type Worker = { id: string; name: string; available: boolean; reason: string | null };

function firstFree(workers: Worker[], recommendedId: string | null): string {
  const free = workers.filter((worker) => worker.available);
  return (free.find((worker) => worker.id === recommendedId) ?? free[0])?.id ?? "";
}

export function AssignWorkerForm({
  bookingId,
  workers,
  mode = "assign",
  recommendedId = null,
}: {
  bookingId: string;
  workers: Worker[];
  mode?: "assign" | "reassign";
  recommendedId?: string | null;
}) {
  const t = useDict();
  const router = useRouter();
  const [workerId, setWorkerId] = useState(firstFree(workers, recommendedId));
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [prevWorkers, setPrevWorkers] = useState(workers);
  if (workers !== prevWorkers) {
    setPrevWorkers(workers);
    if (!workers.some((worker) => worker.id === workerId && worker.available)) {
      setWorkerId(firstFree(workers, recommendedId));
    }
  }

  const reasonText = (reason: string | null) =>
    reason === "outside-hours"
      ? t.admin.assignReasonHours
      : reason === "booked"
        ? t.admin.assignReasonBooked
        : reason === "day-full"
          ? t.admin.assignReasonDayFull
          : "";

  async function submit() {
    setPending(true);
    setError(null);
    try {
      const result = await postJson<{ assigned: boolean }>(`/api/v1/admin/bookings/${bookingId}/assign`, {
        workerId,
        note: note.trim() || undefined,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setNote("");
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setPending(false);
    }
  }

  if (workers.length === 0) {
    return <p className="text-body-sm text-ink-2">No verified pro covers this service yet.</p>;
  }

  const chosen = workers.find((worker) => worker.id === workerId);

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.selectWorker}</span>
        <select
          value={workerId}
          onChange={(event) => setWorkerId(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
        >
          {workers.map((worker) => (
            <option key={worker.id} value={worker.id} disabled={!worker.available}>
              {worker.available ? worker.name : `${worker.name} · ${reasonText(worker.reason)}`}
            </option>
          ))}
        </select>
      </label>
      {!chosen?.available && chosen ? (
        <p role="status" className="text-caption text-danger">
          {reasonText(chosen.reason)}
        </p>
      ) : null}

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.note}</span>
        <input
          value={note}
          maxLength={200}
          onChange={(event) => setNote(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
        />
      </label>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}

      <Button size="sm" disabled={pending || !chosen?.available} onClick={() => void submit()}>
        {mode === "reassign" ? t.admin.reassign : t.admin.assign}
      </Button>
    </div>
  );
}
