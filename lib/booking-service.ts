import {
  AuditAction,
  BookingStatus,
  NotificationType,
  Prisma,
  UserRole,
} from "@prisma/client";

import { prisma } from "./prisma";

type Tx = Prisma.TransactionClient;

export type BookingActor = {
  id: string;
  role: UserRole;
};

export type CreateBookingInput = {
  actor: BookingActor;
  tableId: string;
  slotId: string;
  guestCount: number;
  note?: string;
};

export type BookingActionInput = {
  actor: BookingActor;
  bookingId: string;
  note?: string;
};

export class BookingServiceError extends Error {
  constructor(
    public readonly code:
      | "FORBIDDEN"
      | "NOT_FOUND"
      | "UNAVAILABLE"
      | "CONFLICT"
      | "INVALID_TRANSITION"
      | "DEADLINE_PASSED",
    message: string,
  ) {
    super(message);
    this.name = "BookingServiceError";
  }
}

const activeStatuses = [BookingStatus.pending, BookingStatus.confirmed] as const;
const cancellableStatuses = [BookingStatus.pending, BookingStatus.confirmed] as const;

export async function createBooking(input: CreateBookingInput) {
  assertRole(input.actor, [UserRole.user], "Бронь может создавать только пользователь.");

  return prisma.$transaction(async (tx) => {
    const [slot, table] = await Promise.all([
      tx.slot.findUnique({ where: { id: input.slotId } }),
      tx.table.findUnique({ where: { id: input.tableId } }),
    ]);

    if (!slot) {
      throw new BookingServiceError("NOT_FOUND", "Слот не найден.");
    }

    if (!table) {
      throw new BookingServiceError("NOT_FOUND", "Стол не найден.");
    }

    if (!slot.isBookable || !table.isActive) {
      throw new BookingServiceError("UNAVAILABLE", "Слот или стол недоступны.");
    }

    if (input.guestCount > table.capacity) {
      throw new BookingServiceError("CONFLICT", "Количество гостей превышает вместимость стола.");
    }

    const conflict = await tx.booking.findFirst({
      where: {
        OR: [
          {
            userId: input.actor.id,
            startsAt: slot.startsAt,
            endsAt: slot.endsAt,
            status: { in: [...activeStatuses] },
          },
          {
            tableId: input.tableId,
            startsAt: slot.startsAt,
            endsAt: slot.endsAt,
            status: { in: [...activeStatuses] },
          },
        ],
      },
    });

    if (conflict) {
      throw new BookingServiceError("CONFLICT", "Бронь конфликтует с активной записью.");
    }

    const booking = await tx.booking.create({
      data: {
        userId: input.actor.id,
        tableId: input.tableId,
        slotId: input.slotId,
        guestCount: input.guestCount,
        status: BookingStatus.pending,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        note: input.note,
      },
      include: {
        table: true,
        slot: true,
      },
    });

    await createBookingNotification(
      tx,
      booking.userId,
      booking.id,
      NotificationType.booking_created,
      "Бронь создана",
      "Ваша бронь создана и ожидает подтверждения.",
    );

    await createAuditLog(tx, {
      actorId: input.actor.id,
      bookingId: booking.id,
      action: "create_booking",
      entityType: "Booking",
      entityId: booking.id,
      after: {
        status: booking.status,
        tableId: booking.tableId,
        slotId: booking.slotId,
        guestCount: booking.guestCount,
      },
    });

    return booking;
  });
}

export async function confirmBooking(input: BookingActionInput) {
  assertRole(input.actor, [UserRole.admin, UserRole.super_admin], "Подтверждать брони могут только администраторы.");

  return updateBookingStatus(input, BookingStatus.confirmed, {
    action: "confirm_booking",
    notificationType: NotificationType.booking_confirmed,
    title: "Бронь подтверждена",
    body: "Ваша бронь подтверждена администратором.",
    requiredCurrentStatuses: [BookingStatus.pending],
  });
}

