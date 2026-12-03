/**
 * A CSS-only ticker of real service names. The items render twice so the
 * -50% keyframe loops seamlessly; the copy carries `aria-hidden` and the list
 * itself is labelled, so a screen reader hears each name once.
 */
export function Ticker({ label, items }: { label: string; items: readonly string[] }) {
  return (
    <div className="marquee border-b border-line bg-surface-2 py-3">
      <p className="sr-only">{label}</p>
      <div className="marquee-track">
        {[0, 1].map((pass) => (
          <ul
            key={pass}
            aria-hidden={pass === 1 ? true : undefined}
            className="flex shrink-0 items-center"
          >
            {items.map((item) => (
              <li
                key={`${pass}-${item}`}
                className="flex items-center gap-3 pl-3 text-body-sm text-ink-2"
              >
                <span aria-hidden="true" className="size-1.5 rounded-pill bg-brick-500" />
                {item}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}
