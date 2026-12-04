import { BottomTabBar, type BottomTab } from "@/components/app/bottom-tab-bar";
import { en } from "@/i18n/en";

const items: BottomTab[] = [
  { href: "/worker/jobs", label: en.worker.navJobs, icon: "jobs" },
  { href: "/worker/availability", label: en.worker.navAvailability, icon: "availability" },
  { href: "/worker/earnings", label: en.worker.navEarnings, icon: "earnings" },
  { href: "/worker/reviews", label: en.worker.navReviews, icon: "reviews" },
  { href: "/worker/profile", label: en.worker.navProfile, icon: "profile" },
];

export function WorkerNav() {
  return <BottomTabBar items={items} label={en.worker.navLabel} />;
}
