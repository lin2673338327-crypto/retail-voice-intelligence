import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  GapExplainer,
  ServiceErrorBanner,
} from '../components/common'
import { getHomeAttentionData, type HomeAttentionData } from '../service/home'
import {
  createDemoRequestContext,
  useDemoStore,
} from '../stores/useDemoStore'
import { AttentionCard } from './home/AttentionCard'

interface HomeLoadError {
  code: string
  message: string
  requestId?: string
  details?: Record<string, unknown>
}

type HomeLoadState =
  | { status: 'loading' }
  | { status: 'ready'; data: HomeAttentionData }
  | { status: 'error'; error: HomeLoadError }

const PRIMARY_BUTTON =
  'rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-stone-800'
const SECONDARY_BUTTON =
  'rounded-lg border border-stone-300 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50'

export function HomePage() {
  const navigate = useNavigate()
  const seed = useDemoStore((state) => state.seed)
  const actorId = useDemoStore((state) => state.actorId)
  const filters = useDemoStore((state) => state.filters)
  const [reloadToken, setReloadToken] = useState(0)
  const [loadState, setLoadState] = useState<HomeLoadState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    // 先清空旧投影，保证切换身份、门店或场景期间不展示上一份缓存。
    setLoadState({ status: 'loading' })
    const ctx = createDemoRequestContext()

    try {
      const result = getHomeAttentionData({ seed, actorId, filters }, ctx)
      if (cancelled) return
      if (result.ok) {
        setLoadState({ status: 'ready', data: result.data })
        return
      }
      setLoadState({
        status: 'error',
        error: {
          code: result.error,
          message: result.message,
          requestId: result.requestId,
          details: result.details as unknown as Record<string, unknown> | undefined,
        },
      })
    } catch {
      if (cancelled) return
      setLoadState({
        status: 'error',
        error: {
          code: 'DEPENDENCY_MISSING',
          message: '首页读取未完成，请重试。',
          requestId: ctx.requestId,
        },
      })
    }

    return () => {
      cancelled = true
    }
  }, [seed, actorId, filters, reloadToken])

  const retry = () => setReloadToken((token) => token + 1)

  const filterStore =
    filters.storeId === null
      ? null
      : (seed.stores.find((store) => store.storeId === filters.storeId) ?? null)

  return (
    <div className="ops-home flex min-h-full flex-col px-8 py-6">
      <header className="ops-hero">
        <svg aria-hidden="true" viewBox="0 0 440 180" className="store-art">
          <circle cx="240" cy="104" r="92" fill="#9cead7" opacity=".16"/>
          <circle cx="240" cy="104" r="112" fill="none" stroke="#cefff2" opacity=".25"/>
          <path d="M0 160Q88 104 163 137T332 106T440 96V180H0" fill="#09665d" opacity=".6"/>
          <g transform="translate(131 23)">
            <path d="M12 49H204V153H12" fill="#f5eeda"/>
            <path d="M204 49L246 30V132L204 153" fill="#91bdb0"/>
            <path d="M0 47L40 28H246L205 47" fill="#ebeed5"/>
            <path d="M16 71H200V148H16Z" fill="#1a5954"/>
            <path d="M25 86H96V137H25Z M121 86H191V137H121Z" fill="#77c6b4"/>
            <path d="M29 131L68 86H84L44 131M141 131L180 86H188L150 131" fill="#b5e7d6"/>
            <path d="M61 86V137M157 86V137" stroke="#245e55" strokeWidth="4"/>
            <path d="M204 47L246 28L256 55L214 77Z" fill="#efa95a"/>
            {Array.from({length:10},(_,i)=><path key={i} transform={`translate(${i*22} 0)`} d="M4 46H24L22 71Q11 85 0 71Z" fill={i%2?'#fff3d7':'#ffba68'}/>)}
            <path d="M6 149H209V157H6" fill="#67ac9d"/>
            <path d="M-33 150V110M270 150V97" stroke="#184f48" strokeWidth="6"/>
            <ellipse cx="-33" cy="97" rx="21" ry="34" fill="#a4dcc2"/>
            <ellipse cx="270" cy="90" rx="19" ry="36" fill="#68c3a1"/>
          </g>
        </svg>
        <div>
          <div className="hero-kicker">门店经营　 /　 DAILY BRIEF</div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">今日重点</h1>
          <p className="mt-1 text-sm text-stone-500">
            {filterStore?.name.replace('合成·', '') ?? '全部授权门店'} · {filters.businessDate ?? seed.businessDate}
            <span className="ml-3 text-stone-400"></span>
          </p>
        </div>
        {loadState.status === 'ready' && loadState.data.cards.length > 0 ? (
          <p className="text-sm text-stone-500">
            <span>{loadState.data.cards.length}</span> 件待关注
          </p>
        ) : null}
      </header>

      {loadState.status === 'loading' ? (
        <section className="mt-5 grid min-h-0 flex-1 grid-cols-2 gap-5" aria-busy="true">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="animate-pulse rounded-2xl border border-stone-200 bg-stone-100" />
          ))}
        </section>
      ) : null}

      {loadState.status === 'error' ? (
        <section className="mt-6 max-w-3xl">
          <ServiceErrorBanner
            code={loadState.error.code}
            message={loadState.error.message}
            requestId={loadState.error.requestId}
            details={loadState.error.details}
            actions={
              <>
                <button type="button" className={PRIMARY_BUTTON} onClick={retry}>
                  重试
                </button>
                <button type="button" className={SECONDARY_BUTTON} onClick={() => navigate(-1)}>
                  返回上一页
                </button>
              </>
            }
          />
        </section>
      ) : null}

      {loadState.status === 'ready' ? (
        <div className="mt-5 flex min-h-0 flex-1 flex-col">
          {loadState.data.pageGap !== null ? (
            <section className="max-w-3xl">
              <GapExplainer title="暂无可用记录" gap={loadState.data.pageGap} />
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={PRIMARY_BUTTON} onClick={() => navigate(-1)}>
                  返回上一页
                </button>
                <button type="button" className={SECONDARY_BUTTON} onClick={retry}>
                  重新读取
                </button>
              </div>
            </section>
          ) : null}

          {loadState.data.cards.length > 0 ? (
            <section className="attention-list grid auto-rows-fr grid-cols-2 gap-5">
              {loadState.data.cards.map((card) => (
                <AttentionCard key={card.id} card={card} />
              ))}
            </section>
          ) : loadState.data.pageGap === null ? (
            <p className="text-sm text-stone-500">当前没有可展示的关注事项。</p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export default HomePage
