import Link from "next/link";

import {
  accountLabel,
  accountSlugs,
  getDashboardData,
  normalizeAccountSlug,
} from "../lib/booking-flow";
import {
  changeBookingStatusAction,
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
    ? "border-rose-400/40 bg-rose-500/15 text-rose-100"
    : "border-emerald-400/40 bg-emerald-500/15 text-emerald-100";
}

function bookingStatusLabel(status: string) {
  switch (status) {
    case "pending":
      return "В ожидании";
    case "confirmed":
      return "Подтверждена";
    case "cancelled":
      return "Отменена";
    default:
      return status;
  }
}

function notificationTypeLabel(type: string) {
  switch (type) {
    case "booking_created":
      return "Бронь создана";
    case "booking_confirmed":
      return "Бронь подтверждена";
    case "booking_cancelled":
      return "Бронь отменена";
    default:
      return type;
  }
}

function roleLabel(role: string) {
  switch (role) {
    case "user":
      return "Пользователь";
    case "admin":
      return "Администратор";
    case "super_admin":
      return "Суперадмин";
    default:
      return role;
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

  const accountSlug = normalizeAccountSlug(accountParam);
  const data = await getDashboardData(accountSlug);
  const flashMessage = typeof messageParam === "string" ? messageParam : null;
  const flashKind = typeof kindParam === "string" ? kindParam : "success";
  const isAdmin = data.account.role === "admin" || data.account.role === "super_admin";

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#23473a_0%,#102018_38%,#08110d_100%)] text-stone-50">
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <section className="overflow-hidden rounded-[2rem] border border-white/10 bg-white/6 p-6 shadow-2xl shadow-black/30 backdrop-blur-xl">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="mb-3 text-xs uppercase tracking-[0.35em] text-amber-200/80">
                Verde Marea
              </p>
              <h1 className="font-serif text-4xl leading-tight text-amber-50 sm:text-5xl">
                {accountLabel(data.account.slug)}
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-stone-200/90 sm:text-base">
                {isAdmin
                  ? "Администратор готовит слоты на ближайшие семь дней и управляет статусами броней. Пользовательский поток остаётся отдельно и не смешивается с админским."
                  : "Пользователь видит только доступные слоты, создаёт бронь и получает внутренние уведомления. Админский контур вынесен в отдельную зону."}
              </p>
            </div>

            <div className="grid gap-3 rounded-3xl border border-white/10 bg-black/20 p-4 text-sm text-stone-200 sm:min-w-[270px]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-stone-400">Текущий аккаунт</span>
                <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-200">
                  {accountLabel(data.account.slug)}
                </span>
              </div>
              <div>
                <div className="text-stone-400">Почта</div>
                <div className="font-medium text-stone-100">{data.account.email}</div>
              </div>
              <div>
                <div className="text-stone-400">Роль</div>
                <div className="font-medium text-stone-100">{roleLabel(data.account.role)}</div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            {accountSlugs.map((slug) => (
              <Link
                key={slug}
                href={`/?account=${slug}`}
                className={[
                  "rounded-full border px-4 py-2 text-sm transition",
                  slug === data.account.slug
                    ? "border-amber-300/60 bg-amber-300/15 text-amber-100"
                    : "border-white/10 bg-white/5 text-stone-200 hover:bg-white/10",
                ].join(" ")}
              >
                {accountLabel(slug)}
              </Link>
            ))}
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

            <section
              data-testid="my-bookings-zone"
              className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 backdrop-blur"
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-serif text-2xl text-amber-50">Мои брони</h2>
                  <p className="mt-1 text-sm text-stone-300">
                    {isAdmin
                      ? "Администратор видит брони в текущем режиме просмотра."
                      : "Показываются только ваши брони."}
                  </p>
                </div>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs uppercase tracking-[0.2em] text-stone-300">
                  {data.bookings.length}
                </span>
              </div>

              <div className="mt-5 grid gap-3">
                {data.bookings.map((booking) => (
                  <article key={booking.id} className="rounded-3xl border border-white/10 bg-black/20 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="font-medium text-stone-50">
                          {formatDateTime(booking.startsAt)} - {formatDateTime(booking.endsAt)}
                        </div>
                        <div className="mt-1 text-sm text-stone-400">
                          Стол {booking.table.name} · {booking.guestCount} гостей
                        </div>
                      </div>
                      <span className="rounded-full border border-amber-400/20 bg-amber-500/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-amber-100">
                        {bookingStatusLabel(booking.status)}
                      </span>
                    </div>
                  </article>
                ))}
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
                  <h2 className="font-serif text-2xl text-amber-50">Уведомления</h2>
                  <p className="mt-1 text-sm text-stone-300">
                    Внутренние сообщения остаются внутри аккаунта.
                  </p>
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

            {isAdmin ? (
              <section
                data-testid="admin-bookings-zone"
                className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 backdrop-blur"
              >
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-serif text-2xl text-amber-50">Брони администратора</h2>
                    <p className="mt-1 text-sm text-stone-300">
                      Подтверждайте или отменяйте брони в текущем сценарии.
                    </p>
                  </div>
                  <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-sky-100">
                    {data.bookings.length}
                  </span>
                </div>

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
                        <span className="rounded-full border border-amber-400/20 bg-amber-500/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-amber-100">
                          {bookingStatusLabel(booking.status)}
                        </span>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-3 border-t border-white/10 pt-4">
                        <form action={changeBookingStatusAction}>
                          <input type="hidden" name="account" value={data.account.slug} />
                          <input type="hidden" name="bookingId" value={booking.id} />
                          <input type="hidden" name="nextStatus" value="confirmed" />
                          <button className="rounded-full bg-emerald-300 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-200">
                            Подтвердить
                          </button>
                        </form>
                        <form action={changeBookingStatusAction}>
                          <input type="hidden" name="account" value={data.account.slug} />
                          <input type="hidden" name="bookingId" value={booking.id} />
                          <input type="hidden" name="nextStatus" value="cancelled" />
                          <button className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm text-stone-100 transition hover:bg-white/10">
                            Отменить
                          </button>
                        </form>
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
              <p className="mb-3 text-xs uppercase tracking-[0.35em] text-amber-200/80">
                Verde Marea
              </p>
              <h1 className="font-serif text-4xl leading-tight text-amber-50 sm:text-5xl">
                Рабочая область бронирования
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-stone-200/90 sm:text-base">
                Один локальный проект для двух рабочих зон: пользовательской и админской.
                Пользователь создаёт бронь, админ управляет слотами и статусами, а внутренние
                уведомления остаются в аккаунте.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/?account=guest"
                className="rounded-full bg-amber-300 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-200"
              >
                Открыть зону пользователя
              </Link>
              <Link
                href="/?account=admin"
                className="rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm text-stone-100 transition hover:bg-white/10"
              >
                Открыть зону администратора
              </Link>
            </div>
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-3">
          <InfoCard title="Формат" body="Локальный сценарий без внешних интеграций и без лишних экранов." />
          <InfoCard title="Горизонт" body="Слоты строятся только на ближайшие семь дней." />
          <InfoCard title="Уведомления" body="Создаются внутри аккаунта после брони и смены статуса." />
        </section>

        <section className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
          <article className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 backdrop-blur">
            <h2 className="font-serif text-2xl text-amber-50">Как проходит запись</h2>
            <div className="mt-5 grid gap-3">
              {[
                "Администратор готовит слот.",
                "Пользователь выбирает доступное время.",
                "Бронь создаётся с внутренним уведомлением.",
                "Администратор подтверждает или отменяет запись.",
                "Пользователь видит новый статус и сообщение.",
              ].map((item, index) => (
                <div key={item} className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <div className="text-xs uppercase tracking-[0.2em] text-stone-400">Шаг {index + 1}</div>
                  <div className="mt-1 text-sm text-stone-100">{item}</div>
                </div>
              ))}
            </div>
          </article>

          <article className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 backdrop-blur">
            <h2 className="font-serif text-2xl text-amber-50">Входы в систему</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {accountSlugs.map((slug) => (
                <Link
                  key={slug}
                  href={`/?account=${slug}`}
                  className="rounded-3xl border border-white/10 bg-black/20 p-4 transition hover:bg-white/10"
                >
                  <div className="text-xs uppercase tracking-[0.2em] text-stone-400">
                    {roleLabel(slug === "guest" ? "user" : slug)}
                  </div>
                  <div className="mt-2 font-medium text-stone-50">{accountLabel(slug)}</div>
                  <div className="mt-2 text-sm text-stone-300">
                    {slug === "guest"
                      ? "Видит доступные слоты, создаёт бронь и свои уведомления."
                      : slug === "admin"
                        ? "Управляет слотами и статусами броней."
                        : "Системная роль без отдельного сценария в этом уроке."}
                  </div>
                </Link>
              ))}
            </div>
          </article>
        </section>
      </div>
    </main>
  );
}

function InfoCard({ title, body }: { title: string; body: string }) {
  return (
    <article className="rounded-[1.5rem] border border-white/10 bg-white/6 p-5 backdrop-blur">
      <div className="text-xs uppercase tracking-[0.25em] text-amber-200/80">{title}</div>
      <div className="mt-2 text-sm leading-6 text-stone-200">{body}</div>
    </article>
  );
}

function MiniStat({
  title,
  value,
  hint,
}: {
  title: string;
  value: string;
  hint: string;
}) {
  return (
    <article className="rounded-3xl border border-white/10 bg-black/20 p-4">
      <div className="text-xs uppercase tracking-[0.25em] text-stone-400">{title}</div>
      <div className="mt-2 text-lg font-semibold text-stone-50">{value}</div>
      <div className="mt-1 text-sm text-stone-300">{hint}</div>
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
          <h2 className="font-serif text-2xl text-amber-50">Доступные слоты</h2>
          <p className="mt-1 text-sm text-stone-300">
            Слоты на ближайшие семь дней, которые можно забронировать.
          </p>
        </div>
        <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-emerald-100">
          {data.availableSlots.length} доступно
        </span>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <MiniStat title="Горизонт" value="7 дней" hint="Только ближайшие слоты" />
        <MiniStat title="Доступно" value={String(data.availableSlots.length)} hint="Можно забронировать" />
        <MiniStat title="Уведомления" value={String(data.notifications.length)} hint="Внутри аккаунта" />
      </div>

      <div className="mt-5 grid gap-3">
        {data.availableSlots.map((slot) => (
          <article key={slot.id} className="rounded-3xl border border-white/10 bg-black/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-medium text-stone-50">
                  {formatDateTime(slot.startsAt)} - {formatDateTime(slot.endsAt)}
                </div>
                <div className="mt-1 text-sm text-stone-400">
                  Внутренний слот для бронирования
                </div>
              </div>
              <div className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-emerald-100">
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
                  className="w-36 rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-stone-50 outline-none"
                  required
                />
              </label>
              <button className="rounded-full bg-amber-300 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-200">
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
          <h2 className="font-serif text-2xl text-amber-50">Слоты администратора</h2>
          <p className="mt-1 text-sm text-stone-300">
            Создание и редактирование слотов на ближайшие семь дней.
          </p>
        </div>
        <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-sky-100">
          {data.slots.length} слотов
        </span>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <MiniStat title="Создание" value="1 форма" hint="Новый слот за один шаг" />
        <MiniStat title="Редактирование" value={String(data.slots.length)} hint="Существующие слоты" />
        <MiniStat title="Статусы" value="pending / confirmed / cancelled" hint="Только серверные переходы" />
      </div>

      <form action={createSlotAction} className="mt-5 grid gap-3 rounded-3xl border border-white/10 bg-black/20 p-4">
        <input type="hidden" name="account" value={data.account.slug} />
        <input type="hidden" name="slotId" value="" />
        <div className="grid gap-3 md:grid-cols-2">
          <label className="grid gap-2 text-sm text-stone-200">
            <span>Начало</span>
            <input name="startsAt" type="datetime-local" className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-stone-50 outline-none" required />
          </label>
          <label className="grid gap-2 text-sm text-stone-200">
            <span>Конец</span>
            <input name="endsAt" type="datetime-local" className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-stone-50 outline-none" required />
          </label>
        </div>
        <label className="flex items-center gap-3 text-sm text-stone-200">
          <input name="isBookable" type="checkbox" defaultChecked className="h-4 w-4 rounded border-white/20 bg-transparent text-emerald-500" />
          Можно бронировать
        </label>
        <button className="w-fit rounded-full bg-amber-300 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-200">
          Создать слот
        </button>
      </form>

      <div className="mt-5 grid gap-3">
        {data.slots.map((slot) => (
          <article key={slot.id} className="rounded-3xl border border-white/10 bg-black/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-medium text-stone-50">
                  {formatDateTime(slot.startsAt)} - {formatDateTime(slot.endsAt)}
                </div>
                <div className="mt-1 text-sm text-stone-400">
                  {slot.isBookable ? "Можно бронировать" : "Недоступен"} · {slot.activeBookingCount} активных броней
                </div>
              </div>
              <span className="rounded-full border border-white/10 px-3 py-1 text-xs uppercase tracking-[0.2em] text-stone-300">
                {slot.id.slice(0, 8)}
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
                    className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-stone-50 outline-none"
                    required
                  />
                </label>
                <label className="grid gap-2 text-sm text-stone-200">
                  <span>Конец</span>
                  <input
                    name="endsAt"
                    type="datetime-local"
                    defaultValue={toInputValue(slot.endsAt)}
                    className="rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-stone-50 outline-none"
                    required
                  />
                </label>
              </div>
              <label className="flex items-center gap-3 text-sm text-stone-200">
                <input
                  name="isBookable"
                  type="checkbox"
                  defaultChecked={slot.isBookable}
                  className="h-4 w-4 rounded border-white/20 bg-transparent text-emerald-500"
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
