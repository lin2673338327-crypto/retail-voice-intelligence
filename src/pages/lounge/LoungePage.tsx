import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  DataStateBadge,
  GapExplainer,
  PrototypeTag,
  ServiceErrorBanner,
} from '../../components/common'
import type { ServiceFailureResult } from '../../service'
import {
  loadLoungeOverview,
  type LoungeObservationCardView,
  type LoungeOverviewView,
  type LoungeThresholdCheckView,
} from '../../service/evidence-lounge'
import { createDemoRequestContext, useDemoStore } from '../../stores/useDemoStore'

const CARD_CLASS = 'rounded-2xl border border-stone-200 bg-white p-5'
const PRIMARY_BUTTON =
  'rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300'

function formatDateTime(iso: string): string {
  return iso.replace('T', ' ').replace(/:\d{2}([+-]\d{2}:\d{2})$/, '$1')
}

function ThresholdCheck({ check }: { check: LoungeThresholdCheckView }) {
  return (
    <li className="rounded-lg border border-stone-200 bg-stone-50/60 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-stone-800">{check.label}</span>
        <span
          className={
            check.passed
              ? 'rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-900'
              : 'rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] text-amber-900'
          }
        >
          {check.passed ? '通过' : '未通过'}
        </span>
      </div>
      <p className="mt-1 text-[11px] leading-5 text-stone-500">
        要求 {check.required} · 实际 {check.actual}
      </p>
      {check.note !== '' ? (
        <p className="mt-1 text-[11px] leading-5 text-amber-900">{check.note}</p>
      ) : null}
    </li>
  )
}

function ObservationCard({ observation }: { observation: LoungeObservationCardView }) {
  return (
    <article data-observation-store={observation.storeId} className={CARD_CLASS}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-stone-500">{observation.storeLabel}</p>
          <h3 className="mt-0.5 text-base font-semibold text-stone-900">
            {observation.topicLabel}
          </h3>
          <p className="mt-1 text-xs tabular-nums text-stone-500">
            观察窗口 {observation.windowLabel}
          </p>
        </div>
        {observation.sufficient ? (
          <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-900">
            达到门槛
          </span>
        ) : (
          <DataStateBadge
            state="insufficient"
            label="样本不足"
            detail={`${observation.segmentCount} 片段 · ${observation.businessDayCount} 业务日`}
          />
        )}
      </div>

      {observation.sufficient && observation.share !== null ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
          <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4">
            <p className="text-xs text-stone-500">负向片段占已分类片段</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-stone-900">
              {observation.share.fractionLabel}
            </p>
            <p className="mt-1 text-sm font-medium tabular-nums text-stone-700">
              约 {observation.share.percentageLabel}
            </p>
            <p className="mt-2 text-[11px] leading-5 text-stone-500">
              分母只含已分类片段；未知量单列，不并入分母。
            </p>
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-stone-300 bg-white px-2 py-0.5 text-[11px] text-stone-700">
                正向 {observation.breakdown.positive}
              </span>
              <span className="rounded-full border border-stone-300 bg-white px-2 py-0.5 text-[11px] text-stone-700">
                中立 {observation.breakdown.neutral}
              </span>
              <span className="rounded-full border border-stone-300 bg-white px-2 py-0.5 text-[11px] text-stone-700">
                负向 {observation.breakdown.negative}
              </span>
            </div>
            <DataStateBadge
              state="zero"
              label={`未知量 ${observation.unknownCount}`}
              detail="明确为 0，不并入分母"
            />
            <p className="text-[11px] leading-5 text-stone-500">
              达到门槛不代表绝对匿名保证；仍不提供个人字段。
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/50 px-3.5 py-3">
          <p className="text-sm leading-6 text-amber-900">{observation.reason}</p>
          <p className="mt-1 text-[11px] leading-5 text-amber-800">
            仅展示片段数与业务日覆盖，不展示比例、百分比或排名。
          </p>
        </div>
      )}

      {observation.sampleNote !== null ? (
        <p className="mt-3 rounded-lg border border-dashed border-stone-300 bg-stone-50 px-3 py-2 text-xs leading-5 text-stone-600">
          {observation.sampleNote}
        </p>
      ) : null}

      <div className="mt-4">
        <p className="text-xs font-medium text-stone-700">门槛检查</p>
        <ul className="mt-2 space-y-1.5">
          {observation.thresholdChecks.map((check) => (
            <ThresholdCheck key={check.key} check={check} />
          ))}
        </ul>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3 text-[11px] text-stone-500">
        <span>{observation.projectionLabel}</span>
        <span>不含姓名 · 不含稳定匿名编号 · 不含排名</span>
      </div>
    </article>
  )
}

