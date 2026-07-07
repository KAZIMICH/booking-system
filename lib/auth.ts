import { hash, compare } from "bcryptjs";

import { BookingServiceError } from "./booking-service";
import { prisma } from "./prisma";

export async function registerUser({
  email,
  name,
  password,
}: {
  email: string;
  name: string;
  password: string;
}) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new BookingServiceError("CONFLICT", "Пользователь с таким email уже существует.");
  }

  const passwordHash = await hash(password, 12);

  const user = await prisma.user.create({
    data: { email, name, passwordHash, role: "user" },
    select: { id: true, email: true, name: true, role: true },
  });

  return user;
}

export async function loginUser({
  email,
  password,
}: {
  email: string;
  password: string;
}) {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    throw new BookingServiceError("FORBIDDEN", "Неверный email или пароль.");
  }

  const valid = await compare(password, user.passwordHash);
  if (!valid) {
    throw new BookingServiceError("FORBIDDEN", "Неверный email или пароль.");
  }

  const sessionToken = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: { userId: user.id, sessionToken, expiresAt },
  });

  return {
    sessionToken,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  };
}

export async function getSessionUser(sessionToken: string | undefined) {
  if (!sessionToken) return null;

  const session = await prisma.session.findFirst({
    where: { sessionToken, expiresAt: { gt: new Date() } },
    include: {
      user: { select: { id: true, email: true, name: true, role: true } },
    },
  });

  return session?.user ?? null;
}
