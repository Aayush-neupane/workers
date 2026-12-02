import type { Metadata } from "next";
import Link from "next/link";
import { MarkAlertsRead } from "@/components/alerts/mark-alerts-read";
import { PushOptIn } from "@/components/app/push-opt-in";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { listNotifications } from "@/features/notifications/notifications";
import { en, fill } from "@/i18n/en";
import { getEnv } from "@/lib/env";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Alerts", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const actor = await getActor();
  const notifications = actor ? await listNotifications(actor.userId) : [];
  const unread = notifications.filter((notification) => !notification.readAt).length;
  const pushKey = getEnv().VAPID_PUBLIC_KEY;

  return (
    <div className="container-page flex flex-col gap-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-display-lg text-ink">{en.alerts.heading}</h1>
          {unread > 0 ? (
            <p className="text-body-sm text-ink-2">{fill(en.alerts.unread, { count: unread })}</p>
          ) : null}
        </div>
        {unread > 0 ? <MarkAlertsRead /> : null}
      </div>

      {!actor ? (
        <EmptyState
          title={en.account.signIn}
          body={en.account.signedOut}
          action={{ href: "/signin", label: en.account.signIn }}
        />
      ) : (
        <>
          {pushKey ? (
            <Card className="flex flex-col gap-2">
              <h2 className="font-display text-heading text-ink">{en.alerts.pushTitle}</h2>
              <PushOptIn publicKey={pushKey} />
            </Card>
          ) : null}

          {notifications.length === 0 ? (
            <EmptyState title={en.alerts.heading} body={en.alerts.empty} />
          ) : (
            <ul className="flex flex-col gap-3">
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <Link href={notification.href as never} className="block">
                    <Card className="flex flex-col gap-1">
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="font-display text-heading text-ink">{notification.title}</h2>
                        {notification.readAt ? null : <Badge tone="accent">{en.alerts.new}</Badge>}
                      </div>
                      <p className="text-body-sm text-ink-2">{notification.body}</p>
                      <time className="text-caption text-muted" dateTime={notification.createdAt}>
                        {formatDateTime(new Date(notification.createdAt))}
                      </time>
                    </Card>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
