import { z } from "zod";

/** A customer asks the office to open a company account for their team. */
export const companyRequestSchema = z.object({
  name: z.string().trim().min(2, "Name the company.").max(120),
  panVat: z.string().trim().max(20).optional(),
  billingMode: z.enum(["CASH", "MONTHLY"]).default("CASH"),
  addressText: z.string().trim().max(200).default(""),
});

export type CompanyRequestInput = z.infer<typeof companyRequestSchema>;
