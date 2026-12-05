/** Google Maps directions for an in-area address. No geo data is stored —
 * the address text plus the city is enough to route a pro or the office. */
export function directionsUrl(addressText: string, cityName = "Damak"): string {
  const query = `${addressText.trim()}, ${cityName}, Nepal`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
