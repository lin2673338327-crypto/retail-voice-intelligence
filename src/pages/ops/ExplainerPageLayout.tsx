import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ServiceErrorBanner } from '../../components/common'
import type { Id } from '../../domain'
import type { SeedState } from '../../seeds'
import type { ServiceResult } from '../../service'
import type { RequestContext } from '../../service/context'
import {
  isUnifiedDenialCode,
  type OpsQuery,
} from '../../service/ops'
import {
  describeStoreScope,
  roleDefaultLanding,
  ROLE_LABELS,
} from '../../service/shell'
import {
  createDemoRequestContext,
  useCurrentSession,
  useDemoStore,
} from '../../stores/useDemoStore'

export const opsButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:border-stone-400 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500 disabled:cursor-not-allowed disabled:opacity-45'

export const opsPrimaryButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-900 bg-stone-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-700 disabled:cursor-not-allowed disabled:opacity-45'

export const opsCardClass = 'rounded-xl border border-stone-200 bg-white p-4 shadow-sm'

export const opsSubCardClass = 'rounded-lg border border-stone-200 bg-stone-50/60 p-3'

export const opsSectionTitleClass = 'text-sm font-semibold text-stone-900'

export const opsMutedTextClass = 'text-xs leading-5 text-stone-500'

export const opsPillClass =
  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium'

export interface ExplainerMeta {
  readonly pageId: string
  readonly title: string
  /** 左侧导航分组名，用于面包屑 */
  readonly groupLabel: string
  readonly spec: string
  readonly ticket: string
  /** 这页回答什么问题 */
  readonly problem: string
  /** 谁在用 */
  readonly audience: string
  /** 使用流程，3-6 步 */
  readonly flow: readonly string[]
  /** 关键限制 */
  readonly limits: readonly string[]
  /** 与三剧本关系 */
  readonly storyRelation: string
}

export interface ExplainerIdentity {
  readonly actorId: Id
  readonly actorName: string
  readonly roleLabels: readonly string[]
  readonly scopeLabel: string
  readonly available: boolean
}

export function useExplainerIdentity(): ExplainerIdentity {
  const seed = useDemoStore((state) => state.seed)
  const actorId = useDemoStore((state) => state.actorId)
  return useMemo(() => {
    const principal =
      seed.principals.find((candidate) => candidate.userId === actorId) ?? null
    if (principal === null) {
      return {
        actorId,
        actorName: '身份未识别',
        roleLabels: [],
        scopeLabel: '无可用范围',
        available: false,
      }
    }
    return {
      actorId,
      actorName: principal.displayName,
      roleLabels: principal.roles.map((role) => ROLE_LABELS[role]),
      scopeLabel: describeStoreScope(principal, seed.stores),
      available: true,
    }
  }, [seed, actorId])
}

export type ExplainerLoader<T> = (
  seed: SeedState,
  ctx: RequestContext,
  query: OpsQuery,
) => ServiceResult<T>

export type ExplainerLoadState<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly data: T }
  | { readonly status: 'error'; readonly failure: Extract<ServiceResult<T>, { ok: false }> }

export interface ExplainerResult<T> {
  readonly state: ExplainerLoadState<T>
  readonly reload: () => void
}

export function useExplainerResult<T>(
  load: ExplainerLoader<T>,
  storeId: Id | null,
  businessDate: string | null,
): ExplainerResult<T> {
  const seed = useDemoStore((state) => state.seed)
  const actorId = useDemoStore((state) => state.actorId)
  const [state, setState] = useState<ExplainerLoadState<T>>({ status: 'loading' })
  const [reloadToken, setReloadToken] = useState(0)
  const loadRef = useRef(load)
  loadRef.current = load

  useEffect(() => {
    const query: OpsQuery = { storeId, businessDate }
    const result = loadRef.current(seed, createDemoRequestContext(), query)
    if (result.ok) {
      setState({ status: 'ready', data: result.data })
    } else {
      setState({ status: 'error', failure: result })
    }
  }, [seed, actorId, storeId, businessDate, reloadToken])

  return {
    state,
    reload: () => setReloadToken((token) => token + 1),
  }
}

