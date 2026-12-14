import type { ReactNode } from "react";

export function Table({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="hidden overflow-x-auto rounded-sheet border border-line/85 bg-surface shadow-[0_1px_0_rgb(255_255_255/0.7)_inset,0_18px_44px_-42px_rgb(11_31_22/0.5)] md:block">
      <table aria-label={label} className="w-full min-w-[44rem] border-collapse text-left">
        {children}
      </table>
    </div>
  );
}

export function Th({ children, right = false }: { children: ReactNode; right?: boolean }) {
  return (
    <th
      scope="col"
      className={`border-b border-line bg-surface-2/70 px-4 py-3 font-mono text-caption font-medium tracking-[0.08em] text-muted uppercase ${
        right ? "text-right" : ""
      }`}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  mono = false,
  right = false,
}: {
  children: ReactNode;
  mono?: boolean;
  right?: boolean;
}) {
  return (
    <td
      className={`border-b border-line px-4 py-3 align-top text-body-sm text-ink-2 ${mono ? "font-mono tabular" : ""} ${
        right ? "text-right" : ""
      }`}
    >
      {children}
    </td>
  );
}
