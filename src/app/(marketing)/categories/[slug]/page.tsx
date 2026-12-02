import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ServiceCard } from "@/components/app/service-card";
import { EmptyState } from "@/components/ui/empty-state";
import { CategoryChipRow } from "@/components/ui/category-chip";
import { getCategoryBySlug, listCategories, listServicesByCategory } from "@/features/catalog/catalog";
import { breadcrumbJsonLd, categoryJsonLd } from "@/features/catalog/json-ld";
import { en } from "@/i18n/en";

export const revalidate = 300;

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "Category not found" };

  return {
    title: `${category.name} in Damak`,
    description: category.summary,
    alternates: { canonical: `/categories/${category.slug}` },
  };
}

export default async function CategoryPage({ params }: { params: Params }) {
  const { slug } = await params;
  const [category, categories] = await Promise.all([
    getCategoryBySlug(slug),
    listCategories(),
  ]);
  if (!category) notFound();

  const services = await listServicesByCategory(category.slug);
  const origin = process.env.APP_ORIGIN ?? "http://localhost:3001";

  return (
    <div className="container-page flex flex-col gap-6 py-8 md:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(categoryJsonLd(category, origin)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd(
              [
                { name: en.breadcrumb.home, path: "/" },
                { name: en.breadcrumb.services, path: "/services" },
                { name: category.name, path: `/categories/${category.slug}` },
              ],
              origin,
            ),
          ),
        }}
      />

      <nav aria-label="Breadcrumb" className="text-body-sm text-muted">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link href="/" className="underline underline-offset-4">
              {en.breadcrumb.home}
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href="/services" className="underline underline-offset-4">
              {en.breadcrumb.services}
            </Link>
          </li>
        </ol>
      </nav>

      <header className="flex flex-col gap-2">
        <p className="mono-label">{en.catalog.eyebrow}</p>
        <h1 className="font-display text-display-lg text-ink">{category.name} in Damak</h1>
        <p className="max-w-[52ch] text-body text-ink-2">{category.summary}</p>
      </header>

      <CategoryChipRow categories={categories} activeSlug={category.slug} />

      {services.length === 0 ? (
        <div className="max-w-[38rem]">
          <EmptyState
            title="No services in this category yet"
            body="This category is opening soon. Browse everything else in the meantime."
            action={{ href: "/services", label: en.catalog.browseAll }}
          />
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service) => (
            <li key={service.slug} className="flex">
              <div className="flex w-full">
                <ServiceCard service={service} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
