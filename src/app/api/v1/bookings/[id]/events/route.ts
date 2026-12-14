import { getBookingForViewer } from "@/features/booking/booking";
import { requireActor } from "@/features/auth/session";
import { getPrisma } from "@/lib/db";
import { fail, handleRouteError } from "@/lib/api";
import { isTerminal } from "@/features/booking/state";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const POLL_MS = 3_000;
const MAX_STREAM_MS = 10 * 60_000;
const REAUTH_EVERY_POLLS = 10; // ~30s
const MAX_STREAMS_PER_USER = 3;
const liveStreams = new Map<string, number>();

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

    const openForUser = liveStreams.get(actor.userId) ?? 0;
    if (openForUser >= MAX_STREAMS_PER_USER) {
      return fail(429, "RATE_LIMITED", "Too many live updates. Close a tab and retry.");
    }
    liveStreams.set(actor.userId, openForUser + 1);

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

        const releaseStream = () => {
          const n = (liveStreams.get(actor.userId) ?? 1) - 1;
          if (n <= 0) liveStreams.delete(actor.userId);
          else liveStreams.set(actor.userId, n);
        };

        const close = () => {
          if (closed) return;
          closed = true;
          releaseStream();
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
        let polls = 0;
        timer = setInterval(() => {
          void (async () => {
            if (closed) return;
            polls += 1;
            try {
              // Reauthorize ~every 30s: access revoked mid-stream closes it.
              if (polls % REAUTH_EVERY_POLLS === 0) {
                const still = await getBookingForViewer({
                  bookingId: id,
                  userId: actor.userId,
                  roles: actor.roles,
                });
                if (!still) return close();
              }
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
        if (closed) return;
        closed = true;
        const n = (liveStreams.get(actor.userId) ?? 1) - 1;
        if (n <= 0) liveStreams.delete(actor.userId);
        else liveStreams.set(actor.userId, n);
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