export async function cancelOwnBooking(input: BookingActionInput) {
  assertRole(input.actor, [UserRole.user], "Отменить свою бронь здесь может только пользователь.");

  return prisma.$transaction(async (tx) => {
    const booking = await loadBookingOrThrow(tx, input.bookingId);

    if (booking.userId !== input.actor.id) {
      throw new BookingServiceError("FORBIDDEN", "Вы можете отменить только свою бронь.");
    }

    enforceDeadline(booking.startsAt);

    return cancelBookingInTransaction(tx, booking, input.actor.id, {
      action: "cancel_booking",
      notificationType: NotificationType.booking_cancelled,
      title: "Бронь отменена",
      body: "Ваша бронь отменена.",
      note: input.note,
      requiredCurrentStatuses: cancellableStatuses,
    });
  });
}

export async function cancelBookingAsAdmin(input: BookingActionInput) {
  assertRole(input.actor, [UserRole.admin, UserRole.super_admin], "Отменять брони могут только администраторы.");

  return prisma.$transaction(async (tx) => {
    const booking = await loadBookingOrThrow(tx, input.bookingId);

    return cancelBookingInTransaction(tx, booking, input.actor.id, {
      action: "cancel_booking",
      notificationType: NotificationType.booking_cancelled,
      title: "Бронь отменена",
      body: "Ваша бронь отменена администратором.",
      note: input.note,
      requiredCurrentStatuses: cancellableStatuses,
    });
  });
}

export async function markBookingCompleted(input: BookingActionInput) {
  assertRole(input.actor, [UserRole.admin, UserRole.super_admin], "Завершать брони могут только администраторы.");

  return updateBookingStatus(input, BookingStatus.completed, {
    action: "complete_booking",
    notificationType: NotificationType.booking_completed,
    title: "Бронь завершена",
    body: "Ваша бронь отмечена как завершённая.",
    requiredCurrentStatuses: [BookingStatus.confirmed],
  });
}

export async function markBookingNoShow(input: BookingActionInput) {
  assertRole(input.actor, [UserRole.admin, UserRole.super_admin], "Отмечать неявку могут только администраторы.");

  return updateBookingStatus(input, BookingStatus.no_show, {
    action: "mark_no_show",
    notificationType: NotificationType.booking_no_show,
    title: "Отмечена неявка",
    body: "Ваша бронь отмечена как неявка.",
    requiredCurrentStatuses: [BookingStatus.confirmed],
  });
}

async function updateBookingStatus(
  input: BookingActionInput,
  nextStatus: BookingStatus,
  options: {
    action: AuditAction;
    notificationType: NotificationType;
    title: string;
    body: string;
    requiredCurrentStatuses: readonly BookingStatus[];
  },
) {
  return prisma.$transaction(async (tx) => {
    const booking = await loadBookingOrThrow(tx, input.bookingId);
    ensureTransitionAllowed(booking.status, options.requiredCurrentStatuses);

    const updated = await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: nextStatus,
        confirmedAt: nextStatus === BookingStatus.confirmed ? new Date() : booking.confirmedAt,
        completedAt: nextStatus === BookingStatus.completed ? new Date() : booking.completedAt,
        noShowAt: nextStatus === BookingStatus.no_show ? new Date() : booking.noShowAt,
      },
      include: {
        table: true,
        slot: true,
      },
    });

    await createBookingNotification(
      tx,
      updated.userId,
      updated.id,
      options.notificationType,
      options.title,
      options.body,
    );

    await createAuditLog(tx, {
      actorId: input.actor.id,
      bookingId: updated.id,
      action: options.action,
      entityType: "Booking",
      entityId: updated.id,
      before: { status: booking.status },
      after: { status: updated.status },
      metadata: input.note ? { note: input.note } : undefined,
    });

    return updated;
  });
}

async function cancelBookingInTransaction(
  tx: Tx,
  booking: { id: string; userId: string; status: BookingStatus; startsAt: Date },
  actorId: string,
  options: {
    action: AuditAction;
    notificationType: NotificationType;
    title: string;
    body: string;
    note?: string;
    requiredCurrentStatuses: readonly BookingStatus[];
  },
) {
  ensureTransitionAllowed(booking.status, options.requiredCurrentStatuses);

  const updated = await tx.booking.update({
    where: { id: booking.id },
    data: {
      status: BookingStatus.cancelled,
      cancelledAt: new Date(),
      cancelledById: actorId,
    },
    include: {
      table: true,
      slot: true,
    },
  });

  await createBookingNotification(
    tx,
    updated.userId,
    updated.id,
    options.notificationType,
    options.title,
    options.body,
  );

  await createAuditLog(tx, {
    actorId,
    bookingId: updated.id,
    action: options.action,
    entityType: "Booking",
    entityId: updated.id,
    before: { status: booking.status },
    after: { status: updated.status, cancelledById: actorId },
    metadata: options.note ? { note: options.note } : undefined,
  });

  return updated;
}

