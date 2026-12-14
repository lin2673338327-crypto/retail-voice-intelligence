import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  DataStateBadge,
  GapExplainer,
  PrototypeTag,
  ServiceErrorBanner,
} from '../../components/common'
import type { ServiceFailureResult } from '../../service'
import {
  loadEvidenceGovernance,
  type CascadeTone,
  type EvidenceGovernanceView,
  type EvidenceGapView,
  type RetentionAvailability,
} from '../../service/evidence-lounge'
import { createDemoRequestContext, useDemoStore } from '../../stores/useDemoStore'

const CARD_CLASS = 'rounded-2xl border border-stone-200 bg-white p-5'
const PRIMARY_BUTTON =
  'rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300'
const INPUT_CLASS =
  'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 focus:ring-2 focus:ring-stone-200'

const CASCADE_TONE: Record<CascadeTone, string> = {
  invalid: 'border-rose-300 bg-rose-50 text-rose-900',
  recheck: 'border-amber-300 bg-amber-50 text-amber-900',
  prompt: 'border-sky-300 bg-sky-50 text-sky-900',
  unchanged: 'border-stone-300 bg-stone-100 text-stone-700',
}

function formatDateTime(iso: string): string {
  return iso.replace('T', ' ').replace(/:\d{2}([+-]\d{2}:\d{2})$/, '$1')
}

function RetentionStatus({ state }: { state: RetentionAvailability }) {
  if (state === 'expired') {
    return <DataStateBadge state="stale" label="已到期" detail="不可用" />
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-900">
      可用
    </span>
  )
}

function OutOfScope({ gap }: { gap: EvidenceGapView | null }) {
  if (gap === null) return null
  return <GapExplainer gap={gap} title="当前范围不可展示" />
}

