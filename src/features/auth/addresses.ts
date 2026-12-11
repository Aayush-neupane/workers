import "server-only";
import type { Address } from "@prisma/client";
import type { AddressInput } from "@/contracts/auth";
import { getAdminSettings } from "@/features/admin/settings";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { normalizePhone } from "./phone";

/** Historic Damak wards. New code reads the list from settings instead. */
export const DAMAK_WARDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export type AddressView = {
  id: string;
  label: string;
  contactName: string;
  contactPhone: string;
  ward: number;
  street: string;
  landmark: string | null;
  isDefault: boolean;
};

function toView(address: Address): AddressView {
  return {
    id: address.id,
    label: address.label,
    contactName: address.contactName,
    contactPhone: address.contactPhone,
    ward: address.ward,
    street: address.street,
    landmark: address.landmark,
    isDefault: address.isDefault,
  };
}

export async function listAddresses(userId: string): Promise<AddressView[]> {
  const rows = await getPrisma().address.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
  return rows.map(toView);
}

/**
 * Ward validation is enforced here as well as in the API contract, against
 * the wards in settings — never a hardcoded city list. A second city is a
 * settings + seed change, not a code change.
 */
export async function assertServiceableWard(ward: number): Promise<void> {
  const { city, wards } = await getAdminSettings();
  if (!wards.includes(ward)) {
    throw new AppError("VALIDATION", `Outside our service area. ${city.name} wards are ${wards.join(", ")}.`, 422, {
      ward: [`${city.name} wards are ${wards.join(", ")}.`],
    });
  }
}

export async function createAddress(userId: string, input: AddressInput): Promise<AddressView> {
  await assertServiceableWard(input.ward);
  const contactPhone = normalizePhone(input.contactPhone);
  if (!contactPhone) {
    throw new AppError("VALIDATION", "Enter a 10-digit Nepali mobile number.", 422, {
      contactPhone: ["Enter a 10-digit Nepali mobile number."],
    });
  }
  const prisma = getPrisma();

  const count = await prisma.address.count({ where: { userId } });
  const shouldDefault = input.isDefault === true || count === 0;

  const created = await prisma.$transaction(async (tx) => {
    if (shouldDefault) {
      await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    }
    return tx.address.create({
      data: {
        userId,
        label: input.label,
        contactName: input.contactName,
        contactPhone,
        ward: input.ward,
        street: input.street,
        landmark: input.landmark || null,
        lat: input.lat ?? null,
        lng: input.lng ?? null,
        isDefault: shouldDefault,
      },
    });
  });

  return toView(created);
}

export async function updateAddress(
  userId: string,
  addressId: string,
  patch: Partial<AddressInput>,
): Promise<AddressView> {
  if (patch.ward !== undefined) await assertServiceableWard(patch.ward);
  let contactPhone: string | undefined;
  if (patch.contactPhone !== undefined) {
    contactPhone = normalizePhone(patch.contactPhone) ?? undefined;
    if (!contactPhone) {
      throw new AppError("VALIDATION", "Enter a 10-digit Nepali mobile number.", 422, {
        contactPhone: ["Enter a 10-digit Nepali mobile number."],
      });
    }
  }
  const prisma = getPrisma();

  const existing = await prisma.address.findFirst({ where: { id: addressId, userId } });
  if (!existing) throw new AppError("NOT_FOUND", "That address does not exist.", 404);

  const updated = await prisma.$transaction(async (tx) => {
    if (patch.isDefault === true) {
      await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    }
    if (patch.isDefault === false && existing.isDefault) {
      // Never leave the account without a default address; promote the newest.
      const next = await tx.address.findFirst({
        where: { userId, id: { not: addressId } },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      if (next) {
        await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    }
    return tx.address.update({
      where: { id: addressId },
      data: {
        ...(patch.label !== undefined ? { label: patch.label } : {}),
        ...(patch.contactName !== undefined ? { contactName: patch.contactName } : {}),
        ...(contactPhone !== undefined ? { contactPhone } : {}),
        ...(patch.ward !== undefined ? { ward: patch.ward } : {}),
        ...(patch.street !== undefined ? { street: patch.street } : {}),
        ...(patch.landmark !== undefined ? { landmark: patch.landmark || null } : {}),
        ...(patch.lat !== undefined ? { lat: patch.lat } : {}),
        ...(patch.lng !== undefined ? { lng: patch.lng } : {}),
        ...(patch.isDefault !== undefined ? { isDefault: patch.isDefault } : {}),
      },
    });
  });

  return toView(updated);
}

export async function deleteAddress(userId: string, addressId: string): Promise<void> {
  const prisma = getPrisma();
  const existing = await prisma.address.findFirst({ where: { id: addressId, userId } });
  if (!existing) throw new AppError("NOT_FOUND", "That address does not exist.", 404);

  await prisma.$transaction(async (tx) => {
    await tx.address.delete({ where: { id: addressId } });
    if (existing.isDefault) {
      const next = await tx.address.findFirst({
        where: { userId },
        orderBy: { createdAt: "desc" },
      });
      if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
  });
}
