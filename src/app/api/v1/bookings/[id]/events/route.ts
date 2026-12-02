import { getBookingForViewer } from "@/features/booking/booking";
import { requireActor } from "@/features/auth/session";
import { getPrisma } from "@/lib/db";
import { fail, handleRouteError } from "@/lib/api";
import { isTerminal } from "@/features/booking/state";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const POLL_MS = 3_000;
const MAX_STREAM_MS = 10 * 60_000;

/**
 * Server-sent events for the track page. Authorised before the stream opens;
 * the client falls back to polling every 15s if this connection fails.
 */
export async function GET(request: Request, { params }: Params) {
  try {
    const actor = await requireActor(request);
    const { id } = await params;

    const found = await getBookingForViewer({ bookingId: id, userId: actor.userId, roles: actor.roles });
    if (!found) return fail(404, "NOT_FOUND", "That booking does not exist.");

    const encoder = new TextEncoder();
    const prisma = getPrisma();
    let timer: ReturnType<typeof setInterval> | undefined;
    let closed = false;

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (status: string, updatedAt: string) => {
          controller.enqueue(
            encoder.encode(`event: status\ndata: ${JSON.stringify({ status, updatedAt })}\n\n`),
          );
        };

        controller.enqueue(encoder.encode("retry: 15000\n\n"));
        send(found.booking.status, found.booking.createdAt);

        const close = () => {
          if (closed) return;
          closed = true;
          if (timer) clearInterval(timer);
          try {
            controller.close();
          } catch {
            // Already closed by the client.
          }
        };

        request.signal.addEventListener("abort", close);

        if (isTerminal(found.booking.status)) {
          close();
          return;
        }

        const startedAt = Date.now();
        timer = setInterval(() => {
          void (async () => {
            if (closed) return;
            try {
              const row = await prisma.booking.findUnique({
                where: { id },
                select: { status: true, updatedAt: true },
              });
              if (!row) return close();
              send(row.status, row.updatedAt.toISOString());
              if (isTerminal(row.status) || Date.now() - startedAt > MAX_STREAM_MS) close();
            } catch {
              close();
            }
          })();
        }, POLL_MS);
      },
      cancel() {
        closed = true;
        if (timer) clearInterval(timer);
      },
    });

    return new Response(stream, {
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-store, no-transform",
        connection: "keep-alive",
        "x-accel-buffering": "no",
      },
    });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
