import {
  DEV_PERSONAS,
  DEV_PERSONA_ORDER,
  devLoginEnabled,
} from "@/features/auth/dev-bypass";
import { getEnv } from "@/lib/env";
import { dict } from "@/i18n/server";

/**
 * Local/demo shortcut card. The route re-checks the same gate (loopback +
 * DEV_LOGIN, or demo-only DEMO_LOGIN), so the links are dead otherwise.
 */
export async function DevAccess() {
  const t = await dict();
  if (!devLoginEnabled()) return null;
  let demo = false;
  try {
    demo = getEnv().DEMO_LOGIN === "1";
  } catch {
    demo = false;
  }

  return (
    <section
      aria-labelledby="dev-access-title"
      className="rounded-card border border-dashed border-control-line bg-surface-2 p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="mono-label">Developer</p>
          <h2 id="dev-access-title" className="mt-1 font-display text-heading text-ink">
            {t.dev.quickTitle}
          </h2>
        </div>
        <span className="rounded-pill border border-line-strong bg-surface px-2.5 py-1 text-caption font-medium text-muted">
          {demo ? "Demo only" : "Local only"}
        </span>
      </div>
      <p className="mt-2 text-body-sm text-ink-2">{t.dev.quickBody}</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {DEV_PERSONA_ORDER.map((key) => (
          <form key={key} method="POST" action="/dev/login">
            <input type="hidden" name="as" value={key} />
            <button
              type="submit"
              className="press flex min-h-12 w-full items-center justify-center rounded-control border border-control-line bg-surface px-2 text-body-sm font-medium text-ink transition-colors duration-[var(--motion-fast)] hover:border-ink"
            >
              {DEV_PERSONAS[key].label}
            </button>
          </form>
        ))}
      </div>
      <a
        href="/dev"
        className="mt-3 inline-flex min-h-11 items-center text-body-sm text-ink-2 underline underline-offset-4"
      >
        {t.dev.quickLink}
      </a>
    </section>
  );
}
