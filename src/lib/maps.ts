/** Google Maps directions for a Damak address. No geo data is stored —
 * the address text plus the city is enough to route a pro or the office. */
export function directionsUrl(addressText: string): string {
  const query = `${addressText.trim()}, Damak, Jhapa, Nepal`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