export function useOpsQuery(overrides: Partial<OpsQuery> = {}): OpsQuery {
  const [searchParams] = useSearchParams()
  const filters = useDemoStore((state) => state.filters)
  const hasStoreOverride = Object.prototype.hasOwnProperty.call(overrides, 'storeId')
  const hasDateOverride = Object.prototype.hasOwnProperty.call(overrides, 'businessDate')
  const storeId = hasStoreOverride
    ? (overrides.storeId ?? null)
    : (searchParams.get('storeId') ?? filters.storeId)
  const businessDate = hasDateOverride
    ? (overrides.businessDate ?? null)
    : (searchParams.get('businessDate') ?? filters.businessDate)
  return { storeId, businessDate }
}

export function useOpsFilters(): {
  readonly storeId: Id | null
  readonly businessDate: string | null
  readonly setFilter: (next: Partial<OpsQuery>) => void
} {
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = useDemoStore((state) => state.filters)
  const storeId = searchParams.get('storeId') ?? filters.storeId
  const businessDate = searchParams.get('businessDate') ?? filters.businessDate
  const setFilter = (next: Partial<OpsQuery>) => {
    const params = new URLSearchParams(searchParams)
    if (next.storeId !== undefined) {
      if (next.storeId === null) params.delete('storeId')
      else params.set('storeId', next.storeId)
    }
    if (next.businessDate !== undefined) {
      if (next.businessDate === null) params.delete('businessDate')
      else params.set('businessDate', next.businessDate)
    }
    setSearchParams(params, { replace: true })
  }
  return { storeId, businessDate, setFilter }
}

export function OpsStoreFilter() {
  const seed = useDemoStore((state) => state.seed)
  const session = useCurrentSession()
  const { storeId, setFilter } = useOpsFilters()
  const stores = useMemo(
    () =>
      session === null
        ? []
        : seed.stores.filter((store) => session.storeIds.includes(store.storeId)),
    [seed.stores, session],
  )
  return (
    <label className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
      <span className="font-medium text-stone-800">门店范围</span>
      <select
        className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-800"
        value={storeId ?? ''}
        onChange={(event) =>
          setFilter({ storeId: event.target.value === '' ? null : event.target.value })
        }
      >
        <option value="">全部可见门店（{stores.length}）</option>
        {stores.map((store) => (
          <option key={store.storeId} value={store.storeId}>
            {store.name.replace('合成·', '')}
          </option>
        ))}
      </select>
      <span className={opsMutedTextClass}>仅列出当前身份可访问的门店</span>
    </label>
  )
}

export function formatOpsDateTime(iso: string | null): string {
  if (iso === null) return '—'
  return iso.replace('T', ' ').replace(/:00([+-]\d{2}:\d{2})$/, '$1')
}

interface ExplainerPageLayoutProps<T> {
  readonly meta: ExplainerMeta
  readonly load: ExplainerLoader<T>
  readonly children: (data: T, helpers: { readonly reload: () => void }) => ReactNode
  readonly toolbar?: ReactNode
  readonly filterSlot?: ReactNode
  readonly query?: Partial<OpsQuery>
  readonly introExtra?: ReactNode
  readonly hideFlow?: boolean
}

