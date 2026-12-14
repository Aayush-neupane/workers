import Image from "next/image";
import Link from "next/link";

/** Shared public-page header: pale wash, breadcrumb, big title and one photo. */
export function PageHero({
  title,
  intro,
  image,
  imageAlt = "",
  crumbs,
  children,
}: {
  title: string;
  intro: string;
  image?: string;
  imageAlt?: string;
  crumbs?: { name: string; path: string }[];
  children?: React.ReactNode;
}) {
  return (
    <section className="border-b border-line bg-brick-100/60">
      <div
        className={`container-page grid gap-6 py-10 md:py-14 ${
          image ? "md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:items-center md:gap-10" : ""
        }`}
      >
        <div className="flex flex-col gap-4">
          {crumbs ? (
            <nav aria-label="Breadcrumb" className="text-body-sm text-ink-2">
              <ol className="flex flex-wrap items-center gap-2">
                {crumbs.map((crumb, index) => (
                  <li key={crumb.path} className="flex items-center gap-2">
                    {index < crumbs.length - 1 ? (
                      <>
                        <Link href={crumb.path as never} className="inline-flex min-h-11 items-center px-2 -mx-2 underline underline-offset-4">
                          {crumb.name}
                        </Link>
                        <span aria-hidden="true">/</span>
                      </>
                    ) : (
                      <span aria-current="page">{crumb.name}</span>
                    )}
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}

          <div className="flex flex-col gap-2">
            <h1 className="max-w-[20ch] text-display-xl leading-[1.08] font-semibold tracking-[-0.035em] text-ink md:text-display-xl md:leading-[1.05]">
              {title}
            </h1>
            <p className="max-w-[54ch] text-body leading-[24px] text-ink-2 md:text-heading md:leading-[26px]">
              {intro}
            </p>
          </div>

          {children}
        </div>

        {image ? (
          <div className="relative aspect-[16/11] overflow-hidden rounded-card md:aspect-[4/3]">
            <Image
              src={image}
              alt={imageAlt}
              fill
              priority
              sizes="(max-width: 767px) 100vw, 480px"
              className="object-cover"
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
