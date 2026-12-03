/**
 * One stroke icon per category, drawn inline so no icon package or network
 * request is needed. Unknown slugs fall back to a plain dot.
 */
const PATHS: Record<string, string> = {
  electrical: "M13 3 5 13h5l-1 8 8-10h-5l1-8Z",
  plumbing: "M12 3.5c3.2 3.6 5.5 6.6 5.5 9a5.5 5.5 0 0 1-11 0c0-2.4 2.3-5.4 5.5-9Z",
  cleaning:
    "M12 3v5M12 16v5M3 12h5M16 12h5M6.3 6.3l3.5 3.5M14.2 14.2l3.5 3.5M17.7 6.3l-3.5 3.5M9.8 14.2l-3.5 3.5",
  appliance: "M9 3v6M15 3v6M6.5 9h11v3.5a5.5 5.5 0 0 1-11 0V9ZM12 18v3",
  painting: "M4 4h9v4H4zM13 6h4a2 2 0 0 1 2 2v2h-6M14 10v3M11.5 13h5v7h-5z",
  carpentry: "M14.5 3a5 5 0 0 0-4.9 6.2L3 15.8 8.2 21l6.6-6.6A5 5 0 0 0 21 9.5L17.5 13 15 10.5 18.5 7A5 5 0 0 0 14.5 3Z",
};

export function CategoryIcon({ slug }: { slug: string }) {
  const path = PATHS[slug];

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-6"
    >
      {path ? <path d={path} /> : <circle cx="12" cy="12" r="6" />}
    </svg>
  );
}
