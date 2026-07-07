import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  getDashboardData,
  normalizeAccountSlug,
} from "../lib/booking-flow";
import { getSessionUser } from "../lib/auth";
import {
  cancelBookingAction,
  changeBookingStatusAction,
  changeUserRoleAction,
  createBookingAction,
  createSlotAction,
} from "./actions";

function toInputValue(date: Date) {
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

function flashTone(kind?: string) {
  return kind === "error"
    ? "border-danger/40 bg-danger/15 text-cream"
    : "border-success/40 bg-success/15 text-cream";
}

function bookingStatusBadgeClass(status: string) {
  switch (status) {
    case "pending":   return "border-gold/30 bg-gold/10 text-gold-soft";
    case "confirmed": return "border-success/30 bg-success/10 text-cream";
    case "cancelled": return "border-danger/30 bg-danger/10 text-cream";
    case "completed": return "border-verde/30 bg-verde/10 text-cream";
    case "no_show":   return "border-warning/30 bg-warning/10 text-cream";
    default:          return "border-white/10 bg-white/5 text-stone-300";
  }
}

function auditActionLabel(action: string) {
  switch (action) {
    case "create_booking":   return "Бронь создана";
    case "confirm_booking":  return "Бронь подтверждена";
    case "cancel_booking":   return "Бронь отменена";
    case "complete_booking": return "Бронь завершена";
    case "mark_no_show":     return "Отмечена неявка";
    case "create_user":      return "Пользователь создан";
    case "update_user":      return "Пользователь обновлён";
    case "change_role":      return "Роль изменена";
    case "update_table":     return "Стол обновлён";
    case "update_slot_rule": return "Правило слота обновлено";
    default:                 return action;
  }
}

function bookingStatusLabel(status: string) {
  switch (status) {
    case "pending":   return "В ожидании";
    case "confirmed": return "Подтверждена";
    case "cancelled": return "Отменена";
    case "completed": return "Завершена";
    case "no_show":   return "Неявка";
    default:          return status;
  }
}

function notificationTypeLabel(type: string) {
  switch (type) {
    case "booking_created":   return "Бронь создана";
    case "booking_confirmed": return "Бронь подтверждена";
    case "booking_cancelled": return "Бронь отменена";
    default:                  return type;
  }
}

function roleLabel(role: string) {
  switch (role) {
    case "user":        return "Пользователь";
    case "admin":       return "Администратор";
    case "super_admin": return "Суперадмин";
    default:            return role;
  }
}

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolvedSearchParams = (await searchParams) ?? {};
  const accountParam = Array.isArray(resolvedSearchParams.account)
    ? resolvedSearchParams.account[0]
    : resolvedSearchParams.account;
  const messageParam = Array.isArray(resolvedSearchParams.message)
    ? resolvedSearchParams.message[0]
    : resolvedSearchParams.message;
  const kindParam = Array.isArray(resolvedSearchParams.kind)
    ? resolvedSearchParams.kind[0]
    : resolvedSearchParams.kind;

  if (!accountParam) {
    return <LandingPage />;
  }

  const cookieStore = await cookies();
  const sessionToken = cookieStore.get("session_token")?.value;
  const sessionUser = await getSessionUser(sessionToken);

  if (!sessionUser) {
    redirect("/login");
  }

  const sessionSlug =
    sessionUser.role === "super_admin" ? "super_admin"
    : sessionUser.role === "admin" ? "admin"
    : "guest";

  if (normalizeAccountSlug(accountParam) !== sessionSlug) {
    redirect(`/?account=${sessionSlug}`);
  }

  const accountSlug = sessionSlug;
  const filterStatus = Array.isArray(resolvedSearchParams.filterStatus)
    ? resolvedSearchParams.filterStatus[0]
    : resolvedSearchParams.filterStatus;
  const filterDate = Array.isArray(resolvedSearchParams.filterDate)
    ? resolvedSearchParams.filterDate[0]
    : resolvedSearchParams.filterDate;
  const data = await getDashboardData(accountSlug, {
    status: filterStatus,
    date: filterDate,
  });
  const flashMessage = typeof messageParam === "string" ? messageParam : null;
  const flashKind = typeof kindParam === "string" ? kindParam : "success";
  const isSuperAdmin = data.account.role === "super_admin";
  const isAdmin = data.account.role === "admin" || isSuperAdmin;

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#23473a_0%,#102018_38%,#08110d_100%)] text-stone-50">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <section className="overflow-hidden rounded-[2rem] border border-white/10 bg-white/6 p-6 shadow-2xl shadow-black/30 backdrop-blur-xl">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="mb-3 text-xs uppercase tracking-[0.35em] text-gold/80">
                Verde Marea
              </p>
              <h1 className="font-serif text-4xl leading-tight text-cream sm:text-5xl">
                {isSuperAdmin
                  ? "Панель суперадминистратора"
                  : isAdmin
                    ? "Панель управления"
                    : "Личный кабинет"}
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-stone-200/90 sm:text-base">
                {isSuperAdmin
                  ? "Управление слотами, бронированиями и ролями пользователей."
                  : isAdmin
                    ? "Управление расписанием и бронированиями гостей."
                    : "Запись на ужин в ресторане Verde Marea."}
              </p>
            </div>

            <div className="grid gap-3 rounded-3xl border border-white/10 bg-black/20 p-4 text-sm text-stone-200 sm:min-w-[270px]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-stone-400">Роль</span>
                <span className="rounded-full border border-success/30 bg-success/15 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-cream">
                  {roleLabel(data.account.role)}
                </span>
              </div>
              <div>
                <div className="text-stone-400">Почта</div>
                <div className="font-medium text-stone-100">{data.account.email}</div>
              </div>
            </div>
          </div>

          {flashMessage ? (
            <div className={`mt-6 rounded-2xl border px-4 py-3 text-sm ${flashTone(flashKind)}`}>
              {flashMessage}
            </div>
          ) : null}
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="grid gap-6">
            {isAdmin ? <AdminZone data={data} /> : <UserZone data={data} />}
            {isSuperAdmin ? <SuperAdminZone data={data} /> : null}

            <section
              data-testid="my-bookings-zone"
              className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 backdrop-blur"
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif text-2xl text-cream">Мои брони</h2>
                  <p className="mt-1 text-sm text-stone-300">Ваши активные бронирования.</p>
                </div>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs uppercase tracking-[0.2em] text-stone-300">
                  {data.bookings.length}
                </span>
              </div>

              <div className="mt-5 grid gap-3">
                {data.bookings.map((booking) => {
                  const canCancel =
                    (booking.status === "pending" || booking.status === "confirmed") &&
                    booking.startsAt.getTime() - Date.now() > 3 * 60 * 60 * 1000;
                  return (
                    <article key={booking.id} className="rounded-3xl border border-white/10 bg-black/20 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="font-medium text-stone-50">
                            {formatDateTime(booking.startsAt)} — {formatDateTime(booking.endsAt)}
                          </div>
                          <div className="mt-1 text-sm text-stone-400">
                            Стол {booking.table.name} · {booking.guestCount} гостей
                          </div>
                        </div>
                        <span className={`rounded-full border px-3 py-1 text-xs uppercase tracking-[0.2em] ${bookingStatusBadgeClass(booking.status)}`}>
                          {bookingStatusLabel(booking.status)}
                        </span>
                      </div>
                      {!isAdmin && canCancel ? (
                        <div className="mt-4 border-t border-white/10 pt-4">
                          <form action={cancelBookingAction}>
                            <input type="hidden" name="account" value={data.account.slug} />
                            <input type="hidden" name="bookingId" value={booking.id} />
                            <button className="rounded-full border border-danger/30 bg-danger/10 px-4 py-2 text-sm text-cream transition hover:bg-danger/20">
                              Отменить бронь
                            </button>
                          </form>
                        </div>
                      ) : null}
                    </article>
                  );
                })}
                {data.bookings.length === 0 ? (
                  <div className="rounded-3xl border border-dashed border-white/15 bg-black/10 p-6 text-sm text-stone-300">
                    Пока нет броней.
                  </div>
                ) : null}
              </div>
            </section>
          </div>

          <div className="grid gap-6">
            <section
              data-testid="notifications-zone"
              className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 backdrop-blur"
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif text-2xl text-cream">Уведомления</h2>
                  <p className="mt-1 text-sm text-stone-300">Уведомления о статусах ваших броней.</p>
                </div>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs uppercase tracking-[0.2em] text-stone-300">
                  {data.notifications.length}
                </span>
              </div>

              <div className="mt-5 grid gap-3">
                {data.notifications.map((notification) => (
                  <article key={notification.id} className="rounded-3xl border border-white/10 bg-black/20 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-medium text-stone-50">{notification.title}</div>
                        <div className="mt-1 text-sm text-stone-300">{notification.body}</div>
                      </div>
                      <span className="rounded-full border border-white/10 px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-stone-300">
                        {notificationTypeLabel(notification.type)}
                      </span>
                    </div>
                  </article>
                ))}
                {data.notifications.length === 0 ? (
                  <div className="rounded-3xl border border-dashed border-white/15 bg-black/10 p-6 text-sm text-stone-300">
                    Пока нет уведомлений.
                  </div>
                ) : null}
              </div>
            </section>

            {isAdmin ? <AuditLogZone data={data} /> : null}

            {isAdmin ? (
              <section
                data-testid="admin-bookings-zone"
                className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 backdrop-blur"
              >
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-serif text-2xl text-cream">Брони администратора</h2>
                    <p className="mt-1 text-sm text-stone-300">Управляйте бронированиями гостей.</p>
                  </div>
                  <span className="rounded-full border border-verde/30 bg-verde/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-cream">
                    {data.bookings.length}
                  </span>
                </div>

                <form method="get" action="/" className="mt-4 flex flex-wrap items-end gap-3">
                  <input type="hidden" name="account" value={data.account.slug} />
                  <label className="grid gap-1.5 text-sm text-stone-300">
                    <span>Статус</span>
                    <select
                      name="filterStatus"
                      defaultValue={filterStatus ?? ""}
                      className="rounded-2xl border border-white/10 bg-black/40 px-3 py-2 text-stone-50 outline-none"
                    >
                      <option value="">Все статусы</option>
                      <option value="pending">В ожидании</option>
                      <option value="confirmed">Подтверждена</option>
                      <option value="cancelled">Отменена</option>
                      <option value="completed">Завершена</option>
                      <option value="no_show">Неявка</option>
                    </select>
                  </label>
                  <label className="grid gap-1.5 text-sm text-stone-300">
                    <span>Дата</span>
                    <input
                      type="date"
                      name="filterDate"
                      defaultValue={filterDate ?? ""}
                      className="rounded-2xl border border-white/10 bg-black/40 px-3 py-2 text-stone-50 outline-none"
                    />
                  </label>
                  <button
                    type="submit"
                    className="rounded-full bg-verde px-4 py-2 text-sm font-semibold text-cream transition hover:bg-verde-soft"
                  >
                    Применить
                  </button>
                  {(filterStatus || filterDate) ? (
                    <a
                      href={`/?account=${data.account.slug}`}
                      className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm text-stone-300 transition hover:bg-white/10"
                    >
                      Сбросить
                    </a>
                  ) : null}
                </form>

                <div className="mt-5 grid gap-3">
                  {data.bookings.map((booking) => (
                    <article key={booking.id} className="rounded-3xl border border-white/10 bg-black/20 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="font-medium text-stone-50">{booking.user.email}</div>
                          <div className="mt-1 text-sm text-stone-400">
                            {formatDateTime(booking.startsAt)} · Стол {booking.table.name}
                          </div>
                        </div>
                        <span className={`rounded-full border px-3 py-1 text-xs uppercase tracking-[0.2em] ${bookingStatusBadgeClass(booking.status)}`}>
                          {bookingStatusLabel(booking.status)}
                        </span>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-3 border-t border-white/10 pt-4">
                        {booking.status === "pending" ? (
                          <form action={changeBookingStatusAction}>
                            <input type="hidden" name="account" value={data.account.slug} />
                            <input type="hidden" name="bookingId" value={booking.id} />
                            <input type="hidden" name="nextStatus" value="confirmed" />
                            <button className="rounded-full bg-gold px-4 py-2 text-sm font-semibold text-ink transition hover:bg-gold-soft">
                              Подтвердить
                            </button>
                          </form>
                        ) : null}
                        {(booking.status === "pending" || booking.status === "confirmed") ? (
                          <form action={changeBookingStatusAction}>
                            <input type="hidden" name="account" value={data.account.slug} />
                            <input type="hidden" name="bookingId" value={booking.id} />
                            <input type="hidden" name="nextStatus" value="cancelled" />
                            <button className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm text-stone-100 transition hover:bg-white/10">
                              Отменить
                            </button>
                          </form>
                        ) : null}
                        {booking.status === "confirmed" ? (
                          <>
                            <form action={changeBookingStatusAction}>
                              <input type="hidden" name="account" value={data.account.slug} />
                              <input type="hidden" name="bookingId" value={booking.id} />
                              <input type="hidden" name="nextStatus" value="completed" />
                              <button className="rounded-full border border-verde/30 bg-verde/10 px-4 py-2 text-sm text-cream transition hover:bg-verde/20">
                                Завершить
                              </button>
                            </form>
                            <form action={changeBookingStatusAction}>
                              <input type="hidden" name="account" value={data.account.slug} />
                              <input type="hidden" name="bookingId" value={booking.id} />
                              <input type="hidden" name="nextStatus" value="no_show" />
                              <button className="rounded-full border border-warning/30 bg-warning/10 px-4 py-2 text-sm text-cream transition hover:bg-warning/20">
                                Неявка
                              </button>
                            </form>
                          </>
                        ) : null}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        </section>
      </div>
    </main>
  );
}

function LandingPage() {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#23473a_0%,#102018_38%,#08110d_100%)] text-stone-50">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <section className="overflow-hidden rounded-[2rem] border border-white/10 bg-white/6 p-6 shadow-2xl shadow-black/30 backdrop-blur-xl">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="mb-3 text-xs uppercase tracking-[0.35em] text-gold/80">
                Verde Marea
              </p>
              <h1 className="font-serif text-4xl leading-tight text-cream sm:text-5xl">
                Бронирование столов
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-stone-200/90 sm:text-base">
                Выберите удобное время, укажите количество гостей — и мы подготовим всё для
                вашего визита.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/login"
                className="rounded-full bg-verde px-5 py-2.5 text-sm font-semibold text-cream transition hover:bg-verde-soft"
              >
                Войти
              </Link>
              <Link
                href="/register"
                className="rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm text-stone-100 transition hover:bg-white/10"
              >
                Зарегистрироваться
              </Link>
            </div>
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <InfoCard title="Время работы" body="Вторник — воскресенье, 12:00–21:00." />
          <InfoCard title="Расписание" body="Доступные столы на ближайшие две недели." />
          <InfoCard title="Подтверждение" body="Администратор подтверждает бронь и уведомляет вас." />
        </section>

      </div>
    </main>
  );
}

function InfoCard({ title, body }: { title: string; body: string }) {
  return (
    <article className="rounded-[1.5rem] border border-white/10 bg-white/6 p-5 backdrop-blur">
      <div className="text-xs uppercase tracking-[0.25em] text-gold/80">{title}</div>
      <div className="mt-2 text-sm leading-6 text-stone-200">{body}</div>
    </article>
  );
}

function UserZone({
  data,
}: {
  data: Awaited<ReturnType<typeof getDashboardData>>;
}) {
  return (
    <section
      data-testid="user-slots-zone"
      className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 backdrop-blur"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl text-cream">Доступные слоты</h2>
          <p className="mt-1 text-sm text-stone-300">
            Слоты на ближайшие 14 дней, которые можно забронировать.
          </p>
        </div>
        <span className="rounded-full border border-success/30 bg-success/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-cream">
          {data.availableSlots.length} доступно
        </span>
      </div>

      <div className="mt-5 grid gap-3">
        {data.availableSlots.map((slot) => (
          <article key={slot.id} className="rounded-3xl border border-white/10 bg-black/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-medium text-stone-50">
                  {formatDateTime(slot.startsAt)} — {formatDateTime(slot.endsAt)}
                </div>
                <div className="mt-1 text-sm text-stone-400">90 минут</div>
              </div>
              <div className="rounded-full border border-success/20 bg-success/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-cream">
                Свободно
              </div>
            </div>

            <form action={createBookingAction} className="mt-4 flex flex-col gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-end">
              <input type="hidden" name="account" value={data.account.slug} />
              <input type="hidden" name="slotId" value={slot.id} />
              <label className="grid gap-2 text-sm text-stone-200">
                <span>Количество гостей</span>
                <input
                  name="guestCount"
                  type="number"
                  min={1}
                  max={10}
                  defaultValue={2}
                  className="w-36 rounded-2xl border border-white/10 bg-black/40 px-4 py-2.5 text-stone-50 outline-none"
                  required
                />
              </label>
              <button className="rounded-full bg-verde px-5 py-2.5 text-sm font-semibold text-cream transition hover:bg-verde-soft">
                Создать бронь
              </button>
            </form>
          </article>
        ))}
        {data.availableSlots.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-black/10 p-6 text-sm text-stone-300">
            Сейчас нет доступных слотов.
          </div>
        ) : null}
      </div>
    </section>
  );
}

function SuperAdminZone({
  data,
}: {
  data: Awaited<ReturnType<typeof getDashboardData>>;
}) {
  const users = data.users ?? [];

  return (
    <section
      data-testid="super-admin-zone"
      className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 backdrop-blur"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl text-cream">Управление ролями</h2>
          <p className="mt-1 text-sm text-stone-300">
            Только суперадминистратор может повышать и понижать роли пользователей.
          </p>
        </div>
        <span className="rounded-full border border-gold/30 bg-gold/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-gold-soft">
          {users.length} пользователей
        </span>
      </div>

      <div className="mt-5 grid gap-3">
        {users.map((user) => (
          <article key={user.id} className="rounded-3xl border border-white/10 bg-black/20 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-medium text-stone-50">{user.name ?? user.email}</div>
                <div className="mt-1 text-sm text-stone-400">{user.email}</div>
              </div>
              <span className={[
                "rounded-full border px-3 py-1 text-xs uppercase tracking-[0.2em]",
                user.role === "admin"
                  ? "border-verde/30 bg-verde/10 text-cream"
                  : "border-white/10 bg-white/5 text-stone-300",
              ].join(" ")}>
                {roleLabel(user.role)}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-3 border-t border-white/10 pt-4">
              {user.role === "user" ? (
                <form action={changeUserRoleAction}>
                  <input type="hidden" name="account" value={data.account.slug} />
                  <input type="hidden" name="targetUserId" value={user.id} />
                  <input type="hidden" name="toRole" value="admin" />
                  <button className="rounded-full bg-verde px-4 py-2 text-sm font-semibold text-cream transition hover:bg-verde-soft">
                    Повысить до администратора
                  </button>
                </form>
              ) : (
                <form action={changeUserRoleAction}>
                  <input type="hidden" name="account" value={data.account.slug} />
                  <input type="hidden" name="targetUserId" value={user.id} />
                  <input type="hidden" name="toRole" value="user" />
                  <button className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm text-stone-100 transition hover:bg-white/10">
                    Понизить до пользователя
                  </button>
                </form>
              )}
            </div>
          </article>
        ))}
        {users.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-black/10 p-6 text-sm text-stone-300">
            Нет пользователей для управления.
          </div>
        ) : null}
      </div>
    </section>
  );
}

function AdminZone({
  data,
}: {
  data: Awaited<ReturnType<typeof getDashboardData>>;
}) {
  return (
    <section
      data-testid="admin-slots-zone"
      className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 backdrop-blur"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl text-cream">Слоты администратора</h2>
          <p className="mt-1 text-sm text-stone-300">
            Создание и редактирование слотов на ближайшие 14 дней.
          </p>
        </div>
        <span className="rounded-full border border-verde/30 bg-verde/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-cream">
          {data.slots.length} слотов
        </span>
      </div>

      <form action={createSlotAction} className="mt-5 grid gap-3 rounded-3xl border border-white/10 bg-black/20 p-4">
        <input type="hidden" name="account" value={data.account.slug} />
        <input type="hidden" name="slotId" value="" />
        <div className="grid gap-3 md:grid-cols-2">
          <label className="grid gap-2 text-sm text-stone-200">
            <span>Начало</span>
            <input name="startsAt" type="datetime-local" className="rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-stone-50 outline-none" required />
          </label>
          <label className="grid gap-2 text-sm text-stone-200">
            <span>Конец</span>
            <input name="endsAt" type="datetime-local" className="rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-stone-50 outline-none" required />
          </label>
        </div>
        <label className="flex items-center gap-3 text-sm text-stone-200">
          <input name="isBookable" type="checkbox" defaultChecked className="h-4 w-4 rounded border-white/20 bg-transparent" />
          Можно бронировать
        </label>
        <button className="w-fit rounded-full bg-verde px-5 py-2 text-sm font-semibold text-cream transition hover:bg-verde-soft">
          Создать слот
        </button>
      </form>

      <div className="mt-5 grid gap-3">
        {data.slots.map((slot) => (
          <article key={slot.id} className="rounded-3xl border border-white/10 bg-black/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-medium text-stone-50">
                  {formatDateTime(slot.startsAt)} — {formatDateTime(slot.endsAt)}
                </div>
                <div className="mt-1 text-sm text-stone-400">
                  {slot.isBookable ? "Можно бронировать" : "Недоступен"} · {slot.activeBookingCount} активных броней
                </div>
              </div>
              <span className={[
                "rounded-full border px-3 py-1 text-xs uppercase tracking-[0.2em]",
                slot.isBookable
                  ? "border-success/20 bg-success/10 text-cream"
                  : "border-white/10 bg-white/5 text-stone-400",
              ].join(" ")}>
                {slot.isBookable ? "Доступен" : "Закрыт"}
              </span>
            </div>

            <form action={createSlotAction} className="mt-4 grid gap-3 border-t border-white/10 pt-4">
              <input type="hidden" name="account" value={data.account.slug} />
              <input type="hidden" name="slotId" value={slot.id} />
              <div className="grid gap-3 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-stone-200">
                  <span>Начало</span>
                  <input
                    name="startsAt"
                    type="datetime-local"
                    defaultValue={toInputValue(slot.startsAt)}
                    className="rounded-2xl border border-white/10 bg-black/40 px-4 py-2.5 text-stone-50 outline-none"
                    required
                  />
                </label>
                <label className="grid gap-2 text-sm text-stone-200">
                  <span>Конец</span>
                  <input
                    name="endsAt"
                    type="datetime-local"
                    defaultValue={toInputValue(slot.endsAt)}
                    className="rounded-2xl border border-white/10 bg-black/40 px-4 py-2.5 text-stone-50 outline-none"
                    required
                  />
                </label>
              </div>
              <label className="flex items-center gap-3 text-sm text-stone-200">
                <input
                  name="isBookable"
                  type="checkbox"
                  defaultChecked={slot.isBookable}
                  className="h-4 w-4 rounded border-white/20 bg-transparent"
                />
                Можно бронировать
              </label>
              <button className="w-fit rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm text-stone-100 transition hover:bg-white/10">
                Обновить слот
              </button>
            </form>
          </article>
        ))}
      </div>
    </section>
  );
}

function AuditLogZone({
  data,
}: {
  data: Awaited<ReturnType<typeof getDashboardData>>;
}) {
  const entries = data.auditLog ?? [];

  return (
    <section
      data-testid="audit-log-zone"
      className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 backdrop-blur"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl text-cream">История изменений</h2>
          <p className="mt-1 text-sm text-stone-300">
            Действия по бронированиям и ролям пользователей.
          </p>
        </div>
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs uppercase tracking-[0.2em] text-stone-300">
          {entries.length}
        </span>
      </div>

      <div className="mt-5 grid gap-2">
        {entries.map((entry) => (
          <div key={entry.id} className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-sm font-medium text-stone-100">
                  {auditActionLabel(entry.action)}
                </div>
                <div className="mt-0.5 text-xs text-stone-400">
                  {entry.actor?.name ?? entry.actor?.email ?? "—"}
                  {" · "}
                  {entry.entityType}
                </div>
              </div>
              <time className="shrink-0 text-xs text-stone-500">
                {formatDateTime(entry.createdAt)}
              </time>
            </div>
          </div>
        ))}
        {entries.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/15 bg-black/10 p-6 text-sm text-stone-300">
            История изменений пуста.
          </div>
        ) : null}
      </div>
    </section>
  );
}
