/**
 * Image placeholder at a fixed aspect ratio. Sajilo uses real Damak photos
 * once the shoot happens; until then a category label stands in — never a
 * stock photo of another country.
 */
export function ServiceImage({
  label,
  aspect = "4/3",
  className = "",
}: {
  label: string;
  aspect?: "4/3" | "16/9";
  className?: string;
}) {
  const ratio = aspect === "16/9" ? "aspect-[16/9]" : "aspect-[4/3]";

  return (
    <div
      role="img"
      aria-label={`${label} photo coming soon`}
      className={`${ratio} flex items-end rounded-card border border-line bg-surface-2 p-3 ${className}`}
    >
      <span className="mono-label">{label}</span>
    </div>
  );
}