async function createBookingNotification(
  tx: Tx,
  userId: string,
  bookingId: string,
  type: NotificationType,
  title: string,
  body: string,
) {
  const existing = await tx.notification.findFirst({
    where: { userId, bookingId, type },
  });

  if (existing) {
    await tx.notification.update({
      where: { id: existing.id },
      data: {
        title,
        body,
        isRead: false,
        readAt: null,
      },
    });
    return existing;
  }

  return tx.notification.create({
    data: {
      userId,
      bookingId,
      type,
      title,
      body,
    },
  });
}

async function createAuditLog(
  tx: Tx,
  data: {
    actorId?: string;
    bookingId?: string;
    action: AuditAction;
    entityType: string;
    entityId: string;
    before?: Prisma.InputJsonValue;
    after?: Prisma.InputJsonValue;
    metadata?: Prisma.InputJsonValue;
  },
) {
  return tx.auditLog.create({ data });
}

async function loadBookingOrThrow(tx: Tx, bookingId: string) {
  const booking = await tx.booking.findUnique({
    where: { id: bookingId },
  });

  if (!booking) {
    throw new BookingServiceError("NOT_FOUND", "Бронь не найдена.");
  }

  return booking;
}

export async function changeUserRole(input: {
  actor: BookingActor;
  targetUserId: string;
  toRole: UserRole;
}) {
  assertRole(input.actor, [UserRole.super_admin], "Управлять ролями может только суперадминистратор.");

  if (input.toRole === UserRole.super_admin) {
    throw new BookingServiceError("FORBIDDEN", "Нельзя назначить роль суперадминистратора.");
  }

  const target = await prisma.user.findUnique({ where: { id: input.targetUserId } });
  if (!target) {
    throw new BookingServiceError("NOT_FOUND", "Пользователь не найден.");
  }

  if (target.role === UserRole.super_admin) {
    throw new BookingServiceError("FORBIDDEN", "Нельзя изменить роль суперадминистратора.");
  }

  if (target.role === input.toRole) {
    throw new BookingServiceError("CONFLICT", "Пользователь уже имеет эту роль.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: { role: input.toRole },
    });

    await tx.roleChange.create({
      data: {
        actorId: input.actor.id,
        targetId: target.id,
        fromRole: target.role,
        toRole: input.toRole,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: input.actor.id,
        action: AuditAction.change_role,
        entityType: "User",
        entityId: target.id,
        before: { role: target.role },
        after: { role: input.toRole },
      },
    });

    await tx.notification.create({
      data: {
        userId: target.id,
        type: NotificationType.role_changed,
        title: "Роль изменена",
        body: `Ваша роль изменена на: ${input.toRole === UserRole.admin ? "Администратор" : "Пользователь"}.`,
      },
    });
  });
}

function assertRole(actor: BookingActor, allowed: readonly UserRole[], message: string) {
  if (!allowed.includes(actor.role)) {
    throw new BookingServiceError("FORBIDDEN", message);
  }
}

function ensureTransitionAllowed(
  currentStatus: BookingStatus,
  allowedCurrentStatuses: readonly BookingStatus[],
) {
  if (!allowedCurrentStatuses.includes(currentStatus)) {
    throw new BookingServiceError("INVALID_TRANSITION", "Переход статуса брони не разрешён.");
  }
}

function enforceDeadline(startsAt: Date) {
  const threeHoursMs = 3 * 60 * 60 * 1000;
  const remaining = startsAt.getTime() - Date.now();

  if (remaining < threeHoursMs) {
    throw new BookingServiceError("DEADLINE_PASSED", "Срок отмены уже истёк.");
  }
}
