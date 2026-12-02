export type BadgeTone = "neutral" | "accent" | "success" | "info";

const tones: Record<BadgeTone, string> = {
  neutral: "border-line bg-surface text-ink-2",
  accent: "border-brick-300 bg-brick-100 text-ink",
  success: "border-success bg-success-100 text-success",
  info: "border-line bg-surface-2 text-ink-2",
};

/** Status always pairs colour with text; never colour alone. */
export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
}) {
  return (
    <span
      className={`inline-flex min-h-7 items-center rounded-pill border px-2.5 text-caption font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