export function ExplainerPageLayout<T>({
  meta,
  load,
  children,
  toolbar,
  filterSlot,
  query: queryOverride,
  introExtra,
  hideFlow = false,
}: ExplainerPageLayoutProps<T>) {
  const query = useOpsQuery(queryOverride)
  const [tab, setTab] = useState<'content' | 'about'>('content')
  const session = useCurrentSession()
  const navigate = useNavigate()
  const { state, reload } = useExplainerResult(load, query.storeId, query.businessDate)
  const landing = session === null ? '/governance' : roleDefaultLanding(session)

  return (
    <main className="flex h-full min-h-0 flex-col px-8 py-5">
      <header className="flex shrink-0 flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">{meta.title}</h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-stone-500">{meta.problem}</p>
        </div>
        {toolbar ? <div className="flex flex-wrap items-center gap-2">{toolbar}</div> : null}
      </header>
      {introExtra ? <div className="mt-3 shrink-0">{introExtra}</div> : null}
      {filterSlot ? <div className="mt-3 shrink-0">{filterSlot}</div> : null}

      <nav className="mt-4 flex shrink-0 gap-2 border-b border-stone-200 pb-3" aria-label="页面内容切换">
        {(
          [
            ['content', '业务内容'],
            ['about', '本页说明'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={[
              'rounded-full px-4 py-1.5 text-sm font-medium transition',
              tab === id
                ? 'bg-stone-900 text-white'
                : 'bg-white text-stone-500 ring-1 ring-stone-200 hover:text-stone-800',
            ].join(' ')}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-4 min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
        {tab === 'about' ? (
          <section className="grid gap-3 lg:grid-cols-2">
            <article className={opsCardClass}>
              <h2 className={opsSectionTitleClass}>谁在用 · 回答什么问题</h2>
              <p className="mt-2 text-sm leading-6 text-stone-700">{meta.audience}</p>
            </article>
            {hideFlow ? null : (
              <article className={opsCardClass}>
                <h2 className={opsSectionTitleClass}>使用流程</h2>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-6 text-stone-700">
                  {meta.flow.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </article>
            )}
            <article className={opsCardClass}>
              <h2 className={opsSectionTitleClass}>需要注意</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-stone-700">
                {meta.limits.map((limit) => (
                  <li key={limit}>{limit}</li>
                ))}
              </ul>
            </article>
            <article className={opsCardClass}>
              <h2 className={opsSectionTitleClass}>和演示故事的关系</h2>
              <p className="mt-2 text-sm leading-6 text-stone-700">{meta.storyRelation}</p>
            </article>
          </section>
        ) : state.status === 'loading' ? (
          <section aria-busy="true" aria-label="正在读取本页数据" className="space-y-3">
            <div className="h-24 animate-pulse rounded-xl border border-stone-200 bg-stone-100" />
            <div className="h-40 animate-pulse rounded-xl border border-stone-200 bg-stone-100" />
          </section>
        ) : state.status === 'error' ? (
          <ExplainerFailure
            code={state.failure.error}
            message={state.failure.message}
            requestId={state.failure.requestId}
            onRetry={reload}
            onBack={() => navigate(-1)}
            landing={landing}
          />
        ) : (
          children(state.data, { reload })
        )}
      </div>
    </main>
  )
}

interface ExplainerFailureProps {
  readonly code: string
  readonly message: string
  readonly requestId: string
  readonly onRetry: () => void
  readonly onBack: () => void
  readonly landing: string
}

function ExplainerFailure({
  code,
  message,
  requestId,
  onRetry,
  onBack,
  landing,
}: ExplainerFailureProps) {
  if (isUnifiedDenialCode(code)) {
    return (
      <section className="space-y-3" data-unified-denial={code}>
        <ServiceErrorBanner
          code={code}
          message={message}
          requestId={requestId}
          title="当前身份无法查看本说明页"
          actions={
            <>
              <button type="button" className={opsButtonClass} onClick={onBack}>
                返回上一页
              </button>
              <Link className={opsButtonClass} to={landing}>
                回到我的落点
              </Link>
            </>
          }
        />
        <p className="text-xs leading-5 text-stone-500">
          为保证不泄露他人数据，不存在、无权查看与身份无效使用同一提示；本页不展示任何模块数量或名称。
        </p>
      </section>
    )
  }
  return (
    <ServiceErrorBanner
      code={code}
      message={message}
      requestId={requestId}
      actions={
        <>
          <button type="button" className={opsPrimaryButtonClass} onClick={onRetry}>
            重新读取
          </button>
          <button type="button" className={opsButtonClass} onClick={onBack}>
            返回上一页
          </button>
          <Link className={opsButtonClass} to={landing}>
            回到我的落点
          </Link>
        </>
      }
    />
  )
}
