import Link from "next/link";
import { dict } from "@/i18n/server";

const EXAMPLE_CODE = ["4", "8", "2", "9", "1", "6"];

/** The completion code is the product's clearest promise, so it gets its own band. */
export async function HowItWorksBand() {
  const t = await dict();

  return (
    <section className="section-lazy relative overflow-hidden border-b border-brand-900 bg-brand-900 text-white">
      <div
        aria-hidden="true"
        className="dot-grid pointer-events-none absolute inset-0 opacity-15"
      />
      <div className="container-marketing section-pad relative grid gap-10 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-16">
        <div className="flex flex-col gap-5">
          <p className="mono-label text-brick-300">{t.home.howEyebrow}</p>
          <h2 className="max-w-[13ch] text-display-xl leading-[1.04] font-semibold tracking-[-0.04em] text-white md:text-display-xl">
            {t.home.howTitle}
          </h2>
          <p className="max-w-[46ch] text-body-sm leading-[24px] text-white/75 md:text-body">
            {t.home.howBody}
          </p>

          <ol className="mt-2 flex flex-col divide-y divide-white/15 border-y border-white/15">
            {t.howItWorks.steps.map((step, index) => (
              <li key={step.title} className="flex gap-4 py-4">
                <span className="font-mono text-caption text-brick-300">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-body-sm font-semibold text-white">{step.title}</span>
                  <span className="max-w-[46ch] text-body-sm leading-[20px] text-white/65">
                    {step.body}
                  </span>
                </span>
              </li>
            ))}
          </ol>

          <Link
            href="/how-it-works"
            prefetch={false}
            className="inline-flex min-h-11 w-fit items-center gap-2 text-body-sm font-semibold text-brick-300 underline underline-offset-4"
          >
            {t.home.howLink}
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="size-4"
            >
              <path d="M4 12h15m0 0-5-5m5 5-5 5" />
            </svg>
          </Link>
        </div>

        <div className="relative mx-auto w-full max-w-[400px] lg:mr-0">
          <div
            aria-hidden="true"
            className="absolute -inset-6 rounded-[2rem] bg-brick-300/10 blur-2xl"
          />
          <div className="relative rotate-[-1.5deg] rounded-sheet border border-white/15 bg-white/[0.07] p-5 shadow-[0_36px_80px_-40px_rgba(0,0,0,0.8)] backdrop-blur-sm md:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-4">
              <div>
                <p className="font-mono text-caption tracking-[0.12em] text-brick-300 uppercase">
                  {t.home.howCodeLabel}
                </p>
                <p className="mt-1 text-body-sm text-white/60">SD-2026-0042</p>
              </div>
              <span className="rounded-pill border border-brick-300/40 px-2.5 py-1 text-caption font-medium tracking-[0.08em] text-brick-300 uppercase">
                Damak
              </span>
            </div>

            <div className="mt-5 grid grid-cols-6 gap-1.5 md:gap-2">
              {EXAMPLE_CODE.map((digit, index) => (
                <span
                  key={`${digit}-${index}`}
                  className="flex aspect-square items-center justify-center rounded-card border border-white/15 bg-white/[0.06] font-mono text-title font-medium text-white md:text-title"
                >
                  {digit}
                </span>
              ))}
            </div>

            <p className="mt-4 text-caption leading-[19px] text-white/60">{t.home.howCodeNote}</p>
            <p className="mt-3 text-body-sm font-semibold text-brick-300">{t.home.howCodeClose}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
