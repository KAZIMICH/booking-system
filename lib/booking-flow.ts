import {
  BookingStatus,
  NotificationType,
  type Slot,
  type User,
  type UserRole,
} from "@prisma/client";

import { BookingServiceError, cancelBookingAsAdmin, cancelOwnBooking, changeUserRole, confirmBooking, createBooking, markBookingCompleted, markBookingNoShow } from "./booking-service";
import { prisma } from "./prisma";

export { BookingServiceError } from "./booking-service";

export const accountSlugs = ["guest", "admin", "super_admin"] as const;
export type AccountSlug = (typeof accountSlugs)[number];

const accountEmailBySlug: Record<AccountSlug, string> = {
  guest: "guest@verdemarea.local",
  admin: "admin@verdemarea.local",
  super_admin: "superadmin@verdemarea.local",
};

const horizonDays = 14;
const SLOT_DURATION_MS = 90 * 60 * 1000;
const BOOKING_START_HOUR = 12;
const BOOKING_END_HOUR = 21;
const activeStatuses = [BookingStatus.pending, BookingStatus.confirmed];

export type DashboardAccount = Omit<User, "passwordHash"> & { slug: AccountSlug };

export type DashboardData = {
  account: DashboardAccount;
  slots: Array<Slot & { activeBookingCount: number }>;
  availableSlots: Array<Slot & { activeBookingCount: number }>;
  bookings: Array<{
    id: string;
    status: BookingStatus;
    guestCount: number;
    startsAt: Date;
    endsAt: Date;
    table: { name: string; capacity: number };
    user: { email: string; name: string | null };
  }>;
  notifications: Array<{
    id: string;
    type: NotificationType;
    title: string;
    body: string;
    isRead: boolean;
    createdAt: Date;
  }>;
  users?: Array<{
    id: string;
    email: string;
    name: string | null;
    role: UserRole;
  }>;
  auditLog?: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: Date;
    actor: { email: string; name: string | null } | null;
  }>;
};

export async function loadAccount(accountSlug: string | null | undefined) {
  const slug = normalizeAccountSlug(accountSlug);
  const email = accountEmailBySlug[slug];
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, name: true, role: true, createdAt: true, updatedAt: true },
  });

  if (!user) {
    throw new BookingServiceError("NOT_FOUND", `Аккаунт ${slug} не найден.`);
  }

  return { ...user, slug } satisfies DashboardAccount;
}

