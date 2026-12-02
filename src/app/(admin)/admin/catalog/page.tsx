import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { CategoryForm } from "@/components/admin/category-form";
import { ServiceForm } from "@/components/admin/service-form";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageActor } from "@/features/admin/guard";
import { listAdminCatalog } from "@/features/admin/catalog";
import { can } from "@/features/admin/permissions";
import { en } from "@/i18n/en";
import { formatNpr } from "@/lib/money";

export const metadata: Metadata = { title: "Catalog", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminCatalogPage() {
  const actor = await pageActor("catalog.view");
  if (!actor) return <AdminForbidden title={en.admin.catalogTitle} />;

  const { categories, services } = await listAdminCatalog();
  const canEdit = can(actor.roles, "catalog.edit");
  const categoryOptions = categories.map((category) => ({ id: category.id, name: category.name }));

  return (
    <div className="flex flex-col gap-8">
      <AdminPageHeader title={en.admin.catalogTitle} intro={en.admin.catalogIntro} />

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-title text-ink">{en.admin.categories}</h2>
        </div>

        {categories.length === 0 ? (
          <EmptyState title={en.admin.categories} body={en.admin.catalogIntro} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {categories.map((category) => (
              <Card key={category.id} className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <h3 className="font-display text-heading text-ink">{category.name}</h3>
                    <p className="mono-label">{category.slug}</p>
                  </div>
                  <Badge tone={category.isActive ? "success" : "neutral"}>
                    {category.isActive ? en.admin.active : en.admin.inactive}
                  </Badge>
                </div>
                <p className="text-body-sm text-ink-2">{category.summary}</p>
                <p className="text-caption text-muted">
                  {category.services} services
                  {category.commissionBps !== null ? ` · ${category.commissionBps / 100}%` : ""}
                </p>
                {canEdit ? (
                  <details>
                    <summary className="flex min-h-11 cursor-pointer items-center text-body-sm text-ink underline underline-offset-4">
                      {en.admin.edit}
                    </summary>
                    <div className="pt-3">
                      <CategoryForm
                        category={{
                          id: category.id,
                          name: category.name,
                          nameNe: category.nameNe,
                          summary: category.summary,
                          commissionBps: category.commissionBps,
                          sortOrder: category.sortOrder,
                          isActive: category.isActive,
                        }}
                      />
                    </div>
                  </details>
                ) : null}
              </Card>
            ))}
          </div>
        )}

        {canEdit ? (
          <details className="rounded-card border border-line bg-surface p-4">
            <summary className="flex min-h-11 cursor-pointer items-center font-display text-heading text-ink">
              {en.admin.newCategory}
            </summary>
            <div className="pt-3">
              <CategoryForm />
            </div>
          </details>
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-title text-ink">{en.admin.services}</h2>

        {services.length === 0 ? (
          <EmptyState title={en.admin.services} body={en.admin.catalogIntro} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {services.map((service) => (
              <Card key={service.id} className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <h3 className="font-display text-heading text-ink">{service.name}</h3>
                    <p className="mono-label">{service.slug}</p>
                  </div>
                  <Badge tone={service.isActive ? "success" : "neutral"}>
                    {service.isActive ? en.admin.active : en.admin.inactive}
                  </Badge>
                </div>
                <p className="text-body-sm text-ink-2">{service.summary}</p>
                <p className="text-caption text-muted">
                  {service.categoryName} · {formatNpr(service.basePricePaisa)} · {service.durationMinutes} min
                </p>
                {canEdit ? (
                  <details>
                    <summary className="flex min-h-11 cursor-pointer items-center text-body-sm text-ink underline underline-offset-4">
                      {en.admin.edit}
                    </summary>
                    <div className="pt-3">
                      <ServiceForm service={service} categories={categoryOptions} />
                    </div>
                  </details>
                ) : null}
              </Card>
            ))}
          </div>
        )}

        {canEdit ? (
          <details className="rounded-card border border-line bg-surface p-4">
            <summary className="flex min-h-11 cursor-pointer items-center font-display text-heading text-ink">
              {en.admin.newService}
            </summary>
            <div className="pt-3">
              <ServiceForm categories={categoryOptions} />
            </div>
          </details>
        ) : null}
      </section>
    </div>
  );
}
