import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { CouponManager } from "@/components/admin/coupon-manager";
import { pageActor } from "@/features/admin/guard";
import { listCoupons } from "@/features/admin/coupons";
import { dict } from "@/i18n/server";

export const metadata: Metadata = { title: "Coupons", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminCouponsPage() {
  const t = await dict();
  const actor = await pageActor("coupons.manage");
  if (!actor) return <AdminForbidden title={t.admin.couponTitle} />;
  const coupons = await listCoupons();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={t.admin.couponTitle} intro={t.admin.couponIntro} />
      <CouponManager initial={coupons} />
    </div>
  );
}