export async function getDashboardData(
  accountSlug: string | null | undefined,
  filters?: { status?: string; date?: string },
): Promise<DashboardData> {
  const account = await loadAccount(accountSlug);

  const bookingWhere: Record<string, unknown> =
    account.role === "user" ? { userId: account.id } : {};

  if (account.role !== "user" && filters?.status) {
    bookingWhere.status = filters.status;
  }
  if (account.role !== "user" && filters?.date) {
    const day = new Date(filters.date);
    const next = new Date(filters.date);
    next.setDate(next.getDate() + 1);
    bookingWhere.startsAt = { gte: day, lt: next };
  }

  const [slots, bookings, notifications, activeTableCount] = await Promise.all([
    prisma.slot.findMany({
      where: {
        startsAt: {
          gte: new Date(),
          lte: horizonEnd(),
        },
      },
      orderBy: { startsAt: "asc" },
      include: {
        bookings: {
          where: { status: { in: activeStatuses } },
          select: { id: true },
        },
      },
    }),
    prisma.booking.findMany({
      where: bookingWhere,
      orderBy: { startsAt: "asc" },
      include: {
        table: true,
        user: true,
      },
    }),
    prisma.notification.findMany({
      where: { userId: account.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.table.count({ where: { isActive: true } }),
  ]);

  const mappedSlots = slots.map(({ bookings: slotBookings, ...slot }) => ({
    ...slot,
    activeBookingCount: slotBookings.length,
  }));

  const isAdmin = account.role === "admin" || account.role === "super_admin";

  const [users, auditLog] = await Promise.all([
    account.role === "super_admin"
      ? prisma.user.findMany({
          where: { role: { not: "super_admin" } },
          select: { id: true, email: true, name: true, role: true },
          orderBy: { createdAt: "asc" },
        })
      : Promise.resolve(undefined),
    isAdmin
      ? prisma.auditLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 50,
          include: { actor: { select: { email: true, name: true } } },
        })
      : Promise.resolve(undefined),
  ]);

  return {
    account,
    slots: mappedSlots,
    availableSlots: mappedSlots.filter((slot) => slot.isBookable && slot.activeBookingCount < activeTableCount && isValidSlotWindow(slot.startsAt, slot.endsAt)),
    bookings: bookings.map((booking) => ({
      id: booking.id,
      status: booking.status,
      guestCount: booking.guestCount,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      table: { name: booking.table.name, capacity: booking.table.capacity },
      user: { email: booking.user.email, name: booking.user.name },
    })),
    notifications: notifications.map((notification) => ({
      id: notification.id,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
    })),
    users,
    auditLog: auditLog?.map((entry) => ({
      id: entry.id,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      createdAt: entry.createdAt,
      actor: entry.actor,
    })),
  };
}

export async function changeUserRoleForAccount(accountSlug: string, targetUserId: string, toRole: string) {
  const account = await loadAccount(accountSlug);
  await changeUserRole({
    actor: { id: account.id, role: account.role },
    targetUserId,
    toRole: toRole as UserRole,
  });
}

export async function createAdminSlot(accountSlug: string, form: FormData) {
  const account = await loadAccount(accountSlug);
  ensureAdmin(account.role);

  const startsAt = parseDateField(form.get("startsAt"));
  const endsAt = parseDateField(form.get("endsAt"));
  const isBookable = Boolean(form.get("isBookable"));
  const slotId = String(form.get("slotId") || "");

  assertSlotWindow(startsAt, endsAt);

  if (slotId) {
    await prisma.slot.update({
      where: { id: slotId },
      data: {
        startsAt,
        endsAt,
        isBookable,
      },
    });
    return;
  }

  await prisma.slot.create({
    data: {
      startsAt,
      endsAt,
      isBookable,
    },
  });
}

export async function createUserBooking(accountSlug: string, form: FormData) {
  const account = await loadAccount(accountSlug);
  ensureUser(account.role);

  const slotId = String(form.get("slotId") || "");
  const guestCount = Number(form.get("guestCount") || 0);

  if (!slotId || !Number.isFinite(guestCount) || guestCount <= 0) {
    throw new BookingServiceError("CONFLICT", "Нужно указать слот и количество гостей.");
  }

  const slot = await prisma.slot.findUnique({
    where: { id: slotId },
  });

  if (!slot) {
    throw new BookingServiceError("NOT_FOUND", "Слот не найден.");
  }

  const candidateTables = await prisma.table.findMany({
    where: {
      isActive: true,
      capacity: { gte: guestCount },
    },
    orderBy: { capacity: "asc" },
  });

  const table = await findAvailableTable(candidateTables, slot);

  if (!table) {
    throw new BookingServiceError("UNAVAILABLE", "Для этого слота нет подходящего свободного стола.");
  }

  await createBooking({
    actor: { id: account.id, role: account.role },
    tableId: table.id,
    slotId,
    guestCount,
  });
}

export async function changeBookingStatus(accountSlug: string, form: FormData) {
  const account = await loadAccount(accountSlug);
  ensureAdmin(account.role);

  const bookingId = String(form.get("bookingId") || "");
  const nextStatus = String(form.get("nextStatus") || "");

  if (!bookingId || !nextStatus) {
    throw new BookingServiceError("CONFLICT", "Нужно указать бронь и новый статус.");
  }

  if (nextStatus === BookingStatus.confirmed) {
    await confirmBooking({
      actor: { id: account.id, role: account.role },
      bookingId,
    });
    return;
  }

  if (nextStatus === BookingStatus.cancelled) {
    await cancelBookingAsAdmin({
      actor: { id: account.id, role: account.role },
      bookingId,
    });
    return;
  }

  if (nextStatus === BookingStatus.completed) {
    await markBookingCompleted({
      actor: { id: account.id, role: account.role },
      bookingId,
    });
    return;
  }

  if (nextStatus === BookingStatus.no_show) {
    await markBookingNoShow({
      actor: { id: account.id, role: account.role },
      bookingId,
    });
    return;
  }

  throw new BookingServiceError("INVALID_TRANSITION", "Этот переход статуса не поддерживается.");
}

export async function cancelUserBooking(accountSlug: string, bookingId: string) {
  const account = await loadAccount(accountSlug);
  await cancelOwnBooking({ actor: { id: account.id, role: account.role }, bookingId });
}

export function normalizeAccountSlug(accountSlug: string | null | undefined): AccountSlug {
  if (accountSlug === "admin" || accountSlug === "super_admin") {
    return accountSlug;
  }

  return "guest";
}

export function accountLabel(slug: AccountSlug) {
  if (slug === "guest") {
    return "Гость";
  }

  if (slug === "admin") {
    return "Администратор";
  }

  return "Суперадмин";
}

function ensureAdmin(role: UserRole) {
  if (role !== "admin" && role !== "super_admin") {
    throw new BookingServiceError("FORBIDDEN", "Нужны права администратора.");
  }
}

function ensureUser(role: UserRole) {
  if (role !== "user") {
    throw new BookingServiceError("FORBIDDEN", "Нужны права пользователя.");
  }
}

function parseDateField(value: FormDataEntryValue | null) {
  if (typeof value !== "string") {
    throw new BookingServiceError("CONFLICT", "Нужно указать дату и время.");
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new BookingServiceError("CONFLICT", "Некорректное значение даты.");
  }

  return parsed;
}

function isValidSlotWindow(startsAt: Date, endsAt: Date): boolean {
  if (endsAt.getTime() - startsAt.getTime() !== SLOT_DURATION_MS) return false;
  if (startsAt.getDay() === 1) return false;
  const startMinutes = startsAt.getHours() * 60 + startsAt.getMinutes();
  const endMinutes = endsAt.getHours() * 60 + endsAt.getMinutes();
  if (startMinutes < BOOKING_START_HOUR * 60 || endMinutes > BOOKING_END_HOUR * 60) return false;
  return (startMinutes - BOOKING_START_HOUR * 60) % 90 === 0;
}

function assertSlotWindow(startsAt: Date, endsAt: Date) {
  if (endsAt.getTime() - startsAt.getTime() !== SLOT_DURATION_MS) {
    throw new BookingServiceError("CONFLICT", "Длительность слота должна быть ровно 90 минут.");
  }

  const now = new Date();
  if (startsAt < now || startsAt > horizonEnd()) {
    throw new BookingServiceError("CONFLICT", "Слот должен начинаться в ближайшие 14 дней.");
  }

  if (startsAt.getDay() === 1) {
    throw new BookingServiceError("CONFLICT", "Бронирование доступно со вторника по воскресенье.");
  }

  const startMinutes = startsAt.getHours() * 60 + startsAt.getMinutes();
  const endMinutes = endsAt.getHours() * 60 + endsAt.getMinutes();
  if (startMinutes < BOOKING_START_HOUR * 60 || endMinutes > BOOKING_END_HOUR * 60) {
    throw new BookingServiceError("CONFLICT", "Слоты доступны только с 12:00 до 21:00.");
  }

  if ((startMinutes - BOOKING_START_HOUR * 60) % 90 !== 0) {
    throw new BookingServiceError("CONFLICT", "Начало слота должно быть на отметке 90-минутной сетки: 12:00, 13:30, 15:00, 16:30, 18:00 или 19:30.");
  }
}

function horizonEnd() {
  return new Date(Date.now() + horizonDays * 24 * 60 * 60 * 1000);
}

async function findAvailableTable(
  tables: Array<{ id: string }>,
  slot: { startsAt: Date; endsAt: Date },
) {
  for (const table of tables) {
    const conflict = await prisma.booking.findFirst({
      where: {
        tableId: table.id,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        status: { in: activeStatuses },
      },
      select: { id: true },
    });

    if (!conflict) {
      return table;
    }
  }

  return null;
}
