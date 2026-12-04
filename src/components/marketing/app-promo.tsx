import Image from "next/image";
import Link from "next/link";
import { en } from "@/i18n/en";

function StoreBadge({ store }: { store: "apple" | "google" }) {
  const label = store === "apple" ? en.home.app.appStore : en.home.app.googlePlay;

  return (
    <span className="inline-flex min-h-12 items-center gap-3 rounded-card border border-white/15 bg-white/5 px-4">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="size-5 text-white"
      >
        <path d="M12 4v10m0 0 4-4m-4 4-4-4M5 20h14" />
      </svg>
      <span className="flex flex-col">
        <span className="text-[10px] font-medium tracking-[0.08em] text-white/55 uppercase">
          {en.home.app.comingSoon}
        </span>
        <span className="text-[14px] font-semibold text-white">{label}</span>
      </span>
    </span>
  );
}

/**
 * Honest launch teaser: the app does not exist yet, so the badges are
 * informational and the only action is the launch-update contact page.
 */
export function AppPromo() {
  return (
    <section className="section-lazy border-b border-line bg-brand-900 text-white">
      <div className="container-marketing grid gap-10 py-12 md:grid-cols-[1fr_auto] md:items-center md:gap-16 md:py-16">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Image
              src="/icon-512-v2.png"
              width={512}
              height={512}
              alt=""
              className="size-11 rounded-[13px] md:hidden"
            />
            <p className="mono-label text-brick-300">{en.home.app.eyebrow}</p>
          </div>
          <h2 className="max-w-[18ch] text-[30px] leading-[1.1] font-semibold tracking-[-0.03em] text-white md:text-[42px]">
            {en.home.app.title}
          </h2>
          <p className="max-w-[48ch] text-[15px] leading-[23px] text-white/75">
            {en.home.app.body}
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <StoreBadge store="apple" />
            <StoreBadge store="google" />
          </div>
          <p className="text-[13px] text-white/60">
            {en.home.app.note}{" "}
            <Link
              href="/contact"
              className="font-medium text-brick-300 underline underline-offset-4"
            >
              {en.home.app.updates}
            </Link>
          </p>
        </div>

        <div className="hidden md:flex md:flex-col md:items-center md:gap-4">
          <div className="rounded-[34px] border border-white/10 bg-white/5 p-3">
            <Image
              src="/icon-512-v2.png"
              width={512}
              height={512}
              alt=""
              className="size-36 rounded-[26px]"
            />
          </div>
          <span className="rounded-pill border border-white/15 px-3 py-1 text-[11px] font-medium text-white/70">
            {en.home.app.comingSoon}
          </span>
        </div>
      </div>
    </section>
  );
}
