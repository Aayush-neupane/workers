/**
 * Money is always integer paisa. Display is NPR with no decimals for whole
 * rupees. Never parse a formatted string back into money.
 */

export function formatNpr(paisa: number): string {
  if (!Number.isSafeInteger(paisa)) {
    throw new Error(`Money must be safe integer paisa, received ${String(paisa)}`);
  }

  const negative = paisa < 0;
  const absolute = Math.abs(paisa);
  const rupees = Math.floor(absolute / 100);
  const remainder = absolute % 100;

  const grouped = String(rupees).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const decimals = remainder === 0 ? "" : `.${String(remainder).padStart(2, "0")}`;

  return `${negative ? "−" : ""}Rs ${grouped}${decimals}`;
}

/** Office input in rupees ("1,200.50", "-50" for adjustments) to integer paisa. No float math. */
export function parseRupeesToPaisa(input: string): number {
  const clean = input.trim().replaceAll(",", "");
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(clean);
  if (!match) throw new Error("Enter an amount in rupees, like 1200 or 1200.50.");

  const [, sign, rupees, paisa = ""] = match;
  const magnitude = Number(rupees) * 100 + Number(paisa.padEnd(2, "0"));
  if (!Number.isSafeInteger(magnitude)) throw new Error("That amount is too large.");
  return sign === "-" && magnitude !== 0 ? -magnitude : magnitude;
}

/** Integer paisa to a plain rupee string for a form field. */
export function paisaToRupees(paisa: number): string {
  if (!Number.isSafeInteger(paisa)) throw new Error(`Money must be safe integer paisa, received ${String(paisa)}`);
  const sign = paisa < 0 ? "-" : "";
  const absolute = Math.abs(paisa);
  const rupees = Math.floor(absolute / 100);
  const remainder = absolute % 100;
  return remainder === 0 ? `${sign}${rupees}` : `${sign}${rupees}.${String(remainder).padStart(2, "0")}`;
}

export type PriceModel = "FIXED" | "STARTING" | "HOURLY" | "INSPECTION_QUOTE" | "CUSTOM_QUOTE";

/**
 * How a base price is shown before booking. Fixed prices are exact; starting
 * and hourly prices are not the final bill, so the label says so.
 */
export function priceLabel(pricingModel: PriceModel, basePricePaisa: number): string {
  switch (pricingModel) {
    case "FIXED":
      return formatNpr(basePricePaisa);
    case "STARTING":
      return `From ${formatNpr(basePricePaisa)}`;
    case "HOURLY":
      return `${formatNpr(basePricePaisa)} / hour`;
    case "INSPECTION_QUOTE":
    case "CUSTOM_QUOTE":
      return "Quote after inspection";
    default:
      return formatNpr(basePricePaisa);
  }
}

/** "90 min", "3 hr", "4 hr 30 min" — used on cards and detail pages. */
export function formatDuration(minutes: number): string {
  if (!Number.isInteger(minutes) || minutes <= 0) {
    throw new Error(`Duration must be a positive integer, received ${String(minutes)}`);
  }
  if (minutes < 60) return `${minutes} min`;

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}
