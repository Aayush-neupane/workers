/**
 * Pure onboarding submit gate. Kept free of server imports so the rules can
 * be unit tested and shared by the view and the submit/review paths.
 */
export const REQUIRED_DOCUMENT_KINDS = ["CITIZENSHIP", "PROFILE_PHOTO"] as const;

export type SubmitDocumentLike = {
  kind: string;
  status: string;
  /** Absent on older rows/types; null while an upload ticket is unconfirmed. */
  uploadedAt?: Date | string | null;
};

export function documentCountsAsUploaded(document: SubmitDocumentLike): boolean {
  if (document.status === "REJECTED") return false;
  // uploadedAt present (post-schema): ticket rows stay null until the PUT
  // lands. Absent entirely: fall back to kind present + not rejected.
  return document.uploadedAt === undefined || document.uploadedAt !== null;
}

export function meetsSubmitGate(input: {
  documents: readonly SubmitDocumentLike[];
  payoutMethod: string | null | undefined;
  payoutAccountName: string | null | undefined;
  payoutAccountNo: string | null | undefined;
  availabilityCount: number;
}): boolean {
  const uploadedKinds = new Set(
    input.documents.filter(documentCountsAsUploaded).map((document) => document.kind),
  );
  const documentsOk = REQUIRED_DOCUMENT_KINDS.every((kind) => uploadedKinds.has(kind));
  const payoutOk =
    Boolean(input.payoutMethod) &&
    (input.payoutAccountName?.trim().length ?? 0) >= 2 &&
    Boolean(input.payoutAccountNo?.trim());
  return documentsOk && payoutOk && input.availabilityCount > 0;
}
