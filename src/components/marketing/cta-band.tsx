import Image from "next/image";
import Link from "next/link";
import { Reveal } from "@/components/marketing/reveal";
import { photos } from "@/config/photos";

/**
 * Closing call to action: one photo, one action. The same band is used on
 * every public page so the end of the page always feels the same.
 */
export function CtaBand({
  title,
  body,
  href,
  label,
  image = photos.closing,
}: {
  title: string;
  body: string;
  href: string;
  label: string;
  image?: string;
}) {
  return (
    <section className="relative overflow-hidden bg-brand-900">
      <Image
        src={image}
        alt=""
        fill
        sizes="100vw"
        className="object-cover object-center"
      />
      <div aria-hidden="true" className="absolute inset-0 bg-brand-900/60" />
      <Reveal className="relative mx-auto flex w-full max-w-[1000px] flex-col gap-6 px-4 py-16 md:flex-row md:items-end md:justify-between md:gap-10 md:px-6 md:py-24">
        <div className="flex flex-col gap-3">
          <h2 className="max-w-[18ch] text-display-xl leading-[1.1] font-semibold tracking-[-0.03em] text-white md:text-display-xl">
            {title}
          </h2>
          <p className="max-w-[52ch] text-body-sm leading-[23px] text-white/80 md:text-body">
            {body}
          </p>
        </div>
        <Link
          href={href as never}
          prefetch={false}
          className="press group inline-flex min-h-12 w-fit shrink-0 items-center justify-center gap-3 rounded-pill bg-white py-1.5 pr-1.5 pl-6 text-body-sm font-semibold text-brand-900 transition-colors hover:bg-brick-100"
        >
          {label}
          <span className="flex size-9 items-center justify-center rounded-full bg-brand-900/10 text-brand-900 transition-transform duration-[var(--motion-fast)] group-hover:translate-x-0.5">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="size-4"
            >
              <path d="M4 12h15m0 0-5-5m5 5-5 5" />
            </svg>
          </span>
        </Link>
      </Reveal>
    </section>
  );
}
