import { SiteFooter } from "@/components/app/site-footer";
import { SiteHeader } from "@/components/app/site-header";
import { PublicTabBar } from "@/components/marketing/public-tab-bar";
import { StickySearch } from "@/components/marketing/sticky-search";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader sticky={false} withServicesMenu />
      <StickySearch />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
      <PublicTabBar />
    </>
  );
}
