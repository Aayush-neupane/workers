/** Question/answer disclosures. Content comes from `en`, never from the component. */
export function FaqList({ items }: { items: readonly { q: string; a: string }[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <li key={item.q}>
          <details className="group rounded-card border border-line bg-surface">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 p-4 text-body font-medium text-ink">
              {item.q}
              <span
                aria-hidden="true"
                className="text-muted transition-transform duration-[var(--motion-fast)] group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="px-4 pb-4 text-body-sm text-ink-2">{item.a}</p>
          </details>
        </li>
      ))}
    </ul>
  );
}
