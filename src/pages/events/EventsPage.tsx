import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { GapExplainer, ServiceErrorBanner } from '../../components/common'
import type { Id } from '../../domain'
import type { ServiceFailureResult } from '../../service'
import {
  appendSourceNote,
  buildMeetingsHref,
  defaultS03Filters,
  loadS03Overview,
  PENDING_VERIFICATION_LABEL,
  receiveMatchReceipts,
  S03_CATEGORY_TABS,
  type CandidateView,
  type S03CategoryKey,
  type S03Overview,
  type SourceNoteKind,
} from '../../service/s03-events'
import { createDemoRequestContext, useDemoStore } from '../../stores/useDemoStore'
import { EvidenceDrawer } from './EvidenceDrawer'

const DEFAULT_FILTERS = defaultS03Filters()

function reviewTone(status: CandidateView['reviewStatus']): string {
  switch (status) {
    case 'confirmed':
      return 'border-emerald-300 bg-emerald-50 text-emerald-900'
    case 'rejected':
      return 'border-rose-300 bg-rose-50 text-rose-900'
    case 'insufficient_evidence':
      return 'border-amber-300 bg-amber-50 text-amber-900'
    case 'in_review':
      return 'border-sky-300 bg-sky-50 text-sky-900'
    case 'reopened':
      return 'border-orange-300 bg-orange-50 text-orange-900'
    default:
      return 'border-stone-300 bg-stone-100 text-stone-800'
  }
}

function formatDateTime(iso: string): string {
  return iso.replace('T', ' ').replace(/:\d{2}([+-]\d{2}:\d{2})$/, '$1')
}

interface EventRowProps {
  candidate: CandidateView
  selected: boolean
  onSelect: (eventId: Id) => void
  onOpenDrawer: (eventId: Id) => void
}