export function EvidenceGovernancePage() {
  const actorId = useDemoStore((state) => state.actorId)
  const generation = useDemoStore((state) => state.seed.generation)
  const clock = useDemoStore((state) => state.seed.clock)

  const [keyword, setKeyword] = useState('')
  const [submittedKeyword, setSubmittedKeyword] = useState('')
  const [view, setView] = useState<EvidenceGovernanceView | null>(null)
  const [failure, setFailure] = useState<ServiceFailureResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    loadEvidenceGovernance(createDemoRequestContext(), { keyword: submittedKeyword }).then(
      (result) => {
        if (cancelled) return
        if (result.ok) {
          setView(result.data)
          setFailure(null)
        } else {
          setView(null)
          setFailure(result)
        }
        setLoading(false)
      },
    )
    return () => {
      cancelled = true
    }
  }, [actorId, generation, clock, submittedKeyword, reloadToken])

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmittedKeyword(keyword.trim())
  }

  return (
    <div className="min-h-full px-10 py-10">
      <header className="mt-4 flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-stone-900">
            查看记录与依据 · 治理侧
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-stone-500">
            普通原声 30 天、敏感原声 7 天、文本 180 天，全部从发生时起算；到期不能靠重拉续期。
            一次撤回会同时影响引用、人才复核、未提交日报确认与已提交日报快照。
          </p>
          <div className="mt-3">
            <PrototypeTag kind="preset" />
            <span className="ml-2 text-xs text-stone-400">
              留存、撤回连锁、隐私与分享结果均为预置
            </span>
          </div>
        </div>

        <aside className="shrink-0 rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs leading-5 text-stone-500">
          <p>
            当前角色{' '}
            <span className="font-medium text-stone-900">
              {view?.roleLabels.join('、') ?? '读取中'}
            </span>
          </p>
          <p className="mt-1">门店范围 {view?.storeScopeLabel ?? '读取中'}</p>
          <p className="mt-1 tabular-nums">模拟时间 {formatDateTime(clock)}</p>
          <p className="mt-1">
            能力 evidence.listen{' '}
            {view === null ? '—' : view.canListenEvidence ? '可用' : '不可用'}
          </p>
        </aside>
      </header>

      {failure !== null ? (
        <div className="mt-8 max-w-3xl">
          <ServiceErrorBanner
            code={failure.error}
            message={failure.message}
            requestId={failure.requestId}
            details={failure.details as unknown as Record<string, unknown> | undefined}
            actions={
              <button
                type="button"
                className={PRIMARY_BUTTON}
                onClick={() => setReloadToken((token) => token + 1)}
              >
                重试读取
              </button>
            }
          />
        </div>
      ) : view === null ? (
        <div className="mt-8 space-y-3">
          <p className="text-sm text-stone-500">{loading ? '正在读取治理预置结果…' : '暂无结果'}</p>
          <div className="h-24 animate-pulse rounded-2xl bg-white" />
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          <section className={CARD_CLASS} aria-labelledby="search-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="search-heading" className="text-base font-semibold text-stone-900">
                  证据检索
                </h2>
                <p className="mt-1 text-xs text-stone-500">
                  检索当前授权门店的 S03 当前主候选；结果只携带门店与业务日跳转证据链路。
                </p>
              </div>
              <PrototypeTag kind="preset" />
            </div>

            <form className="mt-4 flex flex-wrap gap-2" onSubmit={handleSearch}>
              <label className="min-w-[220px] flex-1">
                <span className="sr-only">检索关键词</span>
                <input
                  className={INPUT_CLASS}
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  placeholder="输入事件号（如 E-S03-02）或摘要关键词"
                />
              </label>
              <button type="submit" className={PRIMARY_BUTTON} disabled={loading}>
                检索
              </button>
            </form>

            <p className="mt-3 text-xs leading-5 text-stone-500">{view.search.note}</p>

            {view.search.sourceGap !== null ? (
              <div className="mt-4 space-y-3">
                <DataStateBadge state="unknown" label="未检索" detail="范围或匹配条件不满足" />
                <GapExplainer gap={view.search.sourceGap} title="检索缺口" />
              </div>
            ) : (
              <div className="mt-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                  {view.search.totalMatched === 0 ? (
                    <DataStateBadge
                      state="zero"
                      label="无匹配"
                      detail={`已检索 ${view.search.scannedCount} 条主候选`}
                    />
                  ) : (
                    <span className="rounded-full border border-stone-300 bg-stone-50 px-2 py-0.5 text-xs font-medium text-stone-700">
                      {view.search.totalMatched} 条匹配
                      <span className="ml-1 font-normal text-stone-500">
                        · 已检索 {view.search.scannedCount} 条
                      </span>
                    </span>
                  )}
                  {view.search.totalMatched > view.search.hits.length ? (
                    <span>仅展示前 {view.search.hits.length} 条</span>
                  ) : null}
                </div>

                {view.search.hits.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-3 py-3 text-sm leading-6 text-stone-600">
                    当前关键词没有匹配记录。无匹配是“明确为 0”，不是数据缺失；可以清空关键词查看默认列表。
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {view.search.hits.map((hit) => (
                      <li
                        key={hit.eventId}
                        className="rounded-xl border border-stone-200 bg-white p-3.5"
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                          <span className="font-mono text-[11px] text-stone-600">{hit.eventId}</span>
                          <span className="rounded-full border border-stone-300 bg-stone-50 px-2 py-0.5 text-[11px] text-stone-700">
                            {hit.reviewStatusLabel}
                          </span>
                          {hit.hasProjection ? (
                            <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-900">
                              有已审投影
                            </span>
                          ) : (
                            <DataStateBadge state="unknown" label="无投影" />
                          )}
                          {hit.summaryMode === 'unavailable' ? (
                            <DataStateBadge state="unknown" label="摘要不可用" />
                          ) : null}
                        </div>
                        <p className="mt-2 text-sm leading-6 text-stone-900">
                          {hit.summary ?? '当前身份只能看到投影状态，摘要不可用。'}
                        </p>
                        <Link
                          className="mt-2 inline-block text-xs font-medium text-stone-700 underline underline-offset-4 hover:text-stone-900"
                          to={hit.linkHref}
                        >
                          在 S03 证据链路中打开 →
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          <section aria-labelledby="retention-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="retention-heading" className="text-lg font-semibold text-stone-900">
                  留存与到期
                </h2>
                <p className="mt-1 text-sm text-stone-500">{view.retention.fromOccurrenceNote}</p>
              </div>
              <PrototypeTag kind="preset" />
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {view.retention.rules.map((rule) => (
                <article key={rule.key} className={CARD_CLASS}>
                  <p className="text-xs font-medium text-stone-500">{rule.label}</p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums text-stone-900">
                    {rule.days}
                    <span className="ml-1 text-sm font-normal text-stone-500">天</span>
                  </p>
                  <p className="mt-1 text-xs text-stone-500">{rule.basis}</p>
                  <p className="mt-3 text-xs leading-5 text-stone-600">{rule.note}</p>
                </article>
              ))}
            </div>

            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-3 text-sm leading-6 text-amber-900">
              {view.retention.noRenewalNote}
            </div>

            {view.storeDataVisible ? (
              <>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {view.retention.assets.map((asset) => (
                    <article key={asset.key} className={CARD_CLASS}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-stone-900">{asset.label}</p>
                          <p className="mt-0.5 text-xs text-stone-500">
                            {asset.sensitivityLabel} · {asset.assetRef}
                          </p>
                        </div>
                        <PrototypeTag kind="preset" />
                      </div>
                      <dl className="mt-3 space-y-2 text-xs leading-5 text-stone-600">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <dt>发生时</dt>
                          <dd className="tabular-nums text-stone-900">
                            {formatDateTime(asset.occurredAt)}
                          </dd>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <dt>原声到期（{asset.audioDays} 天）</dt>
                          <dd className="flex items-center gap-2">
                            <span className="tabular-nums text-stone-900">
                              {formatDateTime(asset.audioRetentionUntil)}
                            </span>
                            <RetentionStatus state={asset.audioExpired ? 'expired' : 'available'} />
                          </dd>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <dt>文本到期（{asset.textDays} 天）</dt>
                          <dd className="flex items-center gap-2">
                            <span className="tabular-nums text-stone-900">
                              {formatDateTime(asset.textRetentionUntil)}
                            </span>
                            <RetentionStatus state={asset.textExpired ? 'expired' : 'available'} />
                          </dd>
                        </div>
                      </dl>
                      <p className="mt-3 text-xs leading-5 text-stone-500">{asset.note}</p>
                    </article>
                  ))}
                </div>

                <div className="mt-4 grid gap-4 lg:grid-cols-3">
                  {view.retention.checkpoints.map((checkpoint) => (
                    <article key={checkpoint.checkpointId} className={CARD_CLASS}>
                      <p className="text-sm font-semibold text-stone-900">{checkpoint.label}</p>
                      <p className="mt-0.5 tabular-nums text-xs text-stone-500">
                        {formatDateTime(checkpoint.at)}
                      </p>
                      <ul className="mt-3 space-y-2">
                        {checkpoint.rows.map((row) => (
                          <li
                            key={row.key}
                            className="flex items-center justify-between gap-2 rounded-lg border border-stone-100 bg-stone-50/60 px-2.5 py-1.5 text-xs"
                          >
                            <span className="text-stone-600">{row.label}</span>
                            <RetentionStatus state={row.state} />
                          </li>
                        ))}
                      </ul>
                      <p className="mt-3 text-xs leading-5 text-stone-500">{checkpoint.note}</p>
                    </article>
                  ))}
                </div>
                <p className="mt-3 text-xs text-stone-400">{view.retention.computedNote}</p>
              </>
            ) : (
              <div className="mt-4">
                <OutOfScope
                  gap={
                    view.retention.assetsNote === null
                      ? null
                      : {
                          missing: 'S03 录音的到期时间',
                          reason: view.retention.assetsNote,
                          reasonKind: 'no_permission',
                          owner: '区域经营或总部专项',
                          workaround: '通用留存规则仍可查看；切换到有 S03 范围的身份查看样例。',
                        }
                  }
                />
              </div>
            )}
          </section>

          <section aria-labelledby="withdrawal-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="withdrawal-heading" className="text-lg font-semibold text-stone-900">
                  撤回连锁影响
                </h2>
                <p className="mt-1 text-sm text-stone-500">{view.withdrawal.triggerNote}</p>
              </div>
              <PrototypeTag kind="preset" />
            </div>

            {view.withdrawal.available ? (
              <div className="mt-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                  <span className="rounded-full border border-stone-300 bg-stone-50 px-2 py-0.5">
                    触发对象
                  </span>
                  <span className="font-mono text-[11px] text-stone-700">
                    {view.withdrawal.eventId}
                  </span>
                  <span>{view.withdrawal.summaryLabel}</span>
                </div>

                <div className="mt-3 overflow-x-auto rounded-2xl border border-stone-200 bg-white">
                  <table className="w-full min-w-[760px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50 text-left text-xs text-stone-500">
                        <th className="px-4 py-2.5 font-medium">依赖对象</th>
                        <th className="px-4 py-2.5 font-medium">{view.withdrawal.beforeLabel}</th>
                        <th className="px-4 py-2.5 font-medium">{view.withdrawal.afterLabel}</th>
                        <th className="px-4 py-2.5 font-medium">说明</th>
                      </tr>
                    </thead>
                    <tbody>
                      {view.withdrawal.rows.map((row) => (
                        <tr key={row.key} className="border-b border-stone-100 last:border-0">
                          <td className="px-4 py-3 align-top text-xs font-medium text-stone-800">
                            {row.label}
                          </td>
                          <td className="px-4 py-3 align-top text-xs text-stone-600">
                            {row.before}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <span
                              className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${CASCADE_TONE[row.tone]}`}
                            >
                              {row.after}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top text-xs leading-5 text-stone-500">
                            {row.note}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <Link
                  className="mt-3 inline-block text-xs font-medium text-stone-700 underline underline-offset-4 hover:text-stone-900"
                  to={view.withdrawal.linkHref}
                >
                  打开 S03 证据抽屉链路（只带门店与日期）→
                </Link>
              </div>
            ) : (
              <div className="mt-4">
                <OutOfScope
                  gap={
                    view.withdrawal.gateNote === null
                      ? null
                      : {
                          missing: 'S03 证据撤回样例',
                          reason: view.withdrawal.gateNote,
                          reasonKind: 'no_permission',
                          owner: '区域经营或总部专项',
                          workaround: '切换到有 S03 范围的身份查看撤回前后对比。',
                        }
                  }
                />
              </div>
            )}
          </section>

          <section aria-labelledby="privacy-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="privacy-heading" className="text-lg font-semibold text-stone-900">
                  隐私、去识别与请求
                </h2>
                <p className="mt-1 text-sm text-stone-500">
                  到期、撤回同意、删除与法务保全分别记录；法务保全只做模拟受限。
                </p>
              </div>
              <PrototypeTag kind="preset" />
            </div>

            {view.privacy.available ? (
              <div className="mt-4 space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  {view.privacy.records.map((record) => (
                    <article key={record.key} className={CARD_CLASS}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-stone-900">
                          {record.label} · {record.sensitivityLabel}
                        </p>
                        <span className="text-[11px] text-stone-500">{record.assetRef}</span>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-stone-500">
                        发生时 {formatDateTime(record.occurredAt)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-stone-500">
                        <span className="inline-flex items-center gap-1.5">
                          原声
                          <RetentionStatus state={record.audioExpired ? 'expired' : 'available'} />
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          文本
                          <RetentionStatus state={record.textExpired ? 'expired' : 'available'} />
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-stone-500">{record.note}</p>
                    </article>
                  ))}
                </div>

                {view.privacy.resignedProfile !== null ? (
                  <article className={CARD_CLASS}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-stone-900">离职声纹模板</h3>
                      <DataStateBadge state="stale" label="模板已停用" />
                    </div>
                    <dl className="mt-3 grid gap-2 text-xs leading-5 text-stone-600 sm:grid-cols-2">
                      <div>
                        <dt className="text-stone-400">模板</dt>
                        <dd className="text-stone-800">{view.privacy.resignedProfile.profileRef}</dd>
                      </div>
                      <div>
                        <dt className="text-stone-400">同意状态</dt>
                        <dd className="text-stone-800">{view.privacy.resignedProfile.consentLabel}</dd>
                      </div>
                      <div>
                        <dt className="text-stone-400">启用状态</dt>
                        <dd className="text-stone-800">{view.privacy.resignedProfile.activeLabel}</dd>
                      </div>
                      <div>
                        <dt className="text-stone-400">适用点位</dt>
                        <dd className="text-stone-800">
                          {view.privacy.resignedProfile.applicableLabel}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-stone-400">模拟清除时间</dt>
                        <dd className="tabular-nums text-stone-800">
                          {view.privacy.resignedProfile.purgeDueAt === null
                            ? '未安排'
                            : formatDateTime(view.privacy.resignedProfile.purgeDueAt)}
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-3 text-xs leading-5 text-stone-500">
                      {view.privacy.resignedProfile.note}
                    </p>
                  </article>
                ) : null}

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
                  <article className={CARD_CLASS}>
                    <h3 className="text-sm font-semibold text-stone-900">隐私请求</h3>
                    <ul className="mt-3 space-y-2">
                      {view.privacy.requests.map((request) => (
                        <li
                          key={request.requestId}
                          className="rounded-xl border border-stone-200 bg-stone-50/60 p-3"
                        >
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-medium text-stone-800">{request.typeLabel}</span>
                            <span className="rounded-full border border-stone-300 bg-white px-2 py-0.5 text-[11px] text-stone-700">
                              {request.stateLabel}
                            </span>
                            {request.simulatedOnly ? (
                              <DataStateBadge
                                state="unknown"
                                label={request.verificationLabel ?? '待生产核验'}
                              />
                            ) : null}
                          </div>
                          <p className="mt-1.5 text-xs leading-5 text-stone-600">{request.reason}</p>
                          <p className="mt-1 text-[11px] text-stone-500">
                            对象 {request.resourceLabel}
                            {request.reviewedByLabel === null
                              ? ''
                              : ` · 复核 ${request.reviewedByLabel}`}
                          </p>
                          {request.decisionReason !== null ? (
                            <p className="mt-1 text-[11px] leading-5 text-stone-500">
                              处理说明 {request.decisionReason}
                            </p>
                          ) : null}
                          {request.reviewDueAt !== null ? (
                            <p className="mt-1 text-[11px] tabular-nums text-stone-500">
                              复核截止 {formatDateTime(request.reviewDueAt)}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </article>

                  {view.privacy.legalHold !== null ? (
                    <article className="rounded-2xl border border-amber-300 bg-amber-50/50 p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-stone-900">法务保全（legal_hold）</h3>
                        <DataStateBadge state="unknown" label="待生产核验" />
                      </div>
                      <p className="mt-2 text-sm leading-6 text-stone-800">
                        {view.privacy.legalHold.holdReason}
                      </p>
                      <dl className="mt-3 space-y-1.5 text-xs leading-5 text-stone-600">
                        <div className="flex justify-between gap-2">
                          <dt>状态</dt>
                          <dd className="text-stone-800">{view.privacy.legalHold.stateLabel}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt>复核截止</dt>
                          <dd className="tabular-nums text-stone-800">
                            {view.privacy.legalHold.reviewDueAt === null
                              ? '未安排'
                              : formatDateTime(view.privacy.legalHold.reviewDueAt)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt>审批角色</dt>
                          <dd className="text-stone-800">
                            {view.privacy.legalHold.approvedByLabel ?? '—'}
                          </dd>
                        </div>
                      </dl>
                      <p className="mt-3 text-xs leading-5 text-amber-900">
                        {view.privacy.legalHold.note}
                      </p>
                    </article>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <OutOfScope
                  gap={
                    view.privacy.gateNote === null
                      ? null
                      : {
                          missing: 'S03 隐私样例与请求',
                          reason: view.privacy.gateNote,
                          reasonKind: 'no_permission',
                          owner: '区域经营或总部专项',
                          workaround: '切换到有 S03 范围的身份查看隐私请求状态。',
                        }
                  }
                />
              </div>
            )}
          </section>

          <section aria-labelledby="sharing-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="sharing-heading" className="text-lg font-semibold text-stone-900">
                  外发与分享规则
                </h2>
                <p className="mt-1 text-sm text-stone-500">
                  私库隔离、版本独立接受、无权 few-shot 阻断、撤销只阻新调用。
                </p>
              </div>
              <PrototypeTag kind="preset" />
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-3">
              {view.sharing.libraries.map((library) => (
                <article key={library.libraryId} className={CARD_CLASS}>
                  <p className="text-sm font-semibold text-stone-900">{library.name}</p>
                  <p className="mt-1 text-xs text-stone-500">
                    所有者角色 {library.ownerRoleLabel}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-stone-600">{library.isolationNote}</p>
                  <p className="mt-2 text-[11px] text-stone-400">
                    委托 {library.delegatedCount} 个身份
                  </p>
                </article>
              ))}
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
              <article className={CARD_CLASS}>
                <h3 className="text-sm font-semibold text-stone-900">共享接受与撤销</h3>
                <p className="mt-1 text-xs text-stone-500">{view.sharing.acceptanceRule}</p>
                <ul className="mt-3 space-y-2">
                  {view.sharing.events.map((event) => (
                    <li
                      key={event.shareId}
                      className="rounded-xl border border-stone-200 bg-stone-50/60 p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-medium text-stone-800">{event.skillLabel}</span>
                        <span className="rounded-full border border-stone-300 bg-white px-2 py-0.5 text-[11px] text-stone-700">
                          {event.stateLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-stone-500">
                        {event.fromLabel} → {event.toLabel}
                      </p>
                      <p className="mt-1.5 text-xs leading-5 text-stone-600">{event.note}</p>
                    </li>
                  ))}
                </ul>
              </article>

              <div className="space-y-4">
                <article className="rounded-2xl border border-rose-300 bg-rose-50/50 p-5">
                  <h3 className="text-sm font-semibold text-stone-900">无权 few-shot 阻断</h3>
                  <p className="mt-2 text-sm leading-6 text-stone-800">
                    {view.sharing.fewShotBlocked.note}
                  </p>
                  <p className="mt-2 text-xs text-stone-600">
                    预期错误码{' '}
                    <span className="font-mono text-[11px] text-rose-900">
                      {view.sharing.fewShotBlocked.expectedErrorLabel}
                    </span>
                  </p>
                </article>

                <article className={CARD_CLASS}>
                  <h3 className="text-sm font-semibold text-stone-900">导出边界</h3>
                  <p className="mt-2 text-xs leading-5 text-stone-600">
                    可导出：{view.sharing.exportBoundary.allowed}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-stone-600">
                    本期关闭：{view.sharing.exportBoundary.closed}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-stone-500">
                    {view.sharing.exportBoundary.note}
                  </p>
                </article>
              </div>
            </div>

            <p className="mt-3 text-xs leading-5 text-stone-500">
              撤销说明：{view.sharing.revoke.note}
            </p>
          </section>

          <section aria-labelledby="gaps-heading">
            <h2 id="gaps-heading" className="text-lg font-semibold text-stone-900">
              缺口说明
            </h2>
            <div className="mt-4 space-y-3">
              {view.gaps.map((gap) => (
                <GapExplainer key={`${gap.missing}:${gap.reasonKind}`} gap={gap} />
              ))}
            </div>
          </section>

          <section aria-labelledby="exits-heading" className="rounded-2xl border border-stone-200 bg-white p-5">
            <h2 id="exits-heading" className="text-sm font-semibold text-stone-900">
              下一步与返回
            </h2>
            <div className="mt-3 flex flex-wrap gap-3">
              <Link
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
                to={view.exits.loungeHref}
              >
                门店群体议题 →
              </Link>
              <Link
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
                to={view.exits.eventsHref}
              >
                S03 证据抽屉链路 →
              </Link>
              <Link
                className="rounded-lg px-3.5 py-2 text-sm text-stone-500 hover:text-stone-800"
                to={view.exits.homeHref}
              >
                返回演示首页
              </Link>
            </div>
            <ul className="mt-4 space-y-1.5 border-t border-stone-100 pt-3 text-xs leading-5 text-stone-500">
              {view.boundaryNotes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  )
}

export default EvidenceGovernancePage
