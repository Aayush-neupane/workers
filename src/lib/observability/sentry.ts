import { createLogger } from "@/lib/logger";

/**
 * Error reporting stub. Sentry is wired in M6; until then errors go to the
 * structured log with a request id and no PII. Keeping this seam means the
 * call sites do not change when the dependency lands.
 */
export function captureException(error: unknown, context: Record<string, unknown> = {}): void {
  const logger = createLogger(
    typeof context.requestId === "string" ? context.requestId : undefined,
  );
  logger.error("exception", {
    ...context,
    error: error instanceof Error ? error : new Error(String(error)),
  });
}
