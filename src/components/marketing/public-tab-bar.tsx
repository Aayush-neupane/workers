import { navigation } from "@/config/brand";
import { dict } from "@/i18n/server";
import { BottomTabBar } from "@/components/app/bottom-tab-bar";

/** Phone-only tab bar for the public site. Desktop keeps the header and footer. */
export async function PublicTabBar() {
  const t = await dict();
  const items = navigation.publicTabs.map((item) => ({
    href: item.href,
    label: t.nav[item.labelKey as keyof typeof t.nav] as string,
    icon: item.icon,
  }));
  return <BottomTabBar items={items} label="Site" />;
}
