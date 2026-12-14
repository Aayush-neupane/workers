/** CSP violation collector. 204 always; logs the blocked URI for triage. */
export async function POST(request: Request) {
  try {
    const report = await request.json().catch(() => null);
    const uri =
      (report as { "csp-report"?: { "blocked-uri"?: string } } | null)?.["csp-report"]?.[
        "blocked-uri"
      ] ?? "unknown";
    console.log(JSON.stringify({ level: "warn", event: "csp.violation", blocked: String(uri).slice(0, 200) }));
  } catch {
    /* never fail on a violation report */
  }
  return new Response(null, { status: 204 });
}
