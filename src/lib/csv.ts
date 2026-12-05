/** RFC 4180 CSV: quote fields containing a comma, quote or newline. */
export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  return rows
    .map((row) =>
      row
        .map((field) => {
          const raw = String(field);
          // A leading formula character would execute when the export opens in
          // a spreadsheet; prefix it so the cell stays text.
          const text = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
          return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
        })
        .join(","),
    )
    .join("\r\n");
}
