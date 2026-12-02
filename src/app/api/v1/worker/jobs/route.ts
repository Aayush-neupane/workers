import { requireActor } from "@/features/auth/session";
import { listWorkerJobs, sweepWorkerOffers } from "@/features/worker/jobs";
import { fail, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    const jobs = await listWorkerJobs(actor.userId);
    if (!jobs.profile) return fail(403, "FORBIDDEN", "Only pros have a job queue.", undefined);

    await sweepWorkerOffers(jobs.offers.map((offer) => offer.id));

    return ok({
      profile: jobs.profile,
      offers: jobs.offers,
      today: jobs.today,
      upcoming: jobs.upcoming,
      history: jobs.history,
    });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
