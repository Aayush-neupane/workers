import { navigation } from "@/config/brand";
import { en } from "@/i18n/en";
import { BottomTabBar, type BottomTab } from "./bottom-tab-bar";

const items: BottomTab[] = navigation.customer.map((item) => ({
  href: item.href,
  label: en.nav[item.labelKey],
  icon: item.icon,
}));

/** Customer bottom navigation: app-style tabs with a 44px+ target each. */
export function BottomNav() {
  return <BottomTabBar items={items} label="Customer" desktop />;
}
