export default function Loading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,#23473a_0%,#102018_38%,#08110d_100%)]">
      <div className="flex flex-col items-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/10 border-t-gold" />
        <p className="text-xs uppercase tracking-[0.35em] text-gold/80">Verde Marea</p>
      </div>
    </main>
  );
}
