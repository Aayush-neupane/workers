import type { Metadata } from "next";
import Link from "next/link";
import { MarkAlertsRead } from "@/components/alerts/mark-alerts-read";
import { PushOptIn } from "@/components/app/push-opt-in";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { getAdminSettings } from "@/features/admin/settings";
import { listNotifications } from "@/features/notifications/notifications";
import { fill } from "@/i18n/en";
import { dict } from "@/i18n/server";
import { getEnv } from "@/lib/env";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Alerts", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const t = await dict();
  const actor = await getActor();
  const notifications = actor ? await listNotifications(actor.userId) : [];
  const unread = notifications.filter((notification) => !notification.readAt).length;
  const pushKey = (await getAdminSettings()).featureFlags.push
    ? getEnv().VAPID_PUBLIC_KEY
    : undefined;

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={t.portal.customerEyebrow}
        title={t.alerts.heading}
        body={unread > 0 ? fill(t.alerts.unread, { count: unread }) : t.portal.allCaughtUp}
        actions={unread > 0 ? <MarkAlertsRead /> : null}
      />
      <div className="container-page flex max-w-[860px] flex-col gap-6 py-8">

      {!actor ? (
        <EmptyState
          title={t.account.signIn}
          body={t.account.signedOut}
          action={{ href: "/signin", label: t.account.signIn }}
        />
      ) : (
        <>
          {pushKey ? (
            <Card className="flex flex-col gap-2">
              <h2 className="font-display text-heading text-ink">{t.alerts.pushTitle}</h2>
              <PushOptIn publicKey={pushKey} />
            </Card>
          ) : null}

          {notifications.length === 0 ? (
            <EmptyState title={t.alerts.heading} body={t.alerts.empty} />
          ) : (
            <ul className="flex flex-col gap-3">
              {notifications.map((notification) => (
                <li key={notification.id}>
                  <Link href={notification.href as never} className="block">
                    <Card className="flex flex-col gap-1">
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="font-display text-heading text-ink">{notification.title}</h2>
                        {notification.readAt ? null : <Badge tone="accent">{t.alerts.new}</Badge>}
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
    </div>
  );
}
