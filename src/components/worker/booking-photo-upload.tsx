"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { en } from "@/i18n/en";
import { postJson } from "@/lib/client-api";

type Ticket = { photoId: string; uploadUrl: string; method: "PUT" };

export function BookingPhotoUpload({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<"BEFORE" | "AFTER">("BEFORE");
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function upload() {
    if (!file) return;
    setPending(true);
    setError(null);
    setDone(false);

    const ticket = await postJson<Ticket>(`/api/v1/worker/jobs/${bookingId}/photos`, {
      kind,
      contentType: file.type,
      sizeBytes: file.size,
    });
    if (!ticket.ok) {
      setPending(false);
      setError(ticket.message);
      return;
    }

    const response = await fetch(ticket.data.uploadUrl, {
      method: "PUT",
      headers: { "content-type": file.type },
      body: file,
    });
    setPending(false);
    if (!response.ok) {
      setError(en.worker.photoFailed);
      return;
    }
    setFile(null);
    setDone(true);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <h3 className="text-body font-medium text-ink">{en.worker.photoTitle}</h3>
      <div className="flex gap-2">
        {(["BEFORE", "AFTER"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
            className={`min-h-11 flex-1 rounded-control border px-3 text-body-sm ${
              kind === value
                ? "border-brand-700 bg-brand-700 text-white"
                : "border-control-line bg-surface text-ink"
            }`}
          >
            {value === "BEFORE" ? en.worker.photoBefore : en.worker.photoAfter}
          </button>
        ))}
      </div>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        className="min-h-11 rounded-control border border-control-line bg-surface p-2 text-body-sm text-ink"
      />
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      {done ? <p className="text-body-sm text-success">{en.worker.photoDone}</p> : null}
      <Button size="sm" disabled={pending || !file} onClick={() => void upload()}>
        {pending ? en.worker.photoUploading : en.worker.photoUpload}
      </Button>
    </div>
  );
}
