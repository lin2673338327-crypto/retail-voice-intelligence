import { useNavigate } from 'react-router-dom'
import { findShellRoute, NAV_GROUPS, roleDefaultLanding } from '../../service'
import {
  scenarioLabelFor,
  useCurrentSession,
  useDemoStore,
} from '../../stores/useDemoStore'

export function PlaceholderPage({ path }: { path: string }) {
  const navigate = useNavigate()
  const session = useCurrentSession()
  const seed = useDemoStore((state) => state.seed)
  const filters = useDemoStore((state) => state.filters)
  const route = findShellRoute(path)
  const landingPath = session === null ? '/governance' : roleDefaultLanding(session)

  if (route === undefined) {
    return (
      <div className="px-8 py-12">
        <p className="text-sm text-stone-500">该页面尚未注册。</p>
      </div>
    )
  }

  const groupLabel =
    NAV_GROUPS.find((group) => group.id === route.group)?.label ?? route.group
  const filterStore =
    filters.storeId === null
      ? null
      : (seed.stores.find((store) => store.storeId === filters.storeId) ?? null)

  return (
    <div className="min-h-full px-10 py-10">
      <nav className="text-xs text-stone-400" aria-label="面包屑">
        <span>{groupLabel}</span>
        <span className="mx-2">/</span>
        <span>{route.spec}</span>
        <span className="mx-2">/</span>
        <span>{route.ticket}</span>
      </nav>

      <header className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.22em] text-stone-400">
            {route.pageId}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-stone-900">
            {route.title}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-stone-500">
            该模块由 {route.spec} 承接（{route.ticket}）。当前工单已接入路由、身份投影与守卫；
            业务内容将在后续工单中实现。
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            className="rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-stone-800"
            onClick={() => navigate(landingPath, { replace: true })}
          >
            回到我的落点
          </button>
          <button
            type="button"
            className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            onClick={() => navigate(-1)}
          >
            返回上一页
          </button>
        </div>
      </header>

      <section className="mt-8 grid max-w-3xl grid-cols-2 gap-3">
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-[11px] font-medium tracking-[0.16em] text-stone-400">当前场景</p>
          <p className="mt-1.5 text-sm font-medium text-stone-900">
            {scenarioLabelFor(seed.scenarioId)}
          </p>
          <p className="mt-0.5 text-xs text-stone-400">{seed.scenarioId}</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-[11px] font-medium tracking-[0.16em] text-stone-400">模拟时钟</p>
          <p className="mt-1.5 text-sm font-medium tabular-nums text-stone-900">
            {seed.clock.slice(0, 10)} {seed.clock.slice(11, 16)}
          </p>
          <p className="mt-0.5 text-xs text-stone-400">业务日 {seed.businessDate}</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-[11px] font-medium tracking-[0.16em] text-stone-400">门店筛选</p>
          <p className="mt-1.5 text-sm font-medium text-stone-900">
            {filterStore === null ? '全部门店' : filterStore.name}
          </p>
          <p className="mt-0.5 text-xs text-stone-400">
            业务日筛选：{filters.businessDate ?? '不限'}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-[11px] font-medium tracking-[0.16em] text-stone-400">
            场景代次 / 身份
          </p>
          <p className="mt-1.5 text-sm font-medium text-stone-900">Generation {seed.generation}</p>
          <p className="mt-0.5 text-xs text-stone-400">
            {session === null ? '身份不可用' : session.principal.displayName}
          </p>
        </div>
      </section>
    </div>
  )
}
