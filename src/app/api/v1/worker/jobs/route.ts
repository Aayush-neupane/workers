import { requireActor } from "@/features/auth/session";
import { listWorkerJobs } from "@/features/worker/jobs";
import { fail, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    // Read-only: jobs are assigned by the office, so nothing advances here.
    const jobs = await listWorkerJobs(actor.userId);
    if (!jobs.profile) return fail(403, "FORBIDDEN", "Only pros have a job queue.", undefined);

    return ok({
      profile: jobs.profile,
      today: jobs.today,
      upcoming: jobs.upcoming,
      history: jobs.history,
    });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
