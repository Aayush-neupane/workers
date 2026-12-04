import { dict } from "@/i18n/server";

/** The three booking steps, shared by the home page and /how-it-works. */
export async function HowItWorksSteps() {
  const t = await dict();
  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="draw-line absolute top-[38px] right-8 left-8 hidden h-px bg-line-strong md:block"
      />
      <ol className="relative grid gap-3 md:grid-cols-3">
        {t.howItWorks.steps.map((step, index) => (
          <li
            key={step.title}
            className="reveal flex flex-col gap-2 rounded-card border border-line bg-surface p-4 md:p-5"
          >
            <span className="font-mono text-caption text-brick-600">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3 className="font-display text-heading text-ink">{step.title}</h3>
            <p className="text-body-sm text-ink-2">{step.body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
