import { navigation } from "@/config/brand";
import { dict } from "@/i18n/server";
import { BottomTabBar } from "./bottom-tab-bar";

/** Customer bottom navigation: app-style tabs with a 44px+ target each. */
export async function BottomNav() {
  const t = await dict();
  const items = navigation.customer.map((item) => ({
    href: item.href,
    label: t.nav[item.labelKey as keyof typeof t.nav] as string,
    icon: item.icon,
  }));
  return <BottomTabBar items={items} label="Customer" />;
}
