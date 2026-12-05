import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/app/site-footer";
import { OfficePreviewBar } from "@/components/app/office-preview-bar";
import { SiteHeader } from "@/components/app/site-header";
import { PublicTabBar } from "@/components/marketing/public-tab-bar";
import { StickySearch } from "@/components/marketing/sticky-search";
import { getActor } from "@/features/auth/session";
import { isOfficeRoles, PREVIEW_COOKIE } from "@/features/auth/cookies";

/**
 * Office accounts live in the console. "View site" sets a preview cookie for a
 * deliberate visit to the public pages. This check runs server-side, so it does
 * not depend on a readable hint cookie from sign-in.
 */
export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const [actor, jar] = await Promise.all([getActor(), cookies()]);
  const previewing = jar.get(PREVIEW_COOKIE)?.value === "1";
  if (actor && isOfficeRoles(actor.roles) && !previewing) redirect("/admin");

  return (
    <>
      <SiteHeader sticky={false} withServicesMenu />
      <StickySearch />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
      <PublicTabBar />
      <OfficePreviewBar previewing={previewing} />
    </>
  );
}
