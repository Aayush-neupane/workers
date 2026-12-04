import { EmptyState } from "@/components/ui/empty-state";
import { dict } from "@/i18n/server";

/** Shown inside the office shell when a role lacks a page permission. */
export async function AdminForbidden({ title }: { title: string }) {
  const t = await dict();
  return (
    <div className="flex max-w-[42rem] flex-col gap-5 py-8">
      <h1 className="font-display text-display-lg text-ink">{title}</h1>
      <EmptyState
        title={t.admin.forbiddenTitle}
        body={t.admin.forbiddenBody}
        action={{ href: "/signin?next=/admin", label: t.account.signIn }}
      />
    </div>
  );
}
