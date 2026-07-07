import { z } from "zod";

export const CreateSlotSchema = z.object({
  account: z.string().min(1),
  slotId: z.string().optional(),
  startsAt: z.string().min(1, "Укажите начало слота"),
  endsAt: z.string().min(1, "Укажите конец слота"),
  isBookable: z
    .string()
    .optional()
    .transform((v) => v === "on"),
});

export const CreateBookingSchema = z.object({
  account: z.string().min(1),
  slotId: z.string().cuid("Неверный идентификатор слота"),
  guestCount: z
    .string()
    .transform((v) => parseInt(v, 10))
    .pipe(z.number().int().min(1, "Минимум 1 гость").max(20, "Максимум 20 гостей")),
});

export const ChangeBookingStatusSchema = z.object({
  account: z.string().min(1),
  bookingId: z.string().cuid("Неверный идентификатор брони"),
  nextStatus: z.enum(["confirmed", "cancelled", "completed", "no_show"], {
    errorMap: () => ({ message: "Недопустимый статус брони" }),
  }),
});

export const ChangeUserRoleSchema = z.object({
  account: z.string().min(1),
  targetUserId: z.string().cuid("Неверный идентификатор пользователя"),
  toRole: z.enum(["user", "admin"], {
    errorMap: () => ({ message: "Недопустимая роль" }),
  }),
});

export const RegisterSchema = z.object({
  email: z.string().email("Введите корректный email"),
  name: z.string().min(1, "Введите имя").max(100, "Имя не более 100 символов"),
  password: z.string().min(6, "Пароль не менее 6 символов"),
});

export const CancelBookingSchema = z.object({
  account: z.string().min(1),
  bookingId: z.string().cuid("Неверный идентификатор брони"),
});

export const LoginSchema = z.object({
  email: z.string().email("Введите корректный email"),
  password: z.string().min(1, "Введите пароль"),
});

export function parseFormData<T extends z.ZodTypeAny>(
  schema: T,
  formData: FormData,
): z.infer<T> {
  const raw = Object.fromEntries(formData.entries());
  const result = schema.safeParse(raw);
  if (!result.success) {
    const first = result.error.errors[0];
    throw new Error(first?.message ?? "Ошибка валидации данных.");
  }
  return result.data;
}
