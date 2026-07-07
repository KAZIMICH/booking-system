"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  BookingServiceError,
  cancelUserBooking,
  changeBookingStatus,
  changeUserRoleForAccount,
  createAdminSlot,
  createUserBooking,
  normalizeAccountSlug,
} from "../lib/booking-flow";
import { getSessionUser, loginUser, registerUser } from "../lib/auth";
import {
  CancelBookingSchema,
  ChangeBookingStatusSchema,
  ChangeUserRoleSchema,
  CreateBookingSchema,
  CreateSlotSchema,
  LoginSchema,
  RegisterSchema,
  parseFormData,
} from "../lib/schemas";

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

async function getValidSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get("session_token")?.value;
  const sessionUser = await getSessionUser(token);
  if (!sessionUser) {
    redirect("/login?error=" + encodeURIComponent("Требуется вход в систему."));
  }
  return sessionUser;
}

function assertSessionMatchesAccount(sessionUser: { role: string }, accountSlug: string) {
  const normalized = normalizeAccountSlug(accountSlug);
  const expected =
    sessionUser.role === "super_admin" ? "super_admin"
    : sessionUser.role === "admin" ? "admin"
    : "guest";
  if (normalized !== expected) {
    throw new BookingServiceError("FORBIDDEN", "Действие недоступно для текущей сессии.");
  }
}

export async function createSlotAction(formData: FormData) {
  const { account } = parseFormData(CreateSlotSchema, formData);
  const sessionUser = await getValidSession();
  await runAction(account, async () => {
    assertSessionMatchesAccount(sessionUser, account);
    await createAdminSlot(account, formData);
  }, "Слот сохранён.");
}

export async function createBookingAction(formData: FormData) {
  const { account } = parseFormData(CreateBookingSchema, formData);
  const sessionUser = await getValidSession();
  await runAction(account, async () => {
    assertSessionMatchesAccount(sessionUser, account);
    await createUserBooking(account, formData);
  }, "Бронь создана.");
}

export async function cancelBookingAction(formData: FormData) {
  const { account, bookingId } = parseFormData(CancelBookingSchema, formData);
  const sessionUser = await getValidSession();
  await runAction(account, async () => {
    assertSessionMatchesAccount(sessionUser, account);
    await cancelUserBooking(account, bookingId);
  }, "Бронь отменена.");
}

export async function changeBookingStatusAction(formData: FormData) {
  const { account } = parseFormData(ChangeBookingStatusSchema, formData);
  const sessionUser = await getValidSession();
  await runAction(account, async () => {
    assertSessionMatchesAccount(sessionUser, account);
    await changeBookingStatus(account, formData);
  }, "Статус брони обновлён.");
}

export async function changeUserRoleAction(formData: FormData) {
  const { account, targetUserId, toRole } = parseFormData(ChangeUserRoleSchema, formData);
  const sessionUser = await getValidSession();
  await runAction(account, async () => {
    assertSessionMatchesAccount(sessionUser, account);
    await changeUserRoleForAccount(account, targetUserId, toRole);
  }, "Роль пользователя обновлена.");
}

export async function registerAction(formData: FormData) {
  let errorMsg: string | null = null;

  try {
    const parsed = parseFormData(RegisterSchema, formData);
    await registerUser(parsed);
  } catch (error) {
    errorMsg = error instanceof BookingServiceError ? error.message : (error as Error).message ?? "Ошибка регистрации.";
  }

  if (errorMsg) {
    redirect(`/register?error=${encodeURIComponent(errorMsg)}`);
  }
  redirect("/login?registered=1");
}

export async function loginAction(formData: FormData) {
  let result: { sessionToken: string; user: { role: string } } | null = null;
  let errorMsg: string | null = null;

  try {
    const parsed = parseFormData(LoginSchema, formData);
    result = await loginUser(parsed);
  } catch (error) {
    errorMsg = error instanceof BookingServiceError ? error.message : (error as Error).message ?? "Ошибка входа.";
  }

  if (errorMsg || !result) {
    redirect(`/login?error=${encodeURIComponent(errorMsg ?? "Ошибка входа.")}`);
  }

  const cookieStore = await cookies();
  cookieStore.set("session_token", result.sessionToken, {
    httpOnly: true,
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
    sameSite: "lax",
  });

  const role = result.user.role;
  const slug = role === "super_admin" ? "super_admin" : role === "admin" ? "admin" : "guest";
  redirect(`/?account=${slug}`);
}
