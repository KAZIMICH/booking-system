import {
  BookingStatus,
  NotificationType,
  type Slot,
  type User,
  type UserRole,
} from "@prisma/client";

import { BookingServiceError, cancelBookingAsAdmin, confirmBooking, createBooking } from "./booking-service";
import { prisma } from "./prisma";

export { BookingServiceError } from "./booking-service";

export const accountSlugs = ["guest", "admin", "super_admin"] as const;
export type AccountSlug = (typeof accountSlugs)[number];

const accountEmailBySlug: Record<AccountSlug, string> = {
  guest: "guest@verdemarea.local",
  admin: "admin@verdemarea.local",
  super_admin: "superadmin@verdemarea.local",
};

const horizonDays = 7;
const activeStatuses = [BookingStatus.pending, BookingStatus.confirmed];

export type DashboardAccount = User & { slug: AccountSlug };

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
};

export async function loadAccount(accountSlug: string | null | undefined) {
  const slug = normalizeAccountSlug(accountSlug);
  const email = accountEmailBySlug[slug];
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    throw new BookingServiceError("NOT_FOUND", `Аккаунт ${slug} не найден.`);
  }

  return { ...user, slug } satisfies DashboardAccount;
}

export async function getDashboardData(accountSlug: string | null | undefined): Promise<DashboardData> {
  const account = await loadAccount(accountSlug);
  const [slots, bookings, notifications] = await Promise.all([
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
      where: account.role === "user" ? { userId: account.id } : {},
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
  ]);

  const mappedSlots = slots.map(({ bookings: slotBookings, ...slot }) => ({
    ...slot,
    activeBookingCount: slotBookings.length,
  }));

  return {
    account,
    slots: mappedSlots,
    availableSlots: mappedSlots.filter((slot) => slot.isBookable && slot.activeBookingCount === 0),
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
  };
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

  throw new BookingServiceError("INVALID_TRANSITION", "Этот переход статуса не поддерживается.");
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

function assertSlotWindow(startsAt: Date, endsAt: Date) {
  if (endsAt <= startsAt) {
    throw new BookingServiceError("CONFLICT", "Конец слота должен быть позже начала.");
  }

  const now = new Date();
  const horizon = horizonEnd();

  if (startsAt < now || endsAt > horizon) {
    throw new BookingServiceError("CONFLICT", "Слот должен попадать в ближайшие семь дней.");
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
