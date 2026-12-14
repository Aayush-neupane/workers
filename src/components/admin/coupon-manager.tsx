"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import { formatNpr, paisaToRupees, parseRupeesToPaisa } from "@/lib/money";
import type { CouponView } from "@/features/admin/coupons";
import { formatDateTime } from "@/lib/time";

export function CouponManager({ initial }: { initial: CouponView[] }) {
  const t = useDict();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [amount, setAmount] = useState("");
  const [maxUses, setMaxUses] = useState("100");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maxUsesValue = /^\d+$/.test(maxUses.trim()) ? Number(maxUses.trim()) : null;
  const maxUsesOk = maxUsesValue !== null && maxUsesValue >= 1 && maxUsesValue <= 10000;

  async function create() {
    let amountPaisa: number;
    try {
      amountPaisa = parseRupeesToPaisa(amount);
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : t.admin.couponAmount);
      return;
    }
    if (amountPaisa <= 0 || !maxUsesOk) {
      setError("Check the fields and try again.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await postJson<{ id: string }>("/api/v1/admin/coupons", {
        code: code.trim(),
        amountRupees: paisaToRupees(amountPaisa),
        maxUses: maxUsesValue,
        reason: "Festival coupon issued from the console",
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setCode("");
      setAmount("");
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  async function deactivate(id: string) {
    setBusy(true);
    setError(null);
    const result = await postJson<{ deactivated: boolean }>(`/api/v1/admin/coupons/${id}/deactivate`, {
      reason: "Coupon retired from the console",
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{t.admin.couponCreate}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.couponCode}</span>
            <input
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              maxLength={12}
              placeholder="TIHAR200"
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 font-mono text-body tracking-[0.1em] text-ink"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.couponAmount}</span>
            <input
              value={amount}
              inputMode="decimal"
              onChange={(event) => setAmount(event.target.value)}
              placeholder="200"
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.couponMaxUses}</span>
            <input
              value={maxUses}
              inputMode="numeric"
              onChange={(event) => setMaxUses(event.target.value.replace(/\D/g, ""))}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
            />
          </label>
        </div>
        {error ? (
          <p role="alert" className="text-body-sm text-danger">
            {error}
          </p>
        ) : null}
        <div>
          <Button size="sm" disabled={busy || code.trim().length < 4 || amount.trim().length === 0 || !maxUsesOk} onClick={() => void create()}>
            {t.admin.couponCreateAction}
          </Button>
        </div>
      </Card>

      <Card className="flex flex-col gap-2">
        <h2 className="font-display text-heading text-ink">{t.admin.couponList}</h2>
        {initial.length === 0 ? (
          <p className="text-body-sm text-muted">{t.admin.couponEmpty}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {initial.map((coupon) => (
              <li key={coupon.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="flex min-w-0 flex-col">
                  <span className="font-mono text-body-sm font-semibold tracking-[0.1em] text-ink">
                    {coupon.code}
                  </span>
                  <span className="text-caption text-muted">
                    {formatNpr(coupon.amountPaisa)} · {coupon.used}/{coupon.maxUses} {t.admin.couponUsed}
                    {coupon.expiresAt ? ` · ${formatDateTime(new Date(coupon.expiresAt))}` : ""}
                    {!coupon.active ? ` · ${t.admin.couponOff}` : ""}
                  </span>
                </div>
                {coupon.active ? (
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => void deactivate(coupon.id)}>
                    {t.admin.couponDeactivate}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <p className="text-caption text-muted">{t.admin.couponNote}</p>
      </Card>
    </div>
  );
}
