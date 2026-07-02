"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  BookingServiceError,
  changeBookingStatus,
  createAdminSlot,
  createUserBooking,
  normalizeAccountSlug,
} from "../lib/booking-flow";

function redirectBack(accountSlug: string, kind: "success" | "error", message: string) {
  const search = new URLSearchParams({
    account: normalizeAccountSlug(accountSlug),
    kind,
    message,
  });

  redirect(`/?${search.toString()}`);
}

async function runAction(accountSlug: string, action: () => Promise<void>, successMessage: string) {
  try {
    await action();
    revalidatePath("/");
    redirectBack(accountSlug, "success", successMessage);
  } catch (error) {
    const message =
      error instanceof BookingServiceError ? error.message : "Неожиданная ошибка при сохранении изменений.";
    revalidatePath("/");
    redirectBack(accountSlug, "error", message);
  }
}

export async function createSlotAction(formData: FormData) {
  const accountSlug = String(formData.get("account") || "guest");
  await runAction(accountSlug, () => createAdminSlot(accountSlug, formData), "Слот сохранён.");
}

export async function createBookingAction(formData: FormData) {
  const accountSlug = String(formData.get("account") || "guest");
  await runAction(accountSlug, () => createUserBooking(accountSlug, formData), "Бронь создана.");
}

export async function changeBookingStatusAction(formData: FormData) {
  const accountSlug = String(formData.get("account") || "admin");
  await runAction(accountSlug, () => changeBookingStatus(accountSlug, formData), "Статус брони обновлён.");
}
