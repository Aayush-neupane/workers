"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson, deleteJson } from "@/lib/client-api";

function toBytes(value: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index);
  }
  return bytes;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}

export function PushOptIn({ publicKey }: { publicKey: string }) {
  const t = useDict();
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    let cancelled = false;
    void currentSubscription()
      .then((subscription) => {
        if (!cancelled) setSubscribed(Boolean(subscription));
      })
      .catch(() => {
        if (!cancelled) setSubscribed(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function subscribe() {
    setBusy(true);
    setMessage(null);
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        setMessage(t.alerts.pushUnsupported);
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setMessage(t.alerts.pushDenied);
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: toBytes(publicKey),
        }));
      const result = await postJson("/api/v1/push/subscribe", subscription.toJSON());
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setSubscribed(true);
      setMessage(t.alerts.pushDone);
    } catch {
      setMessage(t.alerts.pushUnsupported);
    } finally {
      setBusy(false);
    }
  }

  async function unsubscribe() {
    setBusy(true);
    setMessage(null);
    try {
      const subscription = await currentSubscription();
      const result = await deleteJson("/api/v1/push/subscribe");
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      if (subscription) await subscription.unsubscribe();
      setSubscribed(false);
      setMessage(t.alerts.pushStopped);
    } catch {
      setMessage(t.alerts.pushUnsupported);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-body-sm text-ink-2">{t.alerts.pushBody}</p>
      {message ? (
        <p role="status" className="text-body-sm text-ink-2">
          {message}
        </p>
      ) : null}
      <Button
        size="sm"
        variant={subscribed ? "secondary" : "primary"}
        disabled={busy}
        onClick={() => void (subscribed ? unsubscribe() : subscribe())}
      >
        {subscribed ? t.alerts.pushOff : t.alerts.pushOn}
      </Button>
    </div>
  );
}
