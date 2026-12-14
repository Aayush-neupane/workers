import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  DEV_PERSONA_ORDER,
  DEV_PERSONAS,
  devLoginEnabled,
} from "@/features/auth/dev-bypass";
import { dict } from "@/i18n/server";

export const metadata: Metadata = {
  title: "Dev sign-in",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function DevSignInPage() {
  const t = await dict();
  if (!devLoginEnabled()) notFound();

  return (
    <main className="container-page flex min-h-dvh flex-col justify-center gap-6 py-12">
      <div className="flex flex-col gap-2">
        <p className="mono-label">Dev</p>
        <h1 className="font-display text-display-lg text-ink">{t.dev.title}</h1>
        <p className="max-w-[52ch] text-body-sm text-ink-2">{t.dev.body}</p>
      </div>

      <ul className="flex max-w-[28rem] flex-col gap-2">
        {DEV_PERSONA_ORDER.map((key) => (
          <li key={key}>
            <form method="POST" action="/dev/login">
              <input type="hidden" name="as" value={key} />
              <button
                type="submit"
                className="press flex min-h-12 w-full items-center justify-between gap-3 rounded-control border border-line bg-surface px-4 text-body font-medium text-ink transition-colors duration-[var(--motion-fast)] hover:border-line-strong"
              >
                {DEV_PERSONAS[key].label}
                <span aria-hidden="true" className="font-mono text-caption text-brick-500">
                  {key}
                </span>
              </button>
            </form>
          </li>
        ))}
      </ul>

      <Link
        href="/"
        className="inline-flex min-h-11 w-fit items-center text-body-sm text-ink-2 underline underline-offset-4"
      >
        {t.dev.backHome}
      </Link>
    </main>
  );
}
