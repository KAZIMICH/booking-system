import assert from "node:assert/strict";
import test from "node:test";

import { BookingStatus, NotificationType } from "@prisma/client";

import { loadLocalEnv } from "./test-env";

loadLocalEnv();

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required for these tests.");
}

const { prisma } = await import("../lib/prisma");
const {
  changeBookingStatus,
  createAdminSlot,
  createUserBooking,
  getDashboardData,
} = await import("../lib/booking-flow");

test("admin and user can complete the booking flow end to end", async () => {
  let createdBookingId: string | null = null;
  let editedSlotId: string | null = null;

  try {
    const slotStart = new Date();
    slotStart.setDate(slotStart.getDate() + 2);
    slotStart.setHours(13, 0, 0, 0);

    const initialEnd = new Date(slotStart);
    initialEnd.setHours(initialEnd.getHours() + 2);

    const updatedStart = new Date(slotStart);
    updatedStart.setHours(updatedStart.getHours() + 1);

    const updatedEnd = new Date(initialEnd);
    updatedEnd.setHours(updatedEnd.getHours() + 1);

    const slotForm = new FormData();
    slotForm.set("account", "admin");
    slotForm.set("startsAt", toLocalInputValue(slotStart));
    slotForm.set("endsAt", toLocalInputValue(initialEnd));
    slotForm.set("isBookable", "on");

    await createAdminSlot("admin", slotForm);

    const createdSlot = await prisma.slot.findUnique({
      where: {
        startsAt_endsAt: {
          startsAt: slotStart,
          endsAt: initialEnd,
        },
      },
    });

    assert.ok(createdSlot);

    const editForm = new FormData();
    editForm.set("account", "admin");
    editForm.set("slotId", createdSlot.id);
    editForm.set("startsAt", toLocalInputValue(updatedStart));
    editForm.set("endsAt", toLocalInputValue(updatedEnd));
    editForm.set("isBookable", "on");

    await createAdminSlot("admin", editForm);

    const editedSlot = await prisma.slot.findUnique({
      where: { id: createdSlot.id },
    });

    assert.ok(editedSlot);
    editedSlotId = editedSlot.id;
    assert.equal(editedSlot.startsAt.toISOString(), updatedStart.toISOString());
    assert.equal(editedSlot.endsAt.toISOString(), updatedEnd.toISOString());
    assert.equal(editedSlot.isBookable, true);

    const guestBeforeBooking = await getDashboardData("guest");
    const userNotificationsBefore = guestBeforeBooking.notifications.length;
    const userBookingsBefore = guestBeforeBooking.bookings.length;

    assert.ok(
      guestBeforeBooking.availableSlots.some((slot) => slot.id === editedSlot.id),
      "Updated slot should be visible to the guest as available.",
    );

    const bookingForm = new FormData();
    bookingForm.set("account", "guest");
    bookingForm.set("slotId", editedSlot.id);
    bookingForm.set("guestCount", "2");

    await createUserBooking("guest", bookingForm);

    const createdBooking = await prisma.booking.findFirst({
      where: {
        user: { email: "guest@verdemarea.local" },
        slotId: editedSlot.id,
      },
      orderBy: { createdAt: "desc" },
      include: { user: true, table: true, slot: true },
    });

    assert.ok(createdBooking);
    createdBookingId = createdBooking.id;
    assert.equal(createdBooking.status, BookingStatus.pending);

    const guestAfterBooking = await getDashboardData("guest");
    assert.equal(guestAfterBooking.bookings.length, userBookingsBefore + 1);
    assert.equal(guestAfterBooking.notifications.length, userNotificationsBefore + 1);
    assert.ok(
      guestAfterBooking.bookings.some((booking) => booking.id === createdBooking.id && booking.status === BookingStatus.pending),
    );
    assert.equal(guestAfterBooking.notifications[0]?.type, NotificationType.booking_created);

    const adminAfterBooking = await getDashboardData("admin");
    assert.ok(adminAfterBooking.bookings.some((booking) => booking.id === createdBooking.id));

    const statusForm = new FormData();
    statusForm.set("account", "admin");
    statusForm.set("bookingId", createdBooking.id);
    statusForm.set("nextStatus", "confirmed");

    await changeBookingStatus("admin", statusForm);

    const guestAfterStatus = await getDashboardData("guest");
    assert.equal(guestAfterStatus.notifications.length, userNotificationsBefore + 2);
    assert.ok(
      guestAfterStatus.bookings.some((booking) => booking.id === createdBooking.id && booking.status === BookingStatus.confirmed),
    );
    assert.equal(guestAfterStatus.notifications[0]?.type, NotificationType.booking_confirmed);

    const adminAfterStatus = await getDashboardData("admin");
    assert.ok(
      adminAfterStatus.bookings.some((booking) => booking.id === createdBooking.id && booking.status === BookingStatus.confirmed),
    );
  } finally {
    if (createdBookingId && editedSlotId) {
      await cleanupBookingScenario(createdBookingId, editedSlotId);
    } else if (editedSlotId) {
      await prisma.slot.deleteMany({ where: { id: editedSlotId } });
    }
  }
});

test.after(async () => {
  await prisma.$disconnect();
});

async function cleanupBookingScenario(bookingId: string, slotId: string) {
  await prisma.auditLog.deleteMany({ where: { bookingId } });
  await prisma.notification.deleteMany({ where: { bookingId } });
  await prisma.booking.deleteMany({ where: { id: bookingId } });
  await prisma.slot.deleteMany({ where: { id: slotId } });
}

function toLocalInputValue(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
