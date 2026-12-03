/**
 * Four facts under the hero. Every number comes from the catalog at request
 * time, never from a marketing script.
 */
export function StatStrip({
  stats,
}: {
  stats: readonly { value: string; label: string }[];
}) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line md:grid-cols-4">
      {stats.map((stat) => (
        <div key={stat.label} className="flex flex-col gap-1 bg-surface p-5">
          <dt className="mono-label order-2">{stat.label}</dt>
          <dd className="order-1 font-display text-[28px] leading-8 font-semibold tabular text-ink md:text-[34px] md:leading-10">
            {stat.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
