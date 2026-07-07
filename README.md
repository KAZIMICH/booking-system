# Verde Marea — система бронирования столов

Локальная система бронирования столов для ресторана Verde Marea.
Стек: Next.js 15, React 19, TypeScript, Tailwind CSS, Zod, Prisma 6, PostgreSQL, bcryptjs.

## Требования к окружению

- Node.js 20+
- npm
- PostgreSQL (локальный)

## Быстрый старт

```bash
# 1. Установить зависимости
npm install

# 2. Создать .env на основе примера и указать свою DATABASE_URL
cp .env.example .env

# 3. Применить миграции
npm run db:migrate

# 4. Заполнить базу контрольными данными
npm run db:seed

# 5. Запустить приложение
npm run dev
```

Приложение будет доступно на `http://localhost:3000`.

## Конфигурация

В корне нужен файл `.env` с переменной:

```text
DATABASE_URL=postgresql://postgres:<password>@localhost:5432/verdemarea?schema=public
```

## Тестовые учётные данные

Seed создаёт трёх пользователей. Пароль у всех одинаковый:

| Роль | Email | Пароль |
| --- | --- | --- |
| Пользователь | guest@verdemarea.local | password123 |
| Администратор | admin@verdemarea.local | password123 |
| Суперадминистратор | superadmin@verdemarea.local | password123 |

Для создания собственного пользователя — использовать форму `/register`.

## Сценарий базовой локальной проверки

1. Открыть `http://localhost:3000/` — отобразится лендинг.
2. Перейти на `/login`, войти как `admin@verdemarea.local` / `password123`.
3. Создать слот (вт–вс, 12:00–21:00, длительность 90 мин, горизонт 14 дней).
4. Выйти. Войти как `guest@verdemarea.local` / `password123`.
5. Выбрать доступный слот, указать количество гостей, создать бронь.
6. Проверить раздел «Мои брони» и «Уведомления».
7. Выйти. Войти как `admin@verdemarea.local`.
8. Найти бронь в списке «Брони администратора», подтвердить её.
9. Войти как `guest` — убедиться, что статус изменился и появилось новое уведомление.
10. Войти как `superadmin@verdemarea.local` / `password123`.
11. В разделе «Управление ролями» повысить `guest` до администратора и понизить обратно.
12. Проверить раздел «История изменений» — все действия должны быть зафиксированы.

## База данных

Prisma-схема: `prisma/schema.prisma`.

Сущности: `User`, `Table`, `Slot`, `Booking`, `Notification`, `AuditLog`, `RoleChange`, `Session`.

Статусы брони: `pending`, `confirmed`, `cancelled`, `completed`, `no_show`.

```bash
npm run db:migrate   # применить миграции
npm run db:seed      # заполнить контрольными данными
npm run db:studio    # открыть Prisma Studio
```

## Проверка

```bash
npm run lint              # линтинг без ошибок
npm run test              # 4 сервисных теста
npm run build             # production-сборка
npm run test:e2e:browser  # браузерный сценарий (требует запущенного dev)
```

## Безопасное обновление после изменений схемы или логики

При изменении `prisma/schema.prisma` или серверной логики выполнить последовательно:

```bash
npm run db:migrate
npm run db:seed
npm run test
npm run build
```

Если `db:migrate` требует разрешения конфликта — остановиться, изучить diff миграции и убедиться, что данные не потеряются. Не запускать `db:seed` до успешного применения миграции. После изменения ролевой логики дополнительно прогнать `npm run test:e2e:browser`.

## Структура проекта

```
app/          — страницы, layout, server actions, loading state
lib/          — booking-service, booking-flow, auth, schemas, prisma
prisma/       — schema.prisma, migrations/, seed.ts
tests/        — сервисные и браузерные тесты
scripts/      — вспомогательные скрипты
```

## Артефакты проекта

| Файл | Назначение |
| --- | --- |
| `spec.md` | Продуктовый контракт и ограничения |
| `Plan.md` | План реализации с чекбоксами |
| `AGENTS.md` | Правила работы с ИИ |
| `design.md` | Визуальная система Verde Marea |
| `role-matrix.md` | Матрица ролей и разрешённых действий |
| `booking-statuses.md` | Машина состояний бронирования |
| `data-contract.md` | Контракт данных и инварианты |
| `checklist.md` | Чек-лист локальной приёмки |
| `journal.md` | Журнал проверок и исправлений |
| `.env.example` | Пример конфигурации окружения |

## Ограничения

- Проект работает только локально.
- Внешние уведомления, email, SMS, OAuth, payment, calendar и публичный деплой не реализованы.
