export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-card border border-line bg-surface p-[var(--layout-card-padding-mobile)] md:p-[var(--layout-card-padding-desktop)] ${className}`}
    >
      {children}
    </div>
  );
}
