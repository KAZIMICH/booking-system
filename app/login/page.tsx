import Link from "next/link";

import { loginAction } from "../actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | undefined>>;
}) {
  const params = (await searchParams) ?? {};
  const error = params.error;
  const registered = params.registered;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,#23473a_0%,#102018_38%,#08110d_100%)] px-4 text-stone-50">
      <div className="w-full max-w-md">
        <div className="rounded-[2rem] border border-white/10 bg-white/6 p-8 shadow-2xl shadow-black/30 backdrop-blur-xl">
          <p className="mb-3 text-xs uppercase tracking-[0.35em] text-gold/80">Verde Marea</p>
          <h1 className="font-serif text-3xl text-cream">Вход</h1>

          {registered ? (
            <div className="mt-4 rounded-2xl border border-success/40 bg-success/15 px-4 py-3 text-sm text-cream">
              Регистрация прошла успешно. Войдите в систему.
            </div>
          ) : null}

          {error ? (
            <div className="mt-4 rounded-2xl border border-danger/40 bg-danger/15 px-4 py-3 text-sm text-cream">
              {decodeURIComponent(error)}
            </div>
          ) : null}

          <form action={loginAction} className="mt-6 grid gap-4">
            <label className="grid gap-2 text-sm text-stone-200">
              <span>Email</span>
              <input
                name="email"
                type="email"
                autoComplete="email"
                className="rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-stone-50 outline-none"
                required
              />
            </label>
            <label className="grid gap-2 text-sm text-stone-200">
              <span>Пароль</span>
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                className="rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-stone-50 outline-none"
                required
              />
            </label>
            <button className="mt-2 rounded-full bg-verde px-5 py-3 text-sm font-semibold text-cream transition hover:bg-verde-soft">
              Войти
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-stone-400">
            Нет аккаунта?{" "}
            <Link href="/register" className="text-gold hover:text-gold-soft">
              Зарегистрироваться
            </Link>
          </p>

          <p className="mt-3 text-center text-sm text-stone-400">
            <Link href="/" className="text-stone-400 hover:text-stone-200">
              На главную
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
