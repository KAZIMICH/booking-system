import { expect, test } from "@playwright/test";

import { loadLocalEnv } from "../test-env";

loadLocalEnv();

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required for this test.");
}

const { prisma } = await import("../../lib/prisma");

test("browser booking flow", async ({ page }) => {
  const data = createScenarioTimes();
  let slotId: string | null = null;

  try {
    await page.goto("/?account=admin");

    const adminSlotsZone = page.getByTestId("admin-slots-zone");
    const adminBookingsZone = page.getByTestId("admin-bookings-zone");
    const guestSlotsZone = page.getByTestId("user-slots-zone");
    const guestBookingsZone = page.getByTestId("my-bookings-zone");
    const notificationsZone = page.getByTestId("notifications-zone");

    await expect(adminSlotsZone).toBeVisible();

    const adminCreateForm = adminSlotsZone.locator("form").first();
    await adminCreateForm.locator('input[name="startsAt"]').fill(data.initialStart);
    await adminCreateForm.locator('input[name="endsAt"]').fill(data.initialEnd);
    await adminCreateForm.locator('input[name="isBookable"]').check();
    await adminCreateForm.getByRole("button", { name: "Создать слот" }).click();

    const createdSlotCard = adminSlotsZone
      .locator("article")
      .filter({ hasText: data.initialRangeLabel })
      .first();
    await expect(createdSlotCard).toBeVisible();
    await createdSlotCard.locator('input[name="startsAt"]').fill(data.updatedStart);
    await createdSlotCard.locator('input[name="endsAt"]').fill(data.updatedEnd);
    await createdSlotCard.locator('input[name="isBookable"]').check();
    await createdSlotCard.getByRole("button", { name: "Обновить слот" }).click();
    await expect(
      adminSlotsZone.locator("article").filter({ hasText: data.updatedRangeLabel }).first(),
    ).toBeVisible();

    slotId = await resolveSlotId(data.updatedStart, data.updatedEnd);
    expect(slotId).toBeTruthy();

    await page.goto("/?account=guest");
    await expect(guestSlotsZone).toBeVisible();

    const guestSlotCard = guestSlotsZone
      .locator("article")
      .filter({ hasText: data.updatedRangeLabel })
      .first();
    await expect(guestSlotCard).toBeVisible();
    await guestSlotCard.locator('input[name="guestCount"]').fill("2");
    await guestSlotCard.getByRole("button", { name: "Создать бронь" }).click();

    const latestNotificationCard = notificationsZone.locator("article").first();
    const latestBookingCard = guestBookingsZone
      .locator("article")
      .filter({ hasText: data.updatedRangeLabel })
      .first();

    await expect(latestNotificationCard.locator("div.font-medium")).toHaveText("Бронь создана");
    await expect(latestBookingCard.locator("span")).toHaveText("В ожидании");
    await expect(latestBookingCard).toBeVisible();

    await page.goto("/?account=admin");
    await expect(adminBookingsZone).toBeVisible();

    const adminBookingCard = adminBookingsZone
      .locator("article")
      .filter({ hasText: "guest@verdemarea.local" })
      .filter({ hasText: data.adminStartLabel })
      .first();
    await expect(adminBookingCard).toBeVisible();
    await adminBookingCard.getByRole("button", { name: "Подтвердить" }).click();
    await expect(adminBookingCard.locator("span")).toHaveText("Подтверждена");

    await page.goto("/?account=guest");

    const confirmedNotificationCard = notificationsZone.locator("article").first();
    const confirmedBookingCard = guestBookingsZone
      .locator("article")
      .filter({ hasText: data.updatedRangeLabel })
      .first();

    await expect(confirmedNotificationCard.locator("div.font-medium")).toHaveText(
      "Бронь подтверждена",
    );
    await expect(confirmedBookingCard.locator("span")).toHaveText("Подтверждена");
  } finally {
    if (slotId) {
      await cleanupBookingScenario(slotId);
    }

    await prisma.$disconnect();
  }
});

function createScenarioTimes() {
  const start = new Date();
  start.setDate(start.getDate() + 2);
  start.setHours(14, 0, 0, 0);

  const end = new Date(start);
  end.setHours(end.getHours() + 2);

  const updatedStart = new Date(start);
  updatedStart.setHours(updatedStart.getHours() + 1);

  const updatedEnd = new Date(end);
  updatedEnd.setHours(updatedEnd.getHours() + 1);

  return {
    initialStart: toLocalInputValue(start),
    initialEnd: toLocalInputValue(end),
    updatedStart: toLocalInputValue(updatedStart),
    updatedEnd: toLocalInputValue(updatedEnd),
    initialRangeLabel: `${formatDateTime(start)} - ${formatDateTime(end)}`,
    updatedRangeLabel: `${formatDateTime(updatedStart)} - ${formatDateTime(updatedEnd)}`,
    adminStartLabel: formatDateTime(updatedStart),
  };
}

async function resolveSlotId(startsAt: string, endsAt: string) {
  const slot = await prisma.slot.findUnique({
    where: {
      startsAt_endsAt: {
        startsAt: new Date(startsAt),
        endsAt: new Date(endsAt),
      },
    },
  });

  return slot?.id ?? null;
}

async function cleanupBookingScenario(slotId: string) {
  const bookings = await prisma.booking.findMany({ where: { slotId } });

  for (const booking of bookings) {
    await prisma.auditLog.deleteMany({ where: { bookingId: booking.id } });
    await prisma.notification.deleteMany({ where: { bookingId: booking.id } });
    await prisma.booking.deleteMany({ where: { id: booking.id } });
  }

  await prisma.slot.deleteMany({ where: { id: slotId } });
}

function toLocalInputValue(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function formatDateTime(date: Date) {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
