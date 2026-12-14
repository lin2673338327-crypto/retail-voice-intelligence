export function NarrowScreenNotice() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-950 px-6 text-stone-100">
      <div className="w-full max-w-md rounded-2xl border border-stone-800 bg-stone-900 p-10 text-center">
        <p className="text-xs font-medium tracking-[0.2em] text-stone-400">DEMO · 13 STORES</p>
        <h1 className="mt-4 text-3xl font-semibold">请使用电脑访问</h1>
        <p className="mt-4 text-sm leading-6 text-stone-400">
          本系统需要 1024px 及以上宽度的电脑浏览器。请放大浏览器窗口，或改用电脑访问。
        </p>
      </div>
    </main>
  )
}
