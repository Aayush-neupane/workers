import Image from "next/image";
import Link from "next/link";
import { dict } from "@/i18n/server";
import { StoreBadges } from "@/components/marketing/store-badges";

/**
 * Compact, honest launch card: the PWA installs today; native listings are
 * coming. Kept small so it does not compete with the booking path.
 */
export async function AppPromo() {
  const t = await dict();

  return (
    <section className="border-b border-line bg-paper">
      <div className="container-marketing py-10 md:py-14">
        <div className="rounded-[1.6rem] border border-line bg-surface-2/65 p-1.5">
          <div className="grid gap-6 rounded-[1.25rem] border border-line/70 bg-surface p-5 md:grid-cols-[1fr_auto] md:items-center md:gap-10 md:p-8">
          <div className="flex items-start gap-4">
            <Image
              src="/icon-512-v3.png"
              width={512}
              height={512}
              alt=""
              className="size-12 shrink-0 rounded-[14px] shadow-sm md:size-14"
            />
            <div className="flex flex-col gap-1.5">
              <h2 className="max-w-[28ch] text-title leading-[1.15] font-semibold tracking-[-0.03em] text-ink md:text-display-lg">
                {t.home.app.title}
              </h2>
              <p className="max-w-[52ch] text-body-sm leading-[22px] text-ink-2">
                {t.home.app.body}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 md:items-end">
            <StoreBadges t={t} />
            <p className="text-caption text-muted">
              {t.home.app.note}{" "}
              <Link href="/contact" className="font-medium text-brick-600 underline underline-offset-4">
                {t.home.app.updates}
              </Link>
            </p>
          </div>
          </div>
        </div>
      </div>
    </section>
  );
}
