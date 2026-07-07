# Журнал проверок и исправлений

## 2026-07-07 (сессия 2)

### Доработки по результатам второго прохода по task.md

---

**Zod-валидация форм**

Проблема: все Server Actions принимали сырой `FormData` без схемной проверки; Zod был установлен, но не использовался.

Исправления:
- Создан `lib/schemas.ts` с семью схемами: `CreateSlotSchema`, `CreateBookingSchema`, `ChangeBookingStatusSchema`, `ChangeUserRoleSchema`, `CancelBookingSchema`, `RegisterSchema`, `LoginSchema`
- Добавлена вспомогательная функция `parseFormData<T>()`, которая парсит `FormData` через Zod и пробрасывает первую ошибку валидации
- Все Server Actions в `app/actions.ts` обновлены на `parseFormData()`

Статус: исправлено ✓

---

**Самостоятельная отмена брони пользователем**

Проблема: серверная логика `cancelOwnBooking` существовала в `booking-service.ts`, но не была подключена к UI.

Исправления:
- Добавлена `cancelUserBooking()` в `lib/booking-flow.ts`
- Добавлен `cancelBookingAction` в `app/actions.ts` с `CancelBookingSchema`
- Добавлена кнопка «Отменить» в раздел «Мои брони» в `app/page.tsx`

Статус: исправлено ✓

---

**Статусы `completed` и `no_show` в административном контуре**

Проблема: `changeBookingStatus` и UI обрабатывали только `confirmed` и `cancelled`; переходы в `completed` и `no_show` отсутствовали.

Исправления:
- `changeBookingStatus` в `lib/booking-flow.ts` дополнен ветками для `completed` и `no_show`
- Добавлены кнопки «Завершить» и «Неявка» в карточку брони в `app/page.tsx`

Статус: исправлено ✓

---

**AuditLog в интерфейсе**

Проблема: история изменений собиралась в БД, но не отображалась в UI.

Исправления:
- `getDashboardData` загружает `auditLog` (последние 50 записей) для ролей `admin` и `super_admin`
- Добавлен тип `auditLog` в `DashboardData`
- Добавлен компонент `AuditLogZone` в `app/page.tsx` с таблицей записей

Статус: исправлено ✓

---

**Замена хардкодных цветов на дизайн-токены**

Проблема: `app/page.tsx`, `app/login/page.tsx`, `app/register/page.tsx` использовали `amber-*`, `rose-*`, `emerald-*`, `sky-*`, `violet-*` вне системы токенов Verde Marea.

Исправления в трёх файлах:
- `text-amber-50` → `text-cream`, `text-amber-200/80` → `text-gold/80`
- `bg-amber-300 text-slate-950 hover:bg-amber-200` → `bg-verde text-cream hover:bg-verde-soft`
- `text-amber-300 hover:text-amber-200` → `text-gold hover:text-gold-soft`
- `border-rose-*/bg-rose-*` → `border-danger/*/bg-danger/*`
- `border-emerald-*/bg-emerald-*` → `border-success/*/bg-success/*`
- `border-violet-*/bg-violet-*` → `border-gold/*/bg-gold/*`
- `border-sky-*/bg-sky-*` → `border-verde/*/bg-verde/*`
- Добавлена функция `bookingStatusBadgeClass()` для единообразных бейджей статусов
- Фон полей ввода: `bg-slate-950/70` → `bg-black/40`

Статус: исправлено ✓

---

**Исправления E2E-тестов**

Проблемы:
- Тест создавал слот 13:00–15:00 (120 мин) — нарушение длины 90 мин и выравнивания сетки
- Seed накапливал пользователей от ручного тестирования регистрации (5 вместо 3)
- Seed удалял только уведомления типа `booking_created`, оставляя `booking_confirmed` от ручных сессий

Исправления:
- `tests/booking-flow.e2e.test.ts`: слот изменён на 12:00–13:30 (90 мин, корректная сетка)
- `prisma/seed.ts`: добавлен `deleteMany({ where: { email: { notIn: seedEmails } } })` в начало `main()`
- `prisma/seed.ts`: удаление уведомлений изменено на `deleteMany({ where: { userId: user.id } })`

