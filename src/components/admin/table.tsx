import type { ReactNode } from "react";

export function Table({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="hidden overflow-x-auto rounded-card border border-line bg-surface md:block">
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
      className={`border-b border-line bg-surface-2 px-4 py-3 text-caption font-medium text-muted ${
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
