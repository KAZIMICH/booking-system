import assert from "node:assert/strict";
import test from "node:test";

import { loadLocalEnv } from "./test-env";

loadLocalEnv();

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required for these tests.");
}

const { PrismaClient } = await import("@prisma/client");
const { prisma } = await import("../lib/prisma");
const {
  BookingServiceError,
  createBooking,
  markBookingCompleted,
} = await import("../lib/booking-service");

const directPrisma = new PrismaClient();

test("seed data is present and notifications stay inside the booking owner account", async () => {
  const [users, tables, slots, bookings, notifications] = await Promise.all([
    directPrisma.user.count(),
    directPrisma.table.count(),
    directPrisma.slot.count(),
    directPrisma.booking.count(),
    directPrisma.notification.count(),
  ]);

  assert.equal(users, 3);
  assert.equal(tables, 3);
  assert.equal(slots, 1);
  assert.equal(bookings, 1);
  assert.equal(notifications, 1);

  const booking = await directPrisma.booking.findFirst();
  const notification = await directPrisma.notification.findFirst();

  assert.ok(booking);
  assert.ok(notification);
  assert.equal(notification.userId, booking.userId);
  assert.equal(notification.bookingId, booking.id);
});

test("server rejects booking creation by admin roles", async () => {
  const admin = await directPrisma.user.findUnique({
    where: { email: "admin@verdemarea.local" },
  });
  const booking = await directPrisma.booking.findFirst();

  assert.ok(admin);
  assert.ok(booking);

  await assert.rejects(
    createBooking({
      actor: { id: admin.id, role: admin.role },
      tableId: booking.tableId,
      slotId: booking.slotId,
      guestCount: booking.guestCount,
    }),
    (error: unknown) =>
      error instanceof BookingServiceError && error.code === "FORBIDDEN",
  );
});

test("server rejects duplicate booking conflicts and invalid status transitions", async () => {
  const user = await directPrisma.user.findUnique({
    where: { email: "guest@verdemarea.local" },
  });
  const admin = await directPrisma.user.findUnique({
    where: { email: "admin@verdemarea.local" },
  });
  const booking = await directPrisma.booking.findFirst();

  assert.ok(user);
  assert.ok(admin);
  assert.ok(booking);

  await assert.rejects(
    createBooking({
      actor: { id: user.id, role: user.role },
      tableId: booking.tableId,
      slotId: booking.slotId,
      guestCount: booking.guestCount,
    }),
    (error: unknown) =>
      error instanceof BookingServiceError && error.code === "CONFLICT",
  );

  await assert.rejects(
    markBookingCompleted({
      actor: { id: admin.id, role: admin.role },
      bookingId: booking.id,
    }),
    (error: unknown) =>
      error instanceof BookingServiceError && error.code === "INVALID_TRANSITION",
  );
});

test.after(async () => {
  await directPrisma.$disconnect();
  await prisma.$disconnect();
});
