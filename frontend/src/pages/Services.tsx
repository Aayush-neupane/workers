import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Star, WifiOff } from "lucide-react";
import { Badge, Card, EmptyState, PageHero, Price, TextField, Select } from "../components/ui";
import { api } from "../lib/api";
import type { Category, Service } from "../lib/types";

function toneForCategory(slug: string | null | undefined): "info" | "success" | "warning" | "error" {
  if (!slug) return "info";
  if (/clean|paint|repair/.test(slug)) return "success";
  if (/electric|plumb|appliance/.test(slug)) return "warning";
  if (/emergency/.test(slug)) return "error";
  const hues = ["info", "success", "warning"] as const;
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % hues.length;
  return hues[h];
}

export default function Services() {
  const [params, setParams] = useSearchParams();
  const [cats, setCats] = useState<Category[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const urlQ = params.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  const [debouncedQ, setDebouncedQ] = useState(urlQ);
  const category = params.get("category") ?? "";
  const [sort, setSort] = useState("popular");
  const [loadError, setLoadError] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    api<{ categories: Category[] }>("/api/categories").then((d) => setCats(d.categories)).catch(() => setLoadError(true));
  }, []);

  // Debounce search so we don't fetch on every keystroke.
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQ(q), 300);
    return () => window.clearTimeout(t);
  }, [q]);

  // Follow external ?q= changes (e.g. hero search) while staying mounted.
  // Local typing sets both q and the URL together, so only adopt the URL
  // value when it actually diverges (external navigation).
  useEffect(() => {
    setQ((prev) => (prev !== urlQ ? urlQ : prev));
  }, [urlQ]);

  useEffect(() => {
    const ctrl = new AbortController();
    const qs = new URLSearchParams({ sort });
    if (debouncedQ) qs.set("q", debouncedQ);
    if (category) qs.set("category", category);
    api<{ services: Service[] }>(`/api/services?${qs}`, { signal: ctrl.signal }).then((d) => { setServices(d.services); setLoadError(false); setLoaded(true); }).catch((e) => {
      if (e instanceof Error && (e.name === "AbortError" || /abort/i.test(e.message))) return;
      setLoadError(true); setLoaded(true);
    });
    return () => ctrl.abort();
  }, [debouncedQ, category, sort]);

  return (
    <div className="fade-up">
      <PageHero eyebrow="Damak only" title="Services" body="Every listing is configured and priced by our team. Estimates are marked; confirmed prices are agreed before work closes." />
      <div className="wrap py-8">
        {loadError && (
          <p role="alert" className="mb-4 flex items-center gap-2 rounded-md bg-error-container p-3.5 text-sm font-medium text-error">
            <WifiOff size={16} aria-hidden="true" />
            Couldn't reach the server — is the API running on :4001 with the database migrated and seeded?
          </p>
        )}
        <div className="flex flex-col gap-3 md:flex-row md:flex-wrap">
          <TextField value={q} onChange={(e) => { const v = e.target.value; setQ(v); setParams((prev) => { const next = new URLSearchParams(prev); if (v) next.set("q", v); else next.delete("q"); return next; }); }} placeholder="Search services…" aria-label="Search services" className="md:min-w-0 md:flex-1" />
          <div className="flex min-w-0 flex-wrap gap-3">
            <Select value={category} onChange={(e) => setParams((prev) => { const next = new URLSearchParams(prev); if (e.target.value) next.set("category", e.target.value); else next.delete("category"); return next; })} aria-label="Category">
              <option value="">All categories</option>
              {cats.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
            </Select>
            <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
              <option value="popular">Popular</option>
              <option value="price-asc">Price: low first</option>
              <option value="price-desc">Price: high first</option>
              <option value="rating">Top rated</option>
            </Select>
          </div>
        </div>
        {!loaded ? (
          <div role="status" aria-label="Loading services" className="mt-6 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton h-44 rounded-lg border border-outline/60" aria-hidden="true" />
            ))}
            <span className="sr-only">Loading services…</span>
          </div>
        ) : services.length === 0 ? (
          <div className="mt-6"><EmptyState title="No services found" body="Try a different search — or request a quote for unusual jobs." /></div>
        ) : (
          <div className="mt-6 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => (
              <Link key={s.id} to={`/services/${s.id}`} className="group rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                <Card className="h-full p-5 transition hover:border-pine-800">
                  <div className="flex items-center justify-between">
                    <Badge tone={toneForCategory(s.category_slug)}>{s.category_name}</Badge>
                    {s.rating > 0 && <span className="inline-flex items-center gap-1 text-xs font-bold"><Star size={13} aria-hidden="true" /> {s.rating.toFixed(1)} · {s.jobs_done} jobs</span>}
                  </div>
                  <p className="mt-2 font-bold">{s.name}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-on-surface-variant">{s.description}</p>
                  <p className="mt-3">
                    {s.pricing_model === "custom-quote" || s.pricing_model === "inspection-quote"
                      ? <span className="text-sm font-bold text-pine-800">Custom quote</span>
                      : <Price paisa={s.base_price_paisa} />}
                  </p>
                  <span className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-md border border-outline bg-white px-4 py-2.5 text-sm font-bold transition group-hover:border-pine-800">View &amp; book</span>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
