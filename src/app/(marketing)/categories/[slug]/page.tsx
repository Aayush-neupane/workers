import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";import { ServiceCard } from "@/components/app/service-card";
import { EmptyState } from "@/components/ui/empty-state";
import { CategoryChipRow } from "@/components/ui/category-chip";
import { categoryPhoto } from "@/config/photos";
import { getCategoryBySlug, listCategories, listServicesByCategory } from "@/features/catalog/catalog";
import { breadcrumbJsonLd, categoryJsonLd, jsonLdHtml } from "@/features/catalog/json-ld";
import { dict } from "@/i18n/server";
import { fill } from "@/i18n/en";
import { getAdminSettings } from "@/features/admin/settings";
import { appOrigin } from "@/lib/api";

export const revalidate = 300;

type Params = Promise<{ slug: string }>;

export async function generateStaticParams() {
  const categories = await listCategories();
  return categories.map((category) => ({ slug: category.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();

  return {
    title: `${category.name} in Damak`,
    description: category.summary,
    alternates: { canonical: `/categories/${category.slug}` },
    openGraph: {
      title: `${category.name} in Damak`,
      description: category.summary,
      url: `/categories/${category.slug}`,
      type: "website",
    },
  };
}

export default async function CategoryPage({ params }: { params: Params }) {
  const t = await dict();
  const { slug } = await params;
  const [category, categories] = await Promise.all([
    getCategoryBySlug(slug),
    listCategories(),
  ]);
  if (!category) notFound();

  const services = await listServicesByCategory(category.slug);
  const settings = await getAdminSettings();
  const origin = appOrigin();

  return (
    <div className="flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(categoryJsonLd(category, origin)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLdHtml(
            breadcrumbJsonLd(
              [
                { name: t.breadcrumb.home, path: "/" },
                { name: t.breadcrumb.services, path: "/services" },
                { name: category.name, path: `/categories/${category.slug}` },
              ],
              origin,
            ),
          ),
        }}
      />

      <section className="border-b border-line bg-brick-100/60">
        <div className="container-page grid gap-6 py-8 md:grid-cols-[minmax(0,1fr)_300px] md:items-center md:py-12">
          <div className="flex flex-col gap-4">
            <nav aria-label="Breadcrumb" className="text-body-sm text-ink-2">
              <ol className="flex flex-wrap items-center gap-2">
                <li>
                  <Link href="/" className="inline-flex min-h-11 items-center px-2 -mx-2 underline underline-offset-4">
                    {t.breadcrumb.home}
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li>
                  <Link href="/services" className="inline-flex min-h-11 items-center px-2 -mx-2 underline underline-offset-4">
                    {t.breadcrumb.services}
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li aria-current="page" className="inline-flex min-h-11 items-center px-2 -mx-2 text-ink">
                  {category.name}
                </li>
              </ol>
            </nav>
            <header className="flex flex-col gap-2">
              <h1 className="display-xl font-semibold text-ink">
                {fill(t.catalog.categoryInCity, { name: category.name, city: settings.city.name })}
              </h1>
              <p className="max-w-[52ch] text-body text-ink-2">{category.summary}</p>
            </header>
          </div>
          <div className="relative aspect-[16/10] overflow-hidden rounded-card md:aspect-[4/3]">
            <Image
              src={categoryPhoto(category.slug)}
              alt={category.name}
              fill
              priority
              sizes="(max-width: 767px) 100vw, 300px"
              className="object-cover"
            />
          </div>
        </div>
      </section>

      <div className="container-page flex flex-col gap-5 py-8 md:py-12">
        <CategoryChipRow categories={categories} activeSlug={category.slug} />

        {services.length === 0 ? (
          <div className="max-w-[38rem]">
            <EmptyState
              title={t.catalog.emptyTitle}
              body={t.catalog.emptyBody}
              action={{ href: "/services", label: t.catalog.browseAll }}
            />
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service, index) => (
              <li key={service.slug} className="flex">
                <ServiceCard service={service} priority={index === 0} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
