import { en } from "@/i18n/en";

/** The three booking steps, shared by the home page and /how-it-works. */
export function HowItWorksSteps() {
  return (
    <ol className="grid gap-3 md:grid-cols-3">
      {en.howItWorks.steps.map((step, index) => (
        <li
          key={step.title}
          className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4 md:p-5"
        >
          <span className="font-mono text-caption text-brick-500">
            {String(index + 1).padStart(2, "0")}
          </span>
          <h3 className="font-display text-heading text-ink">{step.title}</h3>
          <p className="text-body-sm text-ink-2">{step.body}</p>
        </li>
      ))}
    </ol>
  );
}
