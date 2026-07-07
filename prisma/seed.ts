import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { PrismaClient, BookingStatus, NotificationType, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

loadLocalEnv();

const prisma = new PrismaClient();

function loadLocalEnv() {
  if (process.env.DATABASE_URL) {
    return;
  }

  const envPath = resolve(process.cwd(), ".env");
  if (!existsSync(envPath)) {
    return;
  }

  const content = readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function main() {
  const seedEmails = [
    "superadmin@verdemarea.local",
    "admin@verdemarea.local",
    "guest@verdemarea.local",
  ];
  await prisma.user.deleteMany({ where: { email: { notIn: seedEmails } } });

  const passwordHash = await bcrypt.hash("password123", 12);

  const superAdmin = await prisma.user.upsert({
    where: { email: "superadmin@verdemarea.local" },
    update: {},
    create: {
      email: "superadmin@verdemarea.local",
      name: "Super Admin",
      passwordHash,
      role: UserRole.super_admin,
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: "admin@verdemarea.local" },
    update: {},
    create: {
      email: "admin@verdemarea.local",
      name: "Admin",
      passwordHash,
      role: UserRole.admin,
    },
  });

  const user = await prisma.user.upsert({
    where: { email: "guest@verdemarea.local" },
    update: {},
    create: {
      email: "guest@verdemarea.local",
      name: "Guest",
      passwordHash,
      role: UserRole.user,
    },
  });

  const tables = await Promise.all([
    prisma.table.upsert({
      where: { name: "T1" },
      update: { capacity: 2, isActive: true },
      create: { name: "T1", capacity: 2, isActive: true },
    }),
    prisma.table.upsert({
      where: { name: "T2" },
      update: { capacity: 4, isActive: true },
      create: { name: "T2", capacity: 4, isActive: true },
    }),
    prisma.table.upsert({
      where: { name: "T3" },
      update: { capacity: 6, isActive: true },
      create: { name: "T3", capacity: 6, isActive: true },
    }),
  ]);

  const slot = await prisma.slot.upsert({
    where: {
      startsAt_endsAt: {
        startsAt: new Date("2026-07-02T12:00:00.000Z"),
        endsAt: new Date("2026-07-02T13:30:00.000Z"),
      },
    },
    update: { isBookable: true },
    create: {
      startsAt: new Date("2026-07-02T12:00:00.000Z"),
      endsAt: new Date("2026-07-02T13:30:00.000Z"),
      isBookable: true,
    },
  });

  const booking = await prisma.booking.upsert({
    where: {
      tableId_startsAt_endsAt: {
        tableId: tables[1].id,
        startsAt: new Date("2026-07-02T12:00:00.000Z"),
        endsAt: new Date("2026-07-02T13:30:00.000Z"),
      },
    },
    update: {
      status: BookingStatus.pending,
      guestCount: 3,
      slotId: slot.id,
      userId: user.id,
    },
    create: {
      userId: user.id,
      tableId: tables[1].id,
      slotId: slot.id,
      guestCount: 3,
      status: BookingStatus.pending,
      startsAt: new Date("2026-07-02T12:00:00.000Z"),
      endsAt: new Date("2026-07-02T13:30:00.000Z"),
    },
  });

  await prisma.notification.deleteMany({
    where: { userId: user.id },
  });

  await prisma.notification.create({
    data: {
      userId: user.id,
      bookingId: booking.id,
      type: NotificationType.booking_created,
      title: "Бронь создана",
      body: "Ваша бронь создана и ожидает подтверждения.",
    },
  });

  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityType: "User", entityId: superAdmin.id },
        { entityType: "User", entityId: admin.id },
        { entityType: "Booking", entityId: booking.id },
      ],
    },
  });

  await prisma.auditLog.createMany({
    data: [
      {
        actorId: superAdmin.id,
        action: "create_user",
        entityType: "User",
        entityId: superAdmin.id,
        after: { email: superAdmin.email, role: superAdmin.role },
      },
      {
        actorId: admin.id,
        action: "create_user",
        entityType: "User",
        entityId: admin.id,
        after: { email: admin.email, role: admin.role },
      },
      {
        actorId: user.id,
        action: "create_booking",
        entityType: "Booking",
        entityId: booking.id,
        after: { status: booking.status, tableId: booking.tableId, guestCount: booking.guestCount },
      },
    ],
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
