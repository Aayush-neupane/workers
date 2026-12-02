import { SiteHeader } from "@/components/app/site-header";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1 pb-8">
        {children}
      </main>
    </>
  );
}
