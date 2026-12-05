import { dict } from "@/i18n/server";

const ICONS = [
  "M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Zm0-8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  "M12 3.5 5 6.2V11c0 4.3 2.9 7.9 7 9.3 4.1-1.4 7-5 7-9.3V6.2L12 3.5Zm-1 11.5 3.5-3.5",
  "M4 7h16v10H4V7Zm3 5h3m5 0h2M8 3v4m8-4v4",
  "M8 11V8a4 4 0 0 1 8 0v3m-9 0h10v9H7v-9Zm5 4v2",
];

/** The four promises that separate Sajilo Damak from a directory. */
export async function TrustRail() {
  const t = await dict();

  return (
    <section className="border-b border-line bg-paper">
      <ul className="container-marketing grid grid-cols-2 gap-x-4 gap-y-5 py-5 md:grid-cols-4 md:gap-6 md:py-7">
        {t.home.trustRail.map((item, index) => (
          <li key={item.title} className="flex items-start gap-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-brick-100 text-brick-600">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.7}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="size-4"
              >
                <path d={ICONS[index] ?? ICONS[0]} />
              </svg>
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-[14px] leading-[19px] font-semibold text-ink">{item.title}</span>
              <span className="text-[13px] leading-[19px] text-ink-2">{item.body}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
