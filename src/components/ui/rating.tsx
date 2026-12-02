/**
 * Ratings are only shown when real reviews exist. With none, the component
 * says so instead of inventing a score.
 */
export function Rating({
  value,
  count,
  className = "",
}: {
  value: number | null;
  count: number;
  className?: string;
}) {
  if (count <= 0 || value === null) {
    return <span className={`text-caption text-muted ${className}`}>No reviews yet</span>;
  }

  return (
    <span className={`inline-flex items-center gap-1 text-body-sm text-ink-2 ${className}`}>
      <span aria-hidden="true" className="text-brick-500">
        ★
      </span>
      <span className="font-mono tabular">{value.toFixed(1)}</span>
      <span className="text-muted">({count})</span>
      <span className="sr-only">
        Rated {value.toFixed(1)} out of 5 from {count} reviews
      </span>
    </span>
  );
}
