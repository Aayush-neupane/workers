export function Card({
  children,
  className = "",
  flush = false,
}: {
  children: React.ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <div
      className={`rounded-sheet border border-line/85 bg-surface shadow-[0_1px_0_rgb(255_255_255/0.7)_inset,0_18px_44px_-42px_rgb(11_31_22/0.5)] ${
        flush ? "" : "p-[var(--layout-card-padding-mobile)] md:p-[var(--layout-card-padding-desktop)]"
      } ${className}`}
    >
      {children}
    </div>
  );
}
