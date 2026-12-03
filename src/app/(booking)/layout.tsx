import { PwaManager } from "@/components/app/pwa-manager";
import { SiteHeader } from "@/components/app/site-header";

/** Booking routes hide the customer bottom nav so the CTA is never crowded. */
export default function BookingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <PwaManager />
    </>
  );
}
