"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function ReviewForm({ bookingId }: { bookingId: string }) {
  const t = useDict();
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const starRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function onStarsKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = rating >= 1 ? rating : 1;
    let next: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = Math.min(5, current + 1);
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = Math.max(1, current - 1);
    else if (event.key === "Home") next = 1;
    else if (event.key === "End") next = 5;
    if (next === null) return;
    event.preventDefault();
    setRating(next);
    starRefs.current[next - 1]?.focus();
  }

  async function submit() {
    if (rating < 1) {
      setError(t.booking.reviewRating);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await postJson(`/api/v1/bookings/${bookingId}/review`, {
      rating,
      text: text.trim(),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(true);
    router.refresh();
  }

  if (done) {
    return (
      <p role="status" className="text-body-sm text-success">
        {t.booking.reviewDone}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-body-sm text-ink-2">{t.booking.reviewIntro}</p>
      <div role="radiogroup" aria-label={t.booking.reviewRating} onKeyDown={onStarsKeyDown} className="flex gap-1">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            ref={(el) => {
              starRefs.current[value - 1] = el;
            }}
            type="button"
            role="radio"
            tabIndex={(rating >= 1 ? rating : 1) === value ? 0 : -1}
            aria-checked={rating === value}
            aria-label={`${value} ${t.booking.reviewStar.replace("{count}", String(value))}`}
            onClick={() => setRating(value)}
            className={`flex min-h-11 min-w-11 items-center justify-center rounded-control border text-title ${
              value <= rating
                ? "border-brick-300 bg-brick-100 text-brick-600"
                : "border-line bg-surface text-muted"
            }`}
          >
            <span aria-hidden="true">★</span>
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-body-sm font-medium text-ink">{t.booking.reviewText}</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={500}
          rows={3}
          placeholder={t.booking.reviewTextPlaceholder}
          className="min-h-24 rounded-control border border-control-line bg-surface px-3 py-2 text-body text-ink placeholder:text-muted"
        />
      </label>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button size="sm" disabled={busy || rating < 1} onClick={() => void submit()}>
        {t.booking.reviewSubmit}
      </Button>
    </div>
  );
}
