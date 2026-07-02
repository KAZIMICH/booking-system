import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#23473a_0%,#102018_38%,#08110d_100%)] text-stone-50">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col items-start justify-center gap-6 px-4 py-12 sm:px-6 lg:px-8">
        <p className="text-xs uppercase tracking-[0.35em] text-amber-200/80">Verde Marea</p>
        <h1 className="font-serif text-4xl text-amber-50">Страница не найдена</h1>
        <p className="max-w-xl text-sm leading-6 text-stone-200/90 sm:text-base">
          Запрошенный маршрут отсутствует. Вернитесь на стартовый экран или откройте рабочую зону
          пользователя или администратора.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/"
            className="rounded-full bg-amber-300 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-200"
          >
            На главную
          </Link>
          <Link
            href="/?account=guest"
            className="rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm text-stone-100 transition hover:bg-white/10"
          >
            Зона пользователя
          </Link>
        </div>
      </div>
    </main>
  );
}