Статус: исправлено ✓, все 4 теста зелёные

---

## 2026-07-07 (сессия 1)

### Аудит проекта по критериям задания

Проведена проверка проекта на соответствие task.md. Выявлены и устранены следующие расхождения:

---

**Правила доступности окон**

Проблемы:
- `horizonDays = 7` вместо требуемых 14
- Дни недели (вт–вс) не проверялись
- Шаг 90 минут не проверялся (только длина слота)
- Диапазон 12:00–21:00 не проверялся
- Горизонт проверялся по `endsAt`, должен по `startsAt`

Исправления в `lib/booking-flow.ts`:
- `horizonDays` изменён с 7 на 14
- `assertSlotWindow` дополнен проверками: день недели (понедельник запрещён), диапазон 12:00–21:00, выравнивание по 90-минутной сетке, горизонт по `startsAt`
- Добавлена `isValidSlotWindow` для фильтрации `availableSlots`
- Хардкод «семь дней» заменён на «14 дней» в четырёх местах `page.tsx`

Статус: исправлено ✓

---

**Регистрация и вход**

Проблема: формы входа и регистрации отсутствовали; `bcryptjs` не использовался в UI-потоке.

Исправления:
- Создан `lib/auth.ts`: `registerUser` (bcryptjs.hash 12 rounds), `loginUser` (bcryptjs.compare), `getSessionUser`
- Созданы `app/login/page.tsx` и `app/register/page.tsx`
- Добавлены `loginAction` и `registerAction` в `app/actions.ts`
- После входа устанавливается cookie `session_token`, редирект по роли

Статус: исправлено ✓

---

**Управление ролями через super_admin**

Проблема: функции смены ролей и UI для super_admin отсутствовали.

Исправления:
- Добавлена `changeUserRole` в `lib/booking-service.ts`: проверка `super_admin`, запрет смены роли `super_admin`, транзакция с `RoleChange` + `AuditLog` + `Notification`
- Добавлена `changeUserRoleForAccount` в `lib/booking-flow.ts`
- Добавлен `changeUserRoleAction` в `app/actions.ts`
- Добавлен `SuperAdminZone` в `app/page.tsx`

Статус: исправлено ✓

---

**Фильтры в списке бронирований**

Проблема: список бронирований в админке не поддерживал фильтрацию.

Исправления:
- `getDashboardData` принимает `filters?: { status?, date? }`, применяет их в Prisma-запросе
- В `page.tsx` читаются `filterStatus` и `filterDate` из URL-параметров
- Форма фильтров `method="get"` добавлена в секцию «Брони администратора»

Статус: исправлено ✓

---

**Разграничение admin / super_admin в интерфейсе**

Проблема: `super_admin` видел только `SuperAdminZone` вместо admin-функций + управления ролями.

Исправления:
- `AdminZone` показывается и `admin` и `super_admin`
- `SuperAdminZone` показывается только `super_admin` (под `AdminZone`)
- Описание в хедере различается для каждой роли

Статус: исправлено ✓

---

**Цвета и шрифты (первичная настройка)**

Проблема: `tailwind.config.ts` был пустым; шрифты из `design.md` не подключены.

Исправления:
- Добавлены токены в `tailwind.config.ts`: `verde`, `gold`, `cream`, `ink` и вспомогательные
- Подключены `Cormorant_Garamond` и `Manrope` через `next/font/google` в `layout.tsx`
- `globals.css` обновлён: `font-family` через `var(--font-manrope)`

Статус: исправлено ✓

---

**Прочие исправления**

- Уведомление в seed было на английском (`"Booking created"`) — заменено на русское
- На лендинге было два места входа — удалено дублирование, оставлены только «Войти» / «Зарегистрироваться»
- Карточки ролей на лендинге стали некликабельными (`div` вместо `Link`)
