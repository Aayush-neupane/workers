import { PwaManager } from "@/components/app/pwa-manager";
import { SiteHeader } from "@/components/app/site-header";
import { WorkerNav } from "@/components/worker/worker-nav";

export default function WorkerLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main
        id="main"
        className="flex-1 pb-[calc(var(--layout-bottom-nav-height)+env(safe-area-inset-bottom)+1rem)]"
      >
        {children}
      </main>
      <WorkerNav />
      <PwaManager />
    </>
  );
}
