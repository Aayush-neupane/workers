import { BottomTabBar, type BottomTab } from "@/components/app/bottom-tab-bar";
import { dict } from "@/i18n/server";

const ICONS = ["jobs", "availability", "earnings", "reviews", "profile"] as const;

export async function WorkerNav() {
  const t = await dict();
  const labels = [
    t.worker.navJobs,
    t.worker.navAvailability,
    t.worker.navEarnings,
    t.worker.navReviews,
    t.worker.navProfile,
  ];
  const hrefs = ["/worker/jobs", "/worker/availability", "/worker/earnings", "/worker/reviews", "/worker/profile"];
  const items: BottomTab[] = hrefs.map((href, index) => ({
    href,
    label: labels[index] ?? href,
    icon: ICONS[index] ?? "jobs",
  }));
  return <BottomTabBar items={items} label={t.worker.navLabel} />;
}
