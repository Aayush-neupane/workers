import "server-only";
import { getActor, type Actor } from "@/features/auth/session";
import { can, type Permission } from "./permissions";

/** Server-page guard. Null means show the forbidden panel. */
export async function pageActor(permission: Permission): Promise<Actor | null> {
  const actor = await getActor();
  if (!actor || !can(actor.roles, permission)) return null;
  return actor;
}
