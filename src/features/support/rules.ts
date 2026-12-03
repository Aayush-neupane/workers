/** Support attachment keys live under support/<userId>/<ticketId>/<token>.bin. */
export function supportAttachmentPrefix(userId: string, ticketId: string): string {
  return `support/${userId}/${ticketId}/`;
}

export function isSupportAttachmentKeyFor(
  key: string,
  userId: string,
  ticketId: string,
): boolean {
  return key.startsWith(supportAttachmentPrefix(userId, ticketId)) && !key.includes("..");
}
