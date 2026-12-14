import { useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  describeStoreScope,
  groupIdentities,
  ROLE_LABELS,
} from '../../service'
import {
  listScenarioOptions,
  scenarioLabelFor,
  useCurrentSession,
  useDemoStore,
} from '../../stores/useDemoStore'

const SCENARIO_OPTIONS = listScenarioOptions()

function formatClock(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`
}

const GHOST_BUTTON =
  'rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50'

/**
 * 顶栏：单行 52px。业务身份与门店日期常驻；场景、时钟、重置与演示声明收进「演示控制」浮层，
 * 不再占用三层首屏高度。
 */
export function TopDemoBar() {
  const navigate = useNavigate()
  const location = useLocation()
  const seed = useDemoStore((state) => state.seed)
  const actorId = useDemoStore((state) => state.actorId)
  const filters = useDemoStore((state) => state.filters)
  const hasUnsavedChanges = useDemoStore((state) => state.hasUnsavedChanges)
  const unsavedLabel = useDemoStore((state) => state.unsavedLabel)
  const switchIdentity = useDemoStore((state) => state.switchIdentity)
  const requestScenarioSwitchById = useDemoStore((state) => state.requestScenarioSwitchById)
  const requestReset = useDemoStore((state) => state.requestReset)
  const advanceClock = useDemoStore((state) => state.advanceClock)
  const session = useCurrentSession()

  const identityGroups = useMemo(() => groupIdentities(seed.principals), [seed.principals])
  const principal = seed.principals.find((candidate) => candidate.userId === actorId) ?? null
  const roleLabels = (session?.roles ?? []).map((role) => ROLE_LABELS[role]).join(' / ')
  const storeScope =
    principal === null ? '无门店范围' : describeStoreScope(principal, seed.stores)
  const filterStore =
    filters.storeId === null
      ? null
      : (seed.stores.find((store) => store.storeId === filters.storeId) ?? null)

  const handleIdentityChange = (nextActorId: string) => {
    const outcome = switchIdentity(nextActorId, location.pathname)
    if (outcome.shouldNavigate) navigate(outcome.landingPath)
  }

  const handleScenarioChange = (scenarioId: string) => {
    const outcome = requestScenarioSwitchById(scenarioId)
    if (outcome !== null) navigate(outcome.entry.href)
  }

  const handleReset = () => {
    const outcome = requestReset()
    if (outcome !== null) navigate(outcome.entry.href, { replace: true })
  }

  return (
    <header className="ops-bar relative z-40 flex h-[52px] shrink-0 items-center gap-4 border-b border-stone-200 bg-white px-5">
      <p className="text-base font-semibold text-stone-900"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="10" fill="#08776d"/><path stroke="white" strokeLinecap="round" strokeWidth="2.5" d="M8 14v5m5-11v16m6-13v10m5-7v5"/></svg>示范区 · 13 店经营助手</p>

      <span className="h-5 w-px bg-stone-200" aria-hidden="true" />

      <label className="flex items-center gap-2 text-xs text-stone-500">
        <span className="font-medium">当前身份</span>
        <select
          className="max-w-52 rounded-lg border border-stone-300 bg-white px-2 py-1 text-sm text-stone-900"
          value={actorId}
          onChange={(event) => handleIdentityChange(event.target.value)}
        >
          {identityGroups.map((group) => (
            <optgroup key={group.id} label={group.label}>
              {group.options.map((option) => (
                <option key={option.userId} value={option.userId}>
                  {option.displayName}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <p className="truncate text-xs text-stone-500">
        {filterStore === null ? '全部门店' : filterStore.name.replace('合成·', '')}
        <span className="mx-1.5 text-stone-300">·</span>
        {filters.businessDate ?? '不限日期'}
      </p>

      <div className="ml-auto flex items-center gap-3">
        {hasUnsavedChanges ? (
          <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
            有未保存内容：{unsavedLabel ?? '有改动'}
          </span>
        ) : null}
        <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] text-amber-800">
          演示数据
        </span>

        <details className="group relative">
          <summary className="cursor-pointer list-none rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50">
            演示控制 ▾
          </summary>
          <div className="absolute right-0 top-full z-50 mt-2 w-80 space-y-4 rounded-xl border border-stone-200 bg-white p-4 text-xs text-stone-600 shadow-xl">
            <label className="block">
              <span className="font-medium text-stone-800">演示场景</span>
              <select
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm text-stone-900"
                value={seed.scenarioId}
                onChange={(event) => handleScenarioChange(event.target.value)}
              >
                {SCENARIO_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <p className="font-medium text-stone-800">模拟时间</p>
              <p className="mt-1 tabular-nums">
                {formatClock(seed.clock)} · 业务日 {seed.businessDate}
              </p>
              <div className="mt-2 flex gap-1.5">
                <button type="button" className={GHOST_BUTTON} onClick={() => advanceClock(8)}>
                  +8 天
                </button>
                <button type="button" className={GHOST_BUTTON} onClick={() => advanceClock(31)}>
                  +31 天
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-red-300 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                  onClick={handleReset}
                >
                  重置演示
                </button>
              </div>
            </div>

            <div className="border-t border-stone-100 pt-3 leading-5">
              <p>
                {principal?.displayName ?? '身份不可用'} · {roleLabels || '无角色'}
              </p>
              <p>门店范围：{storeScope}</p>
              <p className="mt-2 text-stone-400">
                当前场景：{scenarioLabelFor(seed.scenarioId)}。所有数据均为合成，仅用于演示；同标签刷新可恢复。
              </p>
            </div>
          </div>
        </details>
      </div>
    </header>
  )
}