export function LoungePage() {
  const actorId = useDemoStore((state) => state.actorId)
  const generation = useDemoStore((state) => state.seed.generation)
  const clock = useDemoStore((state) => state.seed.clock)

  const [view, setView] = useState<LoungeOverviewView | null>(null)
  const [failure, setFailure] = useState<ServiceFailureResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    loadLoungeOverview(createDemoRequestContext()).then((result) => {
      if (cancelled) return
      if (result.ok) {
        setView(result.data)
        setFailure(null)
      } else {
        setView(null)
        setFailure(result)
      }
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [actorId, generation, clock, reloadToken])

  return (
    <div className="min-h-full px-10 py-10">
      <header className="mt-4 flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-stone-900">
            门店群体议题
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-stone-500">
            休息室只做聚合群体观察：至少 3 个独立片段、覆盖 2 个业务日、通过去识别审核。
            未达门槛只显示“样本不足”，不给百分比，也不生成姓名、稳定匿名编号或排名。
          </p>
          <div className="mt-3">
            <PrototypeTag kind="preset" />
            <span className="ml-2 text-xs text-stone-400">
              议题卡与阈值检查均为预置结果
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
            能力 review {view === null ? '—' : view.canReview ? '可用' : '不可用'}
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
          <p className="text-sm text-stone-500">
            {loading ? '正在读取群体议题预置结果…' : '暂无结果'}
          </p>
          <div className="h-24 animate-pulse rounded-2xl bg-white" />
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          <section className="rounded-2xl bg-stone-900 px-6 py-5 text-stone-50">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold">休息室禁录（硬边界）</h2>
              <PrototypeTag kind="preset" />
            </div>
            <p className="mt-2 max-w-4xl text-sm leading-6 text-stone-200">
              {view.hardBoundary}
            </p>
          </section>

          <section className={CARD_CLASS} aria-labelledby="threshold-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="threshold-heading" className="text-base font-semibold text-stone-900">
                  群体议题门槛
                </h2>
                <p className="mt-1 text-xs text-stone-500">
                  三项同时满足才形成可展示的群体观察；缺一项即“样本不足”。
                </p>
              </div>
              <PrototypeTag kind="preset" />
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-4">
                <p className="text-xs text-stone-500">独立片段</p>
                <p className="mt-1 text-lg font-semibold text-stone-900">
                  {view.threshold.segmentsLabel}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-stone-500">
                  独立录音才计入；同一切片不重复计数。
                </p>
              </div>
              <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-4">
                <p className="text-xs text-stone-500">业务日覆盖</p>
                <p className="mt-1 text-lg font-semibold text-stone-900">
                  {view.threshold.businessDaysLabel}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-stone-500">
                  同一天再多片段也只覆盖 1 个业务日。
                </p>
              </div>
              <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-4">
                <p className="text-xs text-stone-500">去识别审核</p>
                <p className="mt-1 text-lg font-semibold text-stone-900">
                  {view.threshold.deidentificationLabel}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-stone-500">
                  审核对象是聚合投影，不是个人录音。
                </p>
              </div>
            </div>

            <div className="mt-3 grid gap-2 text-xs leading-5 text-amber-900 sm:grid-cols-2">
              <p className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2">
                {view.threshold.passNote}
              </p>
              <p className="rounded-lg border border-dashed border-stone-300 bg-stone-50 px-3 py-2 text-stone-600">
                {view.threshold.splitSegmentNote}
              </p>
            </div>
          </section>

          <section aria-labelledby="observations-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="observations-heading" className="text-lg font-semibold text-stone-900">
                  群体议题卡
                </h2>
                <p className="mt-1 text-sm text-stone-500">{view.orderingNote}</p>
              </div>
              <PrototypeTag kind="preset" />
            </div>

            {view.observations.length === 0 ? (
              <div className="mt-4 max-w-3xl">
                <GapExplainer
                  gap={
                    view.gaps[0] ?? {
                      missing: '授权门店内的群体议题',
                      reason: '当前身份门店范围内没有可展示的群体议题。',
                      reasonKind: 'uncollected',
                      owner: '门店运营与知识运营',
                      workaround: '切换到有范围的身份查看合成样例。',
                    }
                  }
                  title="没有可展示的群体议题"
                />
              </div>
            ) : (
              <div className="mt-4 grid gap-4 xl:grid-cols-2">
                {view.observations.map((observation) => (
                  <ObservationCard
                    key={observation.observationId}
                    observation={observation}
                  />
                ))}
              </div>
            )}
          </section>

          <section className={CARD_CLASS} aria-labelledby="privacy-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="privacy-heading" className="text-base font-semibold text-stone-900">
                去识别与隐私底线
              </h2>
              <DataStateBadge state="zero" label="个人字段 0" detail="不含稳定匿名编号与排名" />
            </div>
            <ul className="mt-3 grid gap-2 text-xs leading-5 text-stone-600 sm:grid-cols-2">
              {view.privacyStatements.map((statement) => (
                <li
                  key={statement}
                  className="rounded-lg border border-stone-200 bg-stone-50/60 px-3 py-2"
                >
                  {statement}
                </li>
              ))}
            </ul>
            {view.notes.length > 0 ? (
              <div className="mt-4 border-t border-stone-100 pt-3">
                <p className="text-xs font-medium text-stone-700">样本口径备注</p>
                <ul className="mt-1.5 space-y-1 text-[11px] leading-5 text-stone-500">
                  {view.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </div>
            ) : null}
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

          <section className="rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-stone-900">下一步与返回</h2>
            <div className="mt-3 flex flex-wrap gap-3">
              <Link
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
                to={view.exits.eventsHref}
              >
                查看 S03 证据抽屉链路 →
              </Link>
              <Link
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
                to={view.exits.evidenceHref}
              >
                记录与依据 →
              </Link>
              <Link
                className="rounded-lg px-3.5 py-2 text-sm text-stone-500 hover:text-stone-800"
                to={view.exits.homeHref}
              >
                返回演示首页
              </Link>
            </div>
            <p className="mt-4 border-t border-stone-100 pt-3 text-xs leading-5 text-stone-500">
              跳转只携带门店与业务日；管理者无法从群体议题卡跳到原始音频，原件调取须走
              “记录与依据”页的授权流程。
            </p>
          </section>
        </div>
      )}
    </div>
  )
}

export default LoungePage
