import Link from "next/link";
import type { Dict } from "@/i18n/dict";

/** Official-style Google button. Points at our OAuth start route. */
export function GoogleButton({ t, next }: { t: Dict; next: string }) {
  return (
    <Link
      href={`/api/v1/auth/google/start?next=${encodeURIComponent(next)}`}
      prefetch={false}
      className="inline-flex min-h-13 w-full items-center justify-center gap-3 rounded-pill bg-white px-6 text-body font-medium text-ink shadow-[0_1px_2px_rgba(0,0,0,0.2)] ring-1 ring-line transition-transform duration-[var(--motion-fast)] hover:-translate-y-px active:translate-y-0"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 shrink-0">
        <path
          fill="#4285F4"
          d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5c-.1 1.1-.8 2.7-2.4 3.8l-.1.1 3.5 2.7.2.1c2.2-2 3.8-5 3.8-8.8Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.8-2.9c-1 .7-2.4 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5l-.1.1-3.7 2.9v.1C3.5 21.5 7.5 24 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4l-.1-.1-3.7-2.9-.1.1C.5 8.2 0 10 0 12s.5 3.8 1.4 5.4l3.8-3Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.6c1.8 0 3 .8 3.7 1.4l3.2-3.1C16.9 1.1 14.7 0 12 0 7.5 0 3.5 2.5 1.4 6.6l3.8 3c1-2.9 3.7-5 6.8-5Z"
        />
      </svg>
      {t.auth.googleButton}
    </Link>
  );
}
