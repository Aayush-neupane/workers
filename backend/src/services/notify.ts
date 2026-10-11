import { query } from "../db/pool.js";

/** Single send point for in-app notifications (SMS/push attach here later).
 *  `link` is an app-relative deep link (e.g. /track/<id>, /worker,
 *  /dashboard) — the frontend renders it as the tap target. */
export async function notify(
  client: { query: (t: string, p?: unknown[]) => Promise<unknown> },
  userId: string,
  title: string,
  body: string,
  link = "",
) {
  await client.query(`INSERT INTO notifications(user_id, title, body, link) VALUES ($1, $2, $3, $4)`, [
    userId,
    title,
    body,
    link,
  ]);
}

export async function audit(actorId: string | null, actorRole: string, action: string, detail: string) {
  await query(
    `INSERT INTO audit_log(actor_id, actor_role, action, detail) VALUES ($1, $2, $3, $4)`,
    [actorId, actorRole, action, detail],
  );
}
