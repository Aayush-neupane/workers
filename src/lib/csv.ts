/** RFC 4180 CSV: quote fields containing a comma, quote or newline. */
export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  return rows
    .map((row) =>
      row
        .map((field) => {
          // True numeric cells (including negatives) stay numeric.
          if (typeof field === "number") return String(field);
          const raw = String(field);
          // A leading formula character executes when the export opens in a
          // spreadsheet; check past any BOM / leading whitespace / control
          // characters so "  =cmd" cannot slip through.
          const first = raw.replace(/^[\uFEFF\s\u0000-\u001F\u007F]+/, "");
          const text = /^[=+\-@]/.test(first) ? `'${raw}` : raw;
          return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
        })
        .join(","),
    )
    .join("\r\n");
}
