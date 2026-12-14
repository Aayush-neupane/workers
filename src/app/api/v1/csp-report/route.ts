import { z } from "zod";
import { clientIp, requestIdOf } from "@/lib/api";
import { createLogger } from "@/lib/logger";
import { limiter } from "@/lib/rate-limit";

const MAX_BODY_BYTES = 16 * 1024;

// Strict allowlist: only triage fields survive; URIs lose their query string.
const cspReportSchema = z
  .object({
    "csp-report": z
      .object({
        "document-uri": z.string().max(500).optional(),
        "blocked-uri": z.string().max(500).optional(),
        "effective-directive": z.string().max(100).optional(),
        "status-code": z.number().int().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

function stripQuery(uri: string | undefined): string {
  if (!uri) return "unknown";
  return uri.split("?")[0]?.slice(0, 200) ?? "unknown";
}

async function readCappedText(request: Request): Promise<string | null> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks.map((c) => Buffer.from(c))));
}

/** CSP violation collector. 204 always; logs allowlisted fields for triage. */
export async function POST(request: Request) {
  try {
    const ip = clientIp(request) ?? "unknown";
    if (!limiter.check(`csp:${ip}`, 30, 60_000).allowed) {
      return new Response(null, { status: 204 });
    }
    const raw = await readCappedText(request);
    if (!raw) return new Response(null, { status: 204 });
    const parsed = cspReportSchema.safeParse(JSON.parse(raw) as unknown);
    const report = parsed.success ? parsed.data["csp-report"] : undefined;
    createLogger(requestIdOf(request)).warn("csp.violation", {
      documentUri: stripQuery(report?.["document-uri"]),
      blockedUri: stripQuery(report?.["blocked-uri"]),
      effectiveDirective: report?.["effective-directive"]?.slice(0, 100) ?? "unknown",
      statusCode: report?.["status-code"] ?? null,
    });
  } catch {
    /* never fail on a violation report */
  }
  return new Response(null, { status: 204 });
}
