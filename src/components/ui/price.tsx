import { formatNpr, priceLabel, type PriceModel } from "@/lib/money";

export function Price({
  paisa,
  pricingModel,
  size = "md",
  className = "",
}: {
  paisa: number;
  pricingModel?: PriceModel;
  size?: "md" | "lg";
  className?: string;
}) {
  const label = pricingModel ? priceLabel(pricingModel, paisa) : formatNpr(paisa);
  const scale =
    size === "lg"
      ? "text-[var(--type-price-lg-size)] leading-[var(--type-price-lg-line)]"
      : "text-[var(--type-price-size)] leading-[var(--type-price-line)]";

  return <span className={`font-semibold tabular text-ink ${scale} ${className}`}>{label}</span>;
}