function EventRow({ candidate, selected, onSelect, onOpenDrawer }: EventRowProps) {
  const receipt = candidate.receipt
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={() => onSelect(candidate.eventId)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect(candidate.eventId)
        }
      }}
      data-event-id={candidate.eventId}
      className={[
        'cursor-pointer rounded-xl border p-3.5 transition',
        selected
          ? 'border-stone-900 bg-white shadow-sm'
          : 'border-stone-200 bg-white/70 hover:border-stone-300 hover:bg-white',
      ].join(' ')}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${reviewTone(candidate.reviewStatus)}`}
            >
              {candidate.reviewStatusLabel}
            </span>
            {!candidate.projectionAvailable && (
              <span className="rounded-full border border-dashed border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800">
                暂无已审核摘要
              </span>
            )}
            {receipt !== null && (
              <span
                className={
                  receipt.matchStatus === 'matched'
                    ? 'rounded-full border border-stone-300 bg-stone-50 px-2 py-0.5 text-[11px] text-stone-700'
                    : 'rounded-full border border-violet-300 bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-900'
                }
              >
                {receipt.matchStatusLabel}
              </span>
            )}
            {receipt !== null && receipt.comparability === 'stale' && (
              <span className="rounded-full border border-orange-400 bg-orange-50 px-2 py-0.5 text-[11px] text-orange-900">
                过期／不可比
              </span>
            )}
          </p>
          <p className="mt-2 text-sm leading-6 text-stone-900">
            {candidate.summary ?? '暂无可用经营投影'}
          </p>
        </div>
        <button
          type="button"
          className="shrink-0 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
          onClick={(event) => {
            event.stopPropagation()
            onOpenDrawer(candidate.eventId)
          }}
        >
          查看依据
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {candidate.primaryTags.map((tag) => (
          <span
            key={tag}
            className="rounded border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-[11px] text-stone-700"
          >
            {tag}
          </span>
        ))}
      </div>
      {!candidate.candidateEligible && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] leading-5 text-amber-900">
          {candidate.candidateRationale}
        </p>
      )}
    </div>
  )
}

export function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const actorId = useDemoStore((state) => state.actorId)
  const generation = useDemoStore((state) => state.seed.generation)
  const storeFilters = useDemoStore((state) => state.filters)
  const storeId =
    searchParams.get('storeId') ?? storeFilters.storeId ?? DEFAULT_FILTERS.storeId
  const businessDate =
    searchParams.get('businessDate') ?? storeFilters.businessDate ?? DEFAULT_FILTERS.businessDate

  const [overview, setOverview] = useState<S03Overview | null>(null)
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState<ServiceFailureResult | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [selectedId, setSelectedId] = useState<Id | null>(null)
  const [category, setCategory] = useState<S03CategoryKey>('customer_feedback')
  const [page, setPage] = useState(0)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerEventId, setDrawerEventId] = useState<Id | null>(null)
  const [receiptBusy, setReceiptBusy] = useState(false)
  const [receiptNotice, setReceiptNotice] = useState<string | null>(null)
  const [metadataBusy, setMetadataBusy] = useState(false)
  const [metadataText, setMetadataText] = useState('')
  const [metadataNotice, setMetadataNotice] = useState<string | null>(null)

  const listRef = useRef<HTMLDivElement | null>(null)
  const listScrollTop = useRef(0)
  const identityKey = `${actorId}:${generation}`
  const previousIdentityKey = useRef(identityKey)

  useEffect(() => {
    if (previousIdentityKey.current === identityKey) return
    previousIdentityKey.current = identityKey
    setDrawerOpen(false)
    setDrawerEventId(null)
    setFailure(null)
    setReceiptNotice(null)
    setMetadataNotice(null)
    setMetadataText('')
  }, [identityKey])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    void (async () => {
      const result = await loadS03Overview(createDemoRequestContext(), {
        storeId,
        businessDate,
      })
      if (cancelled) return
      if (result.ok) {
        setOverview(result.data)
        setFailure(null)
        setSelectedId((previous) => {
          const rows = [...result.data.candidates, ...result.data.excludedCandidates]
          if (previous !== null && rows.some((row) => row.eventId === previous)) {
            return previous
          }
          return result.data.candidates[0]?.eventId ?? result.data.excludedCandidates[0]?.eventId ?? null
        })
      } else {
        setOverview(null)
        setFailure(result)
      }
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [actorId, generation, storeId, businessDate, reloadToken])

  const rows = useMemo(
    () => (overview === null ? [] : [...overview.candidates, ...overview.excludedCandidates]),
    [overview],
  )
  const selected = rows.find((row) => row.eventId === selectedId) ?? null
  const customerCategory = category === 'customer_feedback'
  const PAGE_SIZE = 4
  const allRows = rows
  const pageCount = Math.max(1, Math.ceil(allRows.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const pagedRows = allRows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)
  const categoryCount = overview === null ? 0 : overview.categoryCounts[category]
  const visibleMeetingsHref = buildMeetingsHref(storeId, businessDate)

  const applyFilter = (nextStoreId: string, nextBusinessDate: string) => {
    const next = new URLSearchParams(searchParams)
    next.set('storeId', nextStoreId)
    next.set('businessDate', nextBusinessDate)
    setSearchParams(next, { replace: true })
  }

  const changeCategory = (next: S03CategoryKey) => {
    const top = listRef.current?.scrollTop ?? 0
    listScrollTop.current = top
    setCategory(next)
    setPage(0)
    window.requestAnimationFrame(() => {
      if (listRef.current !== null) listRef.current.scrollTop = top
    })
  }

  const openDrawer = (eventId: Id) => {
    listScrollTop.current = listRef.current?.scrollTop ?? 0
    setSelectedId(eventId)
    setDrawerEventId(eventId)
    setDrawerOpen(true)
  }

  const closeDrawer = () => {
    setDrawerOpen(false)
    window.requestAnimationFrame(() => {
      if (listRef.current !== null) {
        listRef.current.scrollTop = listScrollTop.current
      }
    })
  }

  const handleLoadReceipts = async () => {
    if (overview === null) return
    setReceiptBusy(true)
    setReceiptNotice(null)
    const result = await receiveMatchReceipts(createDemoRequestContext(), {
      expectedRevision: overview.receiptsRevision,
    })
    if (result.ok) {
      setReceiptNotice(
        `已加载 ${result.data.matched} 条已匹配、${result.data.pendingVerification} 条${PENDING_VERIFICATION_LABEL}；后两条只表示下游尚无逐条结果。`,
      )
      setFailure(null)
      setReloadToken((token) => token + 1)
    } else {
      setFailure(result)
    }
    setReceiptBusy(false)
  }

  const handleAppendSourceNote = async (kind: SourceNoteKind) => {
    if (selected === null) return
    setMetadataBusy(true)
    setMetadataNotice(null)
    const result = await appendSourceNote(createDemoRequestContext(), {
      eventId: selected.eventId,
      kind,
      text: metadataText.trim(),
      expectedRevision: selected.revision,
    })
    if (result.ok) {
      setMetadataNotice(
        `已补录来源标注（${result.data.note.kind === 'employee_retelling' ? '员工转述' : '未上报'}）；该动作只追加标注，不确认事件结论。`,
      )
      setMetadataText('')
      setFailure(null)
      setReloadToken((token) => token + 1)
    } else {
      setFailure(result)
    }
    setMetadataBusy(false)
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-stone-50 px-8 py-5">
      <header className="flex shrink-0 flex-wrap items-start justify-between gap-4 pb-3">
        <div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-stone-900">
            顾客反馈逐条核实
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-stone-600">
            <span>
              {overview === null ? '门店加载中' : overview.storeName} · 业务日 {businessDate}
            </span>
            <Link
              to={visibleMeetingsHref}
              className="text-xs text-stone-600 underline underline-offset-4 hover:text-stone-900"
            >
              查看当日会议
            </Link>
          </p>
        </div>
      </header>

      {failure !== null && (
        <ServiceErrorBanner
          className="mt-4"
          code={failure.error}
          message={failure.message}
          requestId={failure.requestId}
          details={failure.details as Record<string, unknown> | undefined}
          actions={
            <button
              type="button"
              className="rounded-lg border border-current px-2.5 py-1 text-xs font-medium"
              onClick={() => setReloadToken((token) => token + 1)}
            >
              重新加载当前页
            </button>
          }
        />
      )}

      {loading && overview === null && (
        <div className="mt-6 rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
          正在加载 S03 顾客反馈候选…
        </div>
      )}

      {overview !== null && overview.availability !== 'available' && (
        <div className="mt-6">
          <GapExplainer
            title="当前筛选没有可展示的 S03 候选"
            gap={{
              missing:
                overview.availability === 'store_not_s03'
                  ? 'S03 门店的顾客反馈候选'
                  : `业务日 ${overview.businessDate} 的已审核投影`,
              reason:
                overview.availability === 'store_not_s03'
                  ? '本切片只加载 S03 的合成候选；其他门店不套用这份数据。'
                  : '该业务日没有已审核投影；这表示缺口，不表示当天没有事件。',
              reasonKind: 'uncollected',
              owner: '演示负责人 / 门店复核',
              workaround: '将筛选切回 S03 与 2026-12-03，或从 SCN-S03 场景重新进入。',
            }}
          >
            <button
              type="button"
              className="rounded-lg border border-amber-400 bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-950"
              onClick={() => applyFilter(DEFAULT_FILTERS.storeId, DEFAULT_FILTERS.businessDate)}
            >
              恢复 S03 · 2026-12-03
            </button>
          </GapExplainer>
        </div>
      )}

      {overview !== null && overview.availability === 'available' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <section className="grid shrink-0 gap-3 md:grid-cols-3" aria-label="来源计数">
            <div className="rounded-xl border border-stone-200 bg-white px-4 py-3">
              <p className="text-xs font-medium text-stone-500">系统识别的顾客反馈</p>
              <p className="mt-0.5 text-3xl font-semibold tabular-nums text-stone-900">
                {overview.counts.mainCandidates}
                <span className="ml-1 text-sm font-normal text-stone-400">条</span>
              </p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white px-4 py-3">
              <p className="text-xs font-medium text-stone-500">OA 已上报记录</p>
              <p className="mt-0.5 text-3xl font-semibold tabular-nums text-stone-900">
                {overview.counts.backgroundRecords}
                <span className="ml-1 text-sm font-normal text-stone-400">条</span>
              </p>
            </div>
            <div
              className={[
                'rounded-xl border px-4 py-3',
                overview.receiptsLoaded ? 'border-stone-200 bg-white' : 'border-amber-300 bg-amber-50',
              ].join(' ')}
            >
              <p className="text-xs font-medium text-stone-500">下游逐条回执</p>
              {overview.receiptsLoaded ? (
                <p className="mt-0.5 flex items-baseline gap-2 text-2xl font-semibold tabular-nums text-stone-900">
                  {overview.counts.matchedReceipts}
                  <span className="text-xs font-normal text-stone-500">已匹配</span>
                  <span className="text-stone-300">/</span>
                  <span className="text-violet-800">{overview.counts.pendingVerification}</span>
                  <span className="text-xs font-normal text-stone-500">{PENDING_VERIFICATION_LABEL}</span>
                </p>
              ) : (
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="text-sm text-amber-900">尚未加载，两个数字无法对应到具体记录</p>
                  <button
                    type="button"
                    disabled={receiptBusy || !overview.permissions.canLoadReceipts}
                    title={overview.permissions.canLoadReceipts ? undefined : '当前身份没有装载回执的权限'}
                    onClick={() => void handleLoadReceipts()}
                    className="shrink-0 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white disabled:cursor-not-allowed disabled:bg-stone-300"
                  >
                    {receiptBusy ? '加载中…' : '加载回执'}
                  </button>
                </div>
              )}
            </div>
          </section>

          {receiptNotice !== null && (
            <p className="mt-3 shrink-0 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs leading-5 text-emerald-900">
              {receiptNotice}
            </p>
          )}

          {overview.receiptsLoaded && overview.receipts !== null && (
            <details className="mt-3 shrink-0 rounded-xl border border-stone-200 bg-white px-4 py-2">
              <summary className="cursor-pointer select-none text-sm font-medium text-stone-700">
                查看 {overview.receipts.length} 条回执明细
              </summary>
              <div className="mt-2 max-h-48 overflow-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 text-stone-500">
                      <th className="py-2 pr-3 font-medium">记录</th>
                      <th className="py-2 pr-3 font-medium">匹配结果</th>
                      <th className="py-2 pr-3 font-medium">上报状态</th>
                      <th className="py-2 pr-3 font-medium">回执来源</th>
                      <th className="py-2 font-medium">可比性</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.receipts.map((receipt) => (
                      <tr key={receipt.receiptId} className="border-b border-stone-100">
                        <td className="py-1.5 pr-3 text-stone-700">{receipt.eventId}</td>
                        <td className="py-1.5 pr-3">
                          {receipt.matchStatus === 'matched' ? receipt.matchStatusLabel : PENDING_VERIFICATION_LABEL}
                        </td>
                        <td className="py-1.5 pr-3 text-stone-700">{receipt.reportStatusLabel}</td>
                        <td className="py-1.5 pr-3 text-stone-600">{receipt.externalReference}</td>
                        <td className="py-1.5 text-stone-600">{receipt.comparabilityLabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}

          <div className="mt-4 grid min-h-0 flex-1 gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
            <section aria-label="候选与背景记录" className="flex min-h-0 flex-col">
              <div className="flex flex-wrap items-center gap-1.5">
                {S03_CATEGORY_TABS.map((tab) => {
                  const active = tab.key === category
                  const count = overview.categoryCounts[tab.key]
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => changeCategory(tab.key)}
                      className={[
                        'rounded-full border px-3 py-1 text-xs font-medium transition',
                        active
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50',
                      ].join(' ')}
                    >
                      {tab.label}
                      <span className={active ? 'ml-1 text-white/70' : 'ml-1 text-stone-400'}>
                        {count}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div
                ref={listRef}
                className="mt-3 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1"
                aria-live="polite"
              >
                {!customerCategory && (
                  <div className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-center">
                    <p className="text-sm font-medium text-stone-800">
                      「{S03_CATEGORY_TABS.find((tab) => tab.key === category)?.label}」暂无记录
                    </p>
                    <p className="mt-1 text-xs leading-5 text-stone-500">暂无记录不等于当天没有发生。</p>
                  </div>
                )}
                {customerCategory && categoryCount === 0 && (
                  <div className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-500">
                    暂无已审核记录；这表示资料缺口，不表示今日无事件。
                  </div>
                )}
                {customerCategory &&
                  pagedRows.map((candidate) => (
                    <EventRow
                      key={candidate.eventId}
                      candidate={candidate}
                      selected={candidate.eventId === selectedId}
                      onSelect={setSelectedId}
                      onOpenDrawer={openDrawer}
                    />
                  ))}
              </div>

              {customerCategory && pageCount > 1 ? (
                <div className="mt-2 flex shrink-0 items-center justify-between text-xs text-stone-500">
                  <span>
                    共 {allRows.length} 条 · 第 {safePage + 1} / {pageCount} 页
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={safePage === 0}
                      onClick={() => setPage(safePage - 1)}
                      className="rounded-lg border border-stone-300 bg-white px-3 py-1 font-medium text-stone-700 disabled:opacity-40"
                    >
                      上一页
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= pageCount - 1}
                      onClick={() => setPage(safePage + 1)}
                      className="rounded-lg border border-stone-300 bg-white px-3 py-1 font-medium text-stone-700 disabled:opacity-40"
                    >
                      下一页
                    </button>
                  </div>
                </div>
              ) : null}

              <details className="mt-2 shrink-0 rounded-xl border border-stone-200 bg-white p-3">
                <summary className="cursor-pointer select-none text-sm font-semibold text-stone-800">
                  OA 已上报记录 · {overview.background.length} 条
                </summary>
                <ul className="mt-2.5 space-y-1.5 text-xs leading-5 text-stone-600">
                  {overview.background.map((record) => (
                    <li key={record.oaRecordId} className="flex flex-wrap gap-x-2 border-b border-stone-100 py-1.5 last:border-0">
                      <span className="font-mono text-[11px] text-stone-500">
                        {record.oaRecordId}
                      </span>
                      <span className="text-stone-800">{record.summary}</span>
                      <span className="text-stone-400">
                        {record.businessDate} · {record.externalReference}
                        {record.outsideBusinessDate ? ' · 跨业务日背景' : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            </section>

            <aside aria-label="记录详情" className="min-h-0 min-w-0 overflow-y-auto">
              {customerCategory && selected !== null ? (
                <div className="rounded-xl border border-stone-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-medium tracking-[0.16em] text-stone-400">
                        记录详情
                      </p>
                      <h2 className="mt-1 text-base font-semibold text-stone-900">{selected.summary ?? '暂无可用经营摘要'}</h2>
                    </div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${reviewTone(selected.reviewStatus)}`}
                    >
                      {selected.reviewStatusLabel}
                    </span>
                  </div>

                  <div className="mt-3 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2.5">
                    <p className="text-[11px] font-medium text-stone-500">
                      {selected.summaryMode === 'original'
                        ? '原件摘要（总部专项可见）'
                        : selected.summaryMode === 'projection'
                          ? '已审核经营摘要'
                          : '投影状态'}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-stone-900">
                      {selected.summary ?? '暂无可用经营投影'}
                    </p>
                    {selected.summaryMode === 'projection' && (
                      <p className="mt-1 text-[11px] leading-5 text-stone-500">
                        列表与详情只显示审核后的经营投影；原件正文与转写留在证据抽屉的权限校验内。
                      </p>
                    )}
                    {selected.summaryMode === 'unavailable' && (
                      <p className="mt-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] leading-5 text-amber-900">
                        该记录尚无已审核投影。缺口不等于“今日无事件”，材料与标签仍然保留。
                      </p>
                    )}
                  </div>

                  <div
                    className={
                      selected.candidateEligible
                        ? 'mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] leading-5 text-emerald-900'
                        : 'mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-900'
                    }
                  >
                    <p className="font-semibold">候选判定理由</p>
                    <p className="mt-0.5">{selected.candidateRationale}</p>
                  </div>

                  <div className="mt-3">
                    <h3 className="text-xs font-semibold text-stone-700">这条记录的判断依据</h3>
                    <dl className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {selected.dimensions.map((dimension) => (
                        <div
                          key={dimension.key}
                          className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5"
                        >
                          <dt className="text-[10px] font-medium text-stone-400">
                            {dimension.label}
                          </dt>
                          <dd className="text-xs leading-5 text-stone-800">{dimension.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  {selected.receipt !== null && (
                    <div className="mt-3 rounded-lg border border-stone-200 px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-stone-800">下游逐条回执</p>
                        <span
                          className={
                            selected.receipt.matchStatus === 'matched'
                              ? 'text-[11px] text-stone-600'
                              : 'text-[11px] font-medium text-violet-900'
                          }
                        >
                          {selected.receipt.matchStatusLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-5 text-stone-600">
                        {selected.receipt.reason}
                      </p>
                      <p className="mt-1 text-[11px] text-stone-500">
                        来源 {selected.receipt.externalReference} · 覆盖{' '}
                        {formatDateTime(selected.receipt.coverageStart)} →{' '}
                        {formatDateTime(selected.receipt.coverageEnd)} · 版本 rev{' '}
                        {selected.receipt.receiptVersion} · {selected.receipt.comparabilityLabel}
                      </p>
                      {selected.receipt.comparability === 'stale' && (
                        <p className="mt-1 rounded border border-orange-300 bg-orange-50 px-2 py-1 text-[11px] leading-5 text-orange-900">
                          该回执已过期或范围不符，只作参考，不覆盖当前复核状态。
                        </p>
                      )}
                    </div>
                  )}

                  {selected.sourceNotes.length > 0 && (
                    <div className="mt-3">
                      <h3 className="text-xs font-semibold text-stone-700">补录来源标注</h3>
                      <ul className="mt-1 space-y-1 text-[11px] leading-5 text-stone-600">
                        {selected.sourceNotes.map((note) => (
                          <li key={note.noteId} className="rounded border border-stone-200 px-2 py-1">
                            <span className="font-medium text-stone-800">
                              {note.kind === 'employee_retelling' ? '员工转述' : '未上报'}
                            </span>
                            <span className="ml-2">{note.text}</span>
                            <span className="ml-2 text-stone-400">
                              {note.createdBy} · rev {note.revision}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {overview.permissions.canAppendMetadata && (
                    <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2.5">
                      <h3 className="text-xs font-semibold text-sky-950">补录来源标注</h3>
                      <p className="mt-0.5 text-[11px] leading-5 text-sky-900">
                        收银员只能追加来源标注，不能确认、驳回或挂起事件。
                      </p>
                      <textarea
                        value={metadataText}
                        onChange={(event) => setMetadataText(event.target.value)}
                        rows={2}
                        placeholder="可选：补充一句现场说明"
                        className="mt-1.5 w-full rounded-lg border border-sky-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                      />
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={metadataBusy}
                          onClick={() => void handleAppendSourceNote('employee_retelling')}
                          className="rounded-lg border border-sky-400 bg-white px-2.5 py-1 text-[11px] font-medium text-sky-900 disabled:opacity-50"
                        >
                          标记为员工转述
                        </button>
                        <button
                          type="button"
                          disabled={metadataBusy}
                          onClick={() => void handleAppendSourceNote('not_reported')}
                          className="rounded-lg border border-sky-400 bg-white px-2.5 py-1 text-[11px] font-medium text-sky-900 disabled:opacity-50"
                        >
                          标记为未上报
                        </button>
                      </div>
                      {metadataNotice !== null && (
                        <p className="mt-1 text-[11px] leading-5 text-sky-950">{metadataNotice}</p>
                      )}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openDrawer(selected.eventId)}
                      className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white"
                    >
                      查看录音与核实
                    </button>

                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
                  {customerCategory ? '选择左侧一条记录查看详情' : '当前类别暂无记录'}
                </div>
              )}
            </aside>
          </div>


        </div>
      )}

      <EvidenceDrawer
        open={drawerOpen}
        eventId={drawerEventId}
        onClose={closeDrawer}
        onChanged={() => setReloadToken((token) => token + 1)}
      />
    </div>
  )
}

export default EventsPage
