import { EmptyState } from "@/components/ui/empty-state";
import { en } from "@/i18n/en";

/** Shown inside the office shell when a role lacks a page permission. */
export function AdminForbidden({ title }: { title: string }) {
  return (
    <div className="flex max-w-[42rem] flex-col gap-5 py-8">
      <h1 className="font-display text-display-lg text-ink">{title}</h1>
      <EmptyState
        title={en.admin.forbiddenTitle}
        body={en.admin.forbiddenBody}
        action={{ href: "/signin?next=/admin", label: en.account.signIn }}
      />
    </div>
  );
}
