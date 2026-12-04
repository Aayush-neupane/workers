import { navigation } from "@/config/brand";
import { BottomTabBar, type BottomTab } from "@/components/app/bottom-tab-bar";
import { en } from "@/i18n/en";

const items: BottomTab[] = navigation.publicTabs.map((item) => ({
  href: item.href,
  label: en.nav[item.labelKey],
  icon: item.icon,
}));

/** Phone-only tab bar for the public site. Desktop keeps the header and footer. */
export function PublicTabBar() {
  return <BottomTabBar items={items} label="Site" />;
}
