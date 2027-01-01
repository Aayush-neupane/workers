"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function AssignWorkerForm({
  bookingId,
  workers,
}: {
  bookingId: string;
  workers: { id: string; name: string }[];
}) {
  const t = useDict();
  const router = useRouter();
  const [workerId, setWorkerId] = useState(workers[0]?.id ?? "");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [prevWorkers, setPrevWorkers] = useState(workers);
  if (workers !== prevWorkers) {
    setPrevWorkers(workers);
    if (!workers.some((worker) => worker.id === workerId)) {
      setWorkerId(workers[0]?.id ?? "");
    }
  }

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
            <option key={worker.id} value={worker.id}>
              {worker.name}
            </option>
          ))}
        </select>
      </label>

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

      <Button size="sm" disabled={pending || !workerId} onClick={() => void submit()}>
        {t.admin.assign}
      </Button>
    </div>
  );
}
