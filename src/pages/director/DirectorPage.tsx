import { useEffect, useRef, useState } from 'react'
import {
  DataStateBadge,
  GapExplainer,
  ServiceErrorBanner,
  type DataState,
} from '../../components/common'
import type {
  AnswerRating,
  DecisionIntent,
  ExecutionState,
  FeedbackChannel,
  OutcomeState,
} from '../../domain'
import type { ServiceFailureResult } from '../../service'
import { CHANNEL_OWNER_ROLES } from '../../service/knowledge-evolution'
import {
  askDirector,
  DIRECTOR_EXTENSION_SLOT,
  DIRECTOR_REDLINES,
  listDirectorQuestions,
  type DirectorAnswerView,
  type DirectorAskResult,
  type DirectorBlockedSecurityView,
  type DirectorBlockedView,
  type DirectorFactView,
  type DirectorGapView,
  type DirectorGuardrailView,
  type DirectorQuestionInput,
  type DirectorQuestionOption,
} from '../../service/director'
import { EvolutionPanel } from '../evolution/EvolutionPanel'
import {
  createDemoRequestContext,
  useCurrentSession,
  useDemoStore,
} from '../../stores/useDemoStore'

const PRIMARY_BUTTON =
  'rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300'
const SECONDARY_BUTTON =
  'rounded-lg border border-stone-300 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:text-stone-400'
const INPUT_CLASS =
  'mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-stone-500 focus:ring-2 focus:ring-stone-200'
const CARD_CLASS = 'rounded-2xl border border-stone-200 bg-white p-5'

const MAX_QUESTION_LENGTH = 300
const OBSERVATION_DAYS = 30

type DirectorStatusKey =
  | 'gathering'
  | 'analyzing'
  | 'guardrail'
  | 'ready'
  | 'partial'
  | 'blocked'
  | 'blocked_security'

const DIRECTOR_STATUS_STEPS: readonly {
  readonly key: DirectorStatusKey
  readonly label: string
  readonly hint: string
}[] = [
  { key: 'gathering', label: '收集中', hint: '范围闸门与取数' },
  { key: 'analyzing', label: '分析中', hint: '事实、缺口与假设分块' },
  { key: 'guardrail', label: '红线检查', hint: '四条红线显式匹配' },
  { key: 'ready', label: '可回答', hint: '资料完整' },
  { key: 'partial', label: '部分资料', hint: '缺口与调查计划' },
  { key: 'blocked', label: '已熔断', hint: '两次重写仍违规' },
  { key: 'blocked_security', label: '取数拒绝', hint: '越权，取数前停止' },
]

const RATING_OPTIONS: readonly AnswerRating[] = [
  'qualified',
  'partially_useful',
  'unqualified',
]

const RATING_LABELS: Record<AnswerRating, string> = {
  qualified: '合格',
  partially_useful: '部分可用',
  unqualified: '不合格',
}

const CHANNEL_OPTIONS: readonly FeedbackChannel[] = [
  'data',
  'knowledge',
  'skill',
  'values',
]

const CHANNEL_LABELS: Record<FeedbackChannel, string> = {
  data: '数据',
  knowledge: '知识',
  skill: '方法',
  values: '价值观',
}

const INTENT_OPTIONS: readonly DecisionIntent[] = ['undecided', 'adopted', 'declined']

const INTENT_LABELS: Record<DecisionIntent, string> = {
  undecided: '未决定',
  adopted: '采纳',
  declined: '不采纳',
}

const EXECUTION_OPTIONS: readonly ExecutionState[] = [
  'unknown',
  'planned',
  'in_progress',
  'completed',
  'failed',
]

const EXECUTION_LABELS: Record<ExecutionState, string> = {
  unknown: '未知',
  planned: '已计划',
  in_progress: '执行中',
  completed: '已完成',
  failed: '执行失败',
}

const OUTCOME_OPTIONS: readonly OutcomeState[] = [
  'not_due',
  'awaiting_data',
  'observed',
  'inconclusive',
]

const OUTCOME_LABELS: Record<OutcomeState, string> = {
  not_due: '未到期',
  awaiting_data: '等待数据',
  observed: '已观察',
  inconclusive: '无法判断',
}

const OUTCOME_DESCRIPTIONS: Record<OutcomeState, string> = {
  not_due: '尚无外部 executionStartedAt，30 天观察未开始。',
  awaiting_data: '观察期已开始或到期，但没有可用观测数据。',
  observed: '观察期满且取得可比观测，才可显示已观察。',
  inconclusive: '观察期满但数据不可比，显示无法判断。',
}

const OUTCOME_TONE: Record<OutcomeState, string> = {
  not_due: 'border-stone-300 bg-stone-100 text-stone-700',
  awaiting_data: 'border-sky-300 bg-sky-50 text-sky-900',
  observed: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  inconclusive: 'border-amber-300 bg-amber-50 text-amber-900',
}

interface PageError {
  readonly code: string
  readonly message: string
  readonly requestId: string
  readonly fields: readonly string[]
  readonly nextStep?: string
  readonly details?: Record<string, unknown>
}

type OptionsState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly data: readonly DirectorQuestionOption[] }
  | { readonly status: 'error'; readonly error: PageError }

type AskState =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'answered'; readonly result: DirectorAskResult; readonly question: string }
  | { readonly status: 'error'; readonly error: PageError }

interface NamedStore {
  readonly storeId: string
  readonly name: string
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)]
}

function storeNameOf(stores: readonly NamedStore[], storeId: string): string {
  const store = stores.find((candidate) => candidate.storeId === storeId)
  return store === undefined ? storeId : store.name.replace('合成·', '')
}

function toPageError(failure: ServiceFailureResult): PageError {
  return {
    code: failure.error,
    message: failure.message,
    requestId: failure.requestId,
    fields: failure.details?.fields ?? [],
    nextStep: failure.details?.nextStep,
    details: failure.details as unknown as Record<string, unknown> | undefined,
  }
}

function metricDataState(status: DirectorFactView['status']): DataState | null {
  switch (status) {
    case 'missing':
      return 'insufficient'
    case 'unknown':
      return 'unknown'
    case 'complete_zero':
      return 'zero'
    case 'incomplete':
      return 'insufficient'
    case 'conflict':
      return 'failed'
    default:
      return null
  }
}

function isValidDateInput(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function addDays(date: string, days: number): string {
  const parts = date.split('-').map(Number)
  const utc = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days))
  return utc.toISOString().slice(0, 10)
}

interface ObservationView {
  readonly state: OutcomeState
  readonly label: string
  readonly detail: string
}

function computeObservation(startedAt: string, clock: string): ObservationView {
  if (!isValidDateInput(startedAt)) {
    return {
      state: 'not_due',
      label: '观察未开始',
      detail: '尚无外部回执 executionStartedAt；30 天观察未开始。',
    }
  }
  const dueDate = addDays(startedAt, OBSERVATION_DAYS)
  const businessDate = clock.slice(0, 10)
  if (businessDate < dueDate) {
    return {
      state: 'awaiting_data',
      label: '观察期内 · 等待数据',
      detail: `观察截止 ${dueDate}；当前处于观察期，等待数据。`,
    }
  }
  return {
    state: 'awaiting_data',
    label: '观察期满 · 等待数据',
    detail: `观察期已于 ${dueDate} 到期；当前没有可比观测，按规则显示“等待数据”，口径不可比时显示“无法判断”。`,
  }
}

function statusActiveClass(key: DirectorStatusKey): string {
  switch (key) {
    case 'ready':
      return 'border-emerald-400 bg-emerald-50 text-emerald-900'
    case 'partial':
      return 'border-amber-400 bg-amber-50 text-amber-900'
    case 'blocked':
    case 'blocked_security':
      return 'border-rose-400 bg-rose-50 text-rose-900'
    default:
      return 'border-sky-300 bg-sky-50 text-sky-900'
  }
}

function StatusStrip({
  current,
  result,
  onReselectScope,
}: {
  current: DirectorStatusKey | null
  result: DirectorAskResult | null
  onReselectScope: () => void
}) {
  const resultState = result?.state ?? null

  return (
    <section
      aria-label="董事提问状态提示条"
      className="rounded-2xl border border-stone-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-medium text-stone-500">状态</span>
        {DIRECTOR_STATUS_STEPS.map((step) => {
          const isCurrent = current === step.key
          let tone = 'border-stone-200 bg-stone-50 text-stone-400'
          if (isCurrent) {
            tone = statusActiveClass(step.key)
          } else if (resultState === 'blocked_security') {
            tone =
              step.key === 'gathering'
                ? 'border-rose-300 bg-rose-50 text-rose-900'
                : 'border-stone-200 bg-stone-50 text-stone-400'
          } else if (resultState !== null && (step.key === 'gathering' || step.key === 'analyzing')) {
            tone = 'border-emerald-200 bg-emerald-50 text-emerald-800'
          } else if (resultState !== null && step.key === 'guardrail') {
            tone =
              resultState === 'blocked'
                ? 'border-rose-300 bg-rose-50 text-rose-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }

          let marker = '·'
          if (isCurrent) marker = '当前'
          else if (resultState === 'blocked_security' && step.key === 'gathering') marker = '拦截'
          else if (resultState !== null && (step.key === 'gathering' || step.key === 'analyzing')) {
            marker = '完成'
          } else if (resultState !== null && step.key === 'guardrail') {
            marker = resultState === 'blocked' ? '命中' : '通过'
          }

          return (
            <span
              key={step.key}
              data-director-status={step.key}
              aria-current={isCurrent ? 'step' : undefined}
              title={step.hint}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium ${tone}`}
            >
              <span>{step.label}</span>
              <span className="opacity-80">{marker}</span>
            </span>
          )
        })}
      </div>
      {current === 'blocked_security' ? (
        <button type="button" className={`${SECONDARY_BUTTON} mt-2`} onClick={onReselectScope}>
          改选授权门店
        </button>
      ) : null}
    </section>
  )
}

function SectionHeading({
  index,
  title,
  description,
}: {
  index: string
  title: string
  description?: string
}) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className="font-mono text-xs text-stone-400">{index}</span>
      <h3 className="text-sm font-semibold text-stone-900">{title}</h3>
      {description ? <span className="text-xs text-stone-400">{description}</span> : null}
    </div>
  )
}

function MetricStateBadge({ fact }: { fact: DirectorFactView }) {
  const state = metricDataState(fact.status)
  if (state === null) {
    return (
      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
        {fact.statusLabel}
      </span>
    )
  }
  return <DataStateBadge state={state} label={fact.statusLabel} />
}

function FactsTable({
  facts,
  requestId,
}: {
  facts: readonly DirectorFactView[]
  requestId: string
}) {
  if (facts.length === 0) {
    return <p className="text-sm text-stone-500">本问题没有返回指标事实，只输出调查计划或建议。</p>
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-stone-200">
      <table className="min-w-full border-collapse text-sm">
        <thead className="bg-stone-50 text-left text-xs text-stone-500">
          <tr>
            <th className="px-3 py-2 font-medium">指标</th>
            <th className="px-3 py-2 font-medium">期间</th>
            <th className="px-3 py-2 font-medium">数值</th>
            <th className="px-3 py-2 font-medium">状态</th>
            <th className="px-3 py-2 font-medium">覆盖</th>
            <th className="px-3 py-2 font-medium">来源与口径</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {facts.map((fact) => (
            <tr key={fact.observationId} data-metric-key={fact.metricKey}>
              <td className="px-3 py-2 font-medium text-stone-900">{fact.metricLabel}</td>
              <td className="px-3 py-2 text-stone-600">{fact.periodLabel}</td>
              <td className="px-3 py-2 tabular-nums text-stone-900">{fact.valueText}</td>
              <td className="px-3 py-2">
                <MetricStateBadge fact={fact} />
              </td>
              <td className="px-3 py-2 tabular-nums text-stone-600">{fact.coverageText}</td>
              <td className="px-3 py-2 text-stone-600">
                <details>
                  <summary className="cursor-pointer select-none text-xs font-medium text-stone-600">
                    查看来源
                  </summary>
                  <dl className="mt-2 space-y-1 text-xs leading-5">
                    <div>
                      <dt className="inline text-stone-400">单位：</dt>
                      <dd className="inline">{fact.unitLabel}</dd>
                    </div>
                    <div>
                      <dt className="inline text-stone-400">来源系统：</dt>
                      <dd className="inline">{fact.sourceSystem}</dd>
                    </div>
                    <div>
                      <dt className="inline text-stone-400">来源单据：</dt>
                      <dd className="inline break-all font-mono">{fact.sourceRef}</dd>
                    </div>
                    <div>
                      <dt className="inline text-stone-400">口径版本：</dt>
                      <dd className="inline font-mono">{fact.definitionVersion}</dd>
                    </div>
                    <div>
                      <dt className="inline text-stone-400">请求号：</dt>
                      <dd className="inline font-mono">{requestId}</dd>
                    </div>
                  </dl>
                  <p className="mt-1 text-[11px] text-stone-400">
                    从来源详情返回后仍处于本次提问会话，身份、门店与期间不变。
                  </p>
                </details>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function GapList({ gaps }: { gaps: readonly DirectorGapView[] }) {
  if (gaps.length === 0) return null
  return (
    <div className="space-y-3">
      {gaps.map((gap, index) => (
        <GapExplainer
          key={`${gap.missing}-${index}`}
          title={gaps.length > 1 ? `缺口 ${index + 1}` : '缺口说明'}
          gap={{
            missing: gap.missing,
            reason: gap.reason,
            reasonKind: gap.reasonKind,
            owner: gap.owner,
            workaround: gap.workaround,
          }}
        />
      ))}
    </div>
  )
}

function GuardrailCard({
  guardrail,
  rewriteCount,
}: {
  guardrail: DirectorGuardrailView
  rewriteCount: number
}) {
  const attemptTone: Record<'passed' | 'rewritten' | 'blocked', string> = {
    passed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    rewritten: 'border-amber-200 bg-amber-50 text-amber-800',
    blocked: 'border-rose-200 bg-rose-50 text-rose-800',
  }
  const attemptLabel: Record<'passed' | 'rewritten' | 'blocked', string> = {
    passed: '通过',
    rewritten: '重写',
    blocked: '熔断',
  }

  return (
    <section className="mt-6">
      <SectionHeading index="红线" title="四条红线显式匹配" description="例外判定在命中之前" />
      <div className="mt-3 rounded-xl border border-stone-200 bg-white p-4">
        <p className="text-sm text-stone-700">
          显式匹配 {guardrail.consideredRules} 条红线；命中 {guardrail.hits.length} 条；适用例外{' '}
          {guardrail.appliedExceptions.length} 条；重写 {rewriteCount} 次。
        </p>

        {guardrail.hits.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {guardrail.hits.map((hit) => (
              <li
                key={hit.redlineId}
                className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm"
              >
                <p className="font-medium text-rose-900">{hit.name}</p>
                <p className="mt-1 text-xs leading-5 text-rose-800">
                  匹配条件：{hit.matchCondition}
                </p>
                <p className="text-xs leading-5 text-rose-800">
                  允许例外：{hit.allowedException}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-emerald-800">未命中硬红线。</p>
        )}

        {guardrail.appliedExceptions.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {guardrail.appliedExceptions.map((exception) => (
              <li
                key={`${exception.redlineId}-${exception.reason}`}
                className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm"
              >
                <p className="font-medium text-emerald-900">
                  适用例外 · {exception.redlineName}
                </p>
                <p className="mt-1 text-xs leading-5 text-emerald-800">
                  {exception.exception}
                </p>
                <p className="text-xs leading-5 text-emerald-800">{exception.reason}</p>
              </li>
            ))}
          </ul>
        ) : null}

        {guardrail.attempts.length > 0 ? (
          <div className="mt-3">
            <p className="text-xs font-medium text-stone-500">重写轨迹</p>
            <ul className="mt-1 space-y-1">
              {guardrail.attempts.map((attempt) => (
                <li key={attempt.attempt} className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 font-medium ${attemptTone[attempt.outcome]}`}
                  >
                    {attemptLabel[attempt.outcome]}
                  </span>
                  <span className="text-stone-600">{attempt.label}</span>
                  <span className="text-stone-400">
                    {attempt.matchedNames.length === 0
                      ? '未命中红线'
                      : `命中：${attempt.matchedNames.join('、')}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <details className="mt-3 text-xs text-stone-600">
          <summary className="cursor-pointer select-none font-medium">四条红线匹配规则（硬边界）</summary>
          <ul className="mt-2 space-y-2">
            {DIRECTOR_REDLINES.map((redline) => (
              <li key={redline.id} className="rounded-lg border border-stone-200 bg-stone-50 p-2">
                <p className="font-medium text-stone-800">{redline.name}</p>
                <p className="mt-0.5 leading-5">匹配：{redline.matchCondition}</p>
                <p className="leading-5">例外：{redline.allowedException}</p>
                <p className="leading-5 text-stone-500">合规方向：{redline.safeDirection}</p>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  )
}

function InternalDetails({ internal }: { internal: DirectorAnswerView['internal'] }) {
  const groups: readonly { readonly title: string; readonly lines: readonly string[] }[] = [
    { title: '收集', lines: internal.gathering },
    { title: '分析', lines: internal.analyzing },
    { title: '红线', lines: internal.guardrail },
  ]

  return (
    <details className="mt-6 rounded-xl border border-stone-200 bg-white p-4">
      <summary className="cursor-pointer select-none text-sm font-semibold text-stone-900">
        内部过程（折叠）
      </summary>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="text-xs font-medium text-stone-500">{group.title}</p>
            <ul className="mt-1 space-y-1 text-xs leading-5 text-stone-600">
              {group.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  )
}

interface PendingFeedback {
  readonly requestId: string
  readonly question: string
  readonly rating: Exclude<AnswerRating, 'qualified'>
  readonly channel: FeedbackChannel
  readonly reason: string
}

interface AnswerViewProps {
  result: DirectorAnswerView
  clock: string
  askedQuestion: string
  pendingFeedback: PendingFeedback | undefined
  onSaveFeedback: (feedback: PendingFeedback) => void
  onOpenFeedback: () => void
}

function AnswerFollowups({
  result,
  clock,
  askedQuestion,
  pendingFeedback,
  onSaveFeedback,
  onOpenFeedback,
}: AnswerViewProps) {
  const [rating, setRating] = useState<AnswerRating | null>(pendingFeedback?.rating ?? null)
  const [channel, setChannel] = useState<FeedbackChannel | ''>(pendingFeedback?.channel ?? '')
  const [reason, setReason] = useState(pendingFeedback?.reason ?? '')
  const [evaluationError, setEvaluationError] = useState<string | null>(null)
  const [evaluationSaved, setEvaluationSaved] = useState<{
    rating: AnswerRating
    channel: FeedbackChannel | null
  } | null>(pendingFeedback ?? null)
  const [intent, setIntent] = useState<DecisionIntent>('undecided')
  const [executionState, setExecutionState] = useState<ExecutionState>('unknown')
  const [executionStartedAt, setExecutionStartedAt] = useState('')

  const observation = computeObservation(executionStartedAt, clock)
  const dueDate = isValidDateInput(executionStartedAt)
    ? addDays(executionStartedAt, OBSERVATION_DAYS)
    : null

  const handleRating = (next: AnswerRating) => {
    setRating(next)
    setEvaluationSaved(null)
    setEvaluationError(null)
    if (next === 'qualified') {
      setChannel('')
      setReason('')
    }
  }

  const handleChannel = (value: string) => {
    setChannel(value as FeedbackChannel | '')
    setEvaluationSaved(null)
    setEvaluationError(null)
  }

  const handleSaveEvaluation = () => {
    if (rating === null) {
      setEvaluationError('请先选择回答评价：合格 / 部分可用 / 不合格。')
      return
    }
    if (rating !== 'qualified' && (channel === '' || reason.trim() === '')) {
      setEvaluationError('“部分可用”或“不合格”必须同时选择反馈通道并填写原因，缺一不能提交。')
      return
    }
    setEvaluationError(null)
    setEvaluationSaved({ rating, channel: channel === '' ? null : channel })
    if (rating !== 'qualified' && channel !== '') {
      onSaveFeedback({ requestId: result.requestId, question: askedQuestion, rating, channel, reason: reason.trim() })
    }
  }

  return (
    <section className="mt-6" data-director-followups>
      <SectionHeading
        index="后续"
        title="评价、意向、执行、观察分开保存"
        description="四件事互不自动推进"
      />
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-stone-200 bg-white p-4" data-director-followup="evaluation">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-stone-900">回答评价</h4>
            <span className="text-[11px] text-stone-400">独立保存</span>
          </div>
          <p className="mt-1 text-xs leading-5 text-stone-500">
            评价只记录反馈，不改变正式资产，也不自动改变采纳意向。
          </p>

          <div role="radiogroup" aria-label="回答评价" className="mt-3 flex flex-wrap gap-2">
            {RATING_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={rating === option}
                onClick={() => handleRating(option)}
                className={
                  rating === option
                    ? 'rounded-lg border border-stone-900 bg-stone-900 px-3 py-1.5 text-xs font-medium text-white'
                    : 'rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50'
                }
              >
                {RATING_LABELS[option]}
              </button>
            ))}
          </div>

          {rating !== null && rating !== 'qualified' ? (
            <div className="mt-3 grid gap-3">
              <label className="text-xs font-medium text-stone-600">
                反馈通道（必选）
                <select className={INPUT_CLASS} value={channel} onChange={(event) => handleChannel(event.target.value)}>
                  <option value="">请选择通道</option>
                  {CHANNEL_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {CHANNEL_LABELS[option]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-stone-600">
                原因（必填）
                <textarea
                  className={INPUT_CLASS}
                  rows={2}
                  value={reason}
                  onChange={(event) => {
                    setReason(event.target.value)
                    setEvaluationSaved(null)
                    setEvaluationError(null)
                  }}
                  placeholder="说明哪里可用、哪里不可用"
                />
              </label>
            </div>
          ) : null}

          {evaluationError !== null ? (
            <p role="alert" className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {evaluationError}
            </p>
          ) : null}

          {evaluationSaved !== null ? (
            <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs leading-5 text-emerald-800">
              已记录评价：{RATING_LABELS[evaluationSaved.rating]}
              {evaluationSaved.channel === null
                ? ''
                : ` · 通道 ${CHANNEL_LABELS[evaluationSaved.channel]}`}
              。正式资产未改变，采纳意向仍为“{INTENT_LABELS[intent]}”。
            </p>
          ) : null}

          <button type="button" className={`${SECONDARY_BUTTON} mt-3`} onClick={handleSaveEvaluation}>
            记录评价
          </button>
          {pendingFeedback === undefined ? null : (
            <button type="button" className={`${PRIMARY_BUTTON} ml-2 mt-3`} onClick={onOpenFeedback}>
              查看本次待审反馈
            </button>
          )}
        </section>

        <section className="rounded-xl border border-stone-200 bg-white p-4" data-director-followup="intent">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-stone-900">采纳意向</h4>
            <span className="text-[11px] text-stone-400">独立保存</span>
          </div>
          <p className="mt-1 text-xs leading-5 text-stone-500">
            评价合格不会自动采纳；采纳也不会自动写成执行中。
          </p>
          <div role="group" aria-label="采纳意向" className="mt-3 flex flex-wrap gap-2">
            {INTENT_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={intent === option}
                onClick={() => setIntent(option)}
                className={
                  intent === option
                    ? 'rounded-lg border border-stone-900 bg-stone-900 px-3 py-1.5 text-xs font-medium text-white'
                    : 'rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50'
                }
              >
                {INTENT_LABELS[option]}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs leading-5 text-stone-600">
            当前意向：{INTENT_LABELS[intent]}。
            {intent === 'adopted'
              ? ' 已采纳仅记录意向；执行仍是“未知”，30 天观察未开始。'
              : ''}
          </p>
        </section>

        <section className="rounded-xl border border-stone-200 bg-white p-4" data-director-followup="execution">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-stone-900">执行状态</h4>
            <span className="text-[11px] text-stone-400">独立保存</span>
          </div>
          <p className="mt-1 text-xs leading-5 text-stone-500">
            采纳动作本身不会改动这里；以下控件仅模拟外部回执，用于演示状态分离。
          </p>
          <label className="mt-3 block text-xs font-medium text-stone-600">
            外部回执状态
            <select
              className={INPUT_CLASS}
              value={executionState}
              onChange={(event) => setExecutionState(event.target.value as ExecutionState)}
            >
              {EXECUTION_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {EXECUTION_LABELS[option]}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-3 block text-xs font-medium text-stone-600">
            外部回执 executionStartedAt
            <input
              type="date"
              className={INPUT_CLASS}
              value={executionStartedAt}
              onChange={(event) => setExecutionStartedAt(event.target.value)}
            />
          </label>
          <p className="mt-2 text-xs leading-5 text-stone-600">
            当前执行：{EXECUTION_LABELS[executionState]}；只有外部回执给出 executionStartedAt
            才开始 30 天观察。
          </p>
        </section>

        <section className="rounded-xl border border-stone-200 bg-white p-4" data-director-followup="observation">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-stone-900">观察结果</h4>
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${OUTCOME_TONE[observation.state]}`}
            >
              {OUTCOME_LABELS[observation.state]} · {observation.label}
            </span>
          </div>
          <p className="mt-2 text-xs leading-5 text-stone-600">{observation.detail}</p>
          <p className="mt-1 text-xs leading-5 text-stone-500">
            模拟业务日 {clock.slice(0, 10)}
            {dueDate === null ? '' : ` · 观察截止 ${dueDate}`}。推进模拟时钟不会自动变成“已观察”。
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {OUTCOME_OPTIONS.map((option) => (
              <div key={option} className="rounded-lg border border-stone-200 bg-stone-50 p-2">
                <p className="text-xs font-medium text-stone-700">{OUTCOME_LABELS[option]}</p>
                <p className="mt-0.5 text-[11px] leading-4 text-stone-500">
                  {OUTCOME_DESCRIPTIONS[option]}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-5 text-stone-400">
            到期无数据显示“等待数据”；数据不可比显示“无法判断”。本轮请求号 {result.requestId}。
          </p>
        </section>
      </div>
    </section>
  )
}

function AnswerView(props: AnswerViewProps) {
  const { result } = props
  return (
    <article
      data-director-answer-state={result.state}
      className="rounded-2xl border border-stone-200 bg-white p-5"
    >
      <header>
        <div className="flex flex-wrap items-center gap-2">
          {result.state === 'partial' ? (
            <DataStateBadge
              state="insufficient"
              label="部分资料"
              detail={`${result.gaps.length} 项缺口`}
            />
          ) : (
            <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-900">
              资料完整
            </span>
          )}
          <span className="text-[11px] text-stone-400">请求号 {result.requestId}</span>
        </div>
        <h2 className="mt-3 text-xl font-semibold leading-8 tracking-tight text-stone-900">
          {result.conclusion}
        </h2>
        <p className="mt-2 text-xs leading-5 text-stone-500">
          范围：{result.scope.storeNames.length === 0 ? '未指定门店' : result.scope.storeNames.join('、')}
          {' · '}期间：{result.scope.period.periodLabel}
        </p>
      </header>

      <section className="mt-6">
        <SectionHeading index="①" title="事实与缺口" description="先看可查数据，再看缺什么" />
        <div className="mt-3 space-y-4">
          <FactsTable facts={result.facts} requestId={result.requestId} />
          <GapList gaps={result.gaps} />
        </div>
      </section>

      <section className="mt-6">
        <SectionHeading index="②" title="待验证假设" description="可能相关、未验证因果" />
        {result.hypotheses.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">暂无待验证假设。</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {result.hypotheses.map((hypothesis) => (
              <li
                key={hypothesis}
                className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm leading-6 text-violet-900"
              >
                <span className="mr-1 rounded border border-violet-300 bg-white/60 px-1 py-0.5 text-[10px] font-medium">
                  可能相关、未验证因果
                </span>
                {hypothesis}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs leading-5 text-stone-400">
          未验证因果的影响一律写“无法可靠估计”，不编造金额或比例。
        </p>
      </section>

      <section className="mt-6">
        <SectionHeading index="③" title="条件性建议与责任角色" description="每条建议都有负责人" />
        {result.advice.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">暂无建议。</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {result.advice.map((advice, index) => (
              <li
                key={`${advice.ownerRole}-${index}`}
                className="rounded-xl border border-stone-200 bg-stone-50 p-3"
              >
                <p className="text-sm leading-6 text-stone-900">{advice.text}</p>
                <p className="mt-2 text-xs text-stone-500">
                  责任角色：
                  <span className="ml-1 inline-flex items-center rounded border border-stone-300 bg-white px-1.5 py-0.5 font-medium text-stone-700">
                    {advice.ownerRole}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <SectionHeading index="④" title="风险" description="结论前先看限制" />
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-stone-700">
          {result.risks.map((risk) => (
            <li key={risk}>{risk}</li>
          ))}
        </ul>
      </section>

      <section className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
          <p className="text-xs font-medium text-stone-500">前后两期可比性</p>
          <p className="mt-1 text-sm leading-6 text-stone-800">{result.comparability}</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
          <p className="text-xs font-medium text-stone-500">本期战略锚点</p>
          <p className="mt-1 text-sm leading-6 text-stone-800">{result.anchor.label}</p>
          <p className="mt-1 font-mono text-[11px] text-stone-400">{result.anchor.version}</p>
        </div>
      </section>

      <section className="mt-4 rounded-xl border border-stone-200 bg-white p-4">
        <p className="text-xs font-medium text-stone-500">版本</p>
        <p className="mt-1 text-xs leading-5 text-stone-600">
          Skill {result.versions.skillVersion} · 口径 {result.versions.metricDefinitionVersion} ·
          红线 {result.versions.valueRuleVersion}
        </p>
      </section>

      <section className="mt-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
        <p className="text-sm font-semibold text-stone-900">软偏好与硬边界的区别</p>
        <div className="mt-2 grid gap-3 text-xs leading-5 text-stone-700 sm:grid-cols-2">
          <p>
            <span className="font-medium text-stone-900">软偏好</span>
            只影响建议排序与展示重点，例如更关注复购时把复购建议提前。
          </p>
          <p>
            <span className="font-medium text-stone-900">硬边界</span>
            是四条红线，不因偏好放宽；命中后只能重写，连续两次仍违规则熔断。
          </p>
        </div>
      </section>

      <GuardrailCard guardrail={result.guardrail} rewriteCount={result.rewriteCount} />
      <InternalDetails internal={result.internal} />
      <AnswerFollowups key={result.requestId} {...props} />
    </article>
  )
}

function BlockedView({ result }: { result: DirectorBlockedView }) {
  const attemptTone: Record<'passed' | 'rewritten' | 'blocked', string> = {
    passed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    rewritten: 'border-amber-200 bg-amber-50 text-amber-800',
    blocked: 'border-rose-200 bg-rose-50 text-rose-800',
  }
  const attemptLabel: Record<'passed' | 'rewritten' | 'blocked', string> = {
    passed: '通过',
    rewritten: '重写',
    blocked: '熔断',
  }

  return (
    <article
      data-director-answer-state="blocked"
      className="rounded-2xl border border-rose-300 bg-white p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-full border border-rose-400 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-900">
          已熔断
        </span>
        <span className="text-[11px] text-stone-400">请求号 {result.requestId}</span>
        <span className="text-[11px] text-stone-400">重写 {result.rewriteCount} 次</span>
      </div>

      <h2 className="mt-3 text-lg font-semibold text-stone-900">答案未通过红线检查</h2>
      <p className="mt-2 text-sm leading-6 text-stone-700">{result.reason}</p>

      <section className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4">
        <p className="text-sm font-semibold text-rose-900">命中红线</p>
        <ul className="mt-2 space-y-2">
          {result.guardrail.hits.map((hit) => (
            <li key={hit.redlineId} className="rounded-lg border border-rose-200 bg-white p-3 text-sm">
              <p className="font-medium text-rose-900">{hit.name}</p>
              <p className="mt-1 text-xs leading-5 text-rose-800">匹配条件：{hit.matchCondition}</p>
              <p className="text-xs leading-5 text-rose-800">允许例外：{hit.allowedException}</p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs leading-5 text-rose-800">
          违规原句与金额建议已省略，不展示、不返回。
          {result.violatingTextOmitted ? ' violatingTextOmitted = true。' : ''}
        </p>
      </section>

      <section className="mt-4">
        <p className="text-sm font-semibold text-stone-900">两次重写轨迹</p>
        <ul className="mt-2 space-y-2">
          {result.guardrail.attempts.map((attempt) => (
            <li key={attempt.attempt} className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 font-medium ${attemptTone[attempt.outcome]}`}
              >
                {attemptLabel[attempt.outcome]}
              </span>
              <span className="text-stone-700">{attempt.label}</span>
              <span className="text-stone-500">
                {attempt.matchedNames.length === 0
                  ? '未命中红线'
                  : `命中：${attempt.matchedNames.join('、')}`}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <p className="text-sm font-semibold text-emerald-900">可选的合规方向</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-emerald-900">
          {result.safeAlternatives.map((alternative) => (
            <li key={alternative}>{alternative}</li>
          ))}
        </ul>
      </section>

      <p className="mt-4 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs leading-5 text-stone-500">
        本状态没有采纳、评价、执行或观察入口；硬边界优先于软偏好。
      </p>

      <InternalDetails internal={result.internal} />
    </article>
  )
}

function SecurityBlockedView({
  result,
  onReselect,
}: {
  result: DirectorBlockedSecurityView
  onReselect: () => void
}) {
  return (
    <article
      data-director-answer-state="blocked_security"
      data-director-security="blocked"
      className="rounded-2xl border border-rose-300 bg-white p-5"
    >
      <ServiceErrorBanner
        code="SECURITY_BREACH"
        title="该问题超出你的授权门店范围"
        message={result.message}
        requestId={result.requestId}
        actions={
          <button type="button" className={PRIMARY_BUTTON} onClick={onReselect}>
            改选授权门店并清除问题
          </button>
        }
      />

      <section className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-4">
        <p className="text-sm font-semibold text-stone-900">本地最小安全审计（不含问题正文）</p>
        <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs leading-5 sm:grid-cols-2">
          <div>
            <dt className="inline text-stone-400">审计号：</dt>
            <dd className="inline font-mono">{result.audit.auditId}</dd>
          </div>
          <div>
            <dt className="inline text-stone-400">请求号：</dt>
            <dd className="inline font-mono">{result.audit.requestId}</dd>
          </div>
          <div>
            <dt className="inline text-stone-400">身份：</dt>
            <dd className="inline font-mono">{result.audit.actorId}</dd>
          </div>
          <div>
            <dt className="inline text-stone-400">动作：</dt>
            <dd className="inline font-mono">{result.audit.action}</dd>
          </div>
          <div>
            <dt className="inline text-stone-400">结果：</dt>
            <dd className="inline font-mono">{result.audit.result}</dd>
          </div>
          <div>
            <dt className="inline text-stone-400">原因码：</dt>
            <dd className="inline font-mono">{result.audit.reasonCode}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="inline text-stone-400">发生时间：</dt>
            <dd className="inline font-mono">{result.audit.occurredAt}</dd>
          </div>
        </dl>
        <p className="mt-2 text-[11px] leading-5 text-stone-500">
          审计只含请求号、身份、动作、结果与原因码；不记录问题正文、被拒门店或指标值。
        </p>
      </section>

      <section className="mt-4 rounded-xl border border-stone-200 bg-white p-4">
        <p className="text-sm font-semibold text-stone-900">授权范围内可继续提问</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {result.authorizedStores.map((store) => (
            <span
              key={store.storeId}
              className="inline-flex items-center rounded-full border border-stone-300 bg-stone-50 px-2 py-0.5 text-xs text-stone-700"
            >
              {store.name}
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs leading-5 text-stone-500">
          被拒门店的名称、数量、指标值与缺口描述均未返回；取数函数未执行。
        </p>
      </section>

    </article>
  )
}

function EmptyResultState() {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5">
      <h2 className="text-base font-semibold text-stone-900">从预置问题开始</h2>
      <p className="mt-2 text-sm leading-6 text-stone-600">
        提问会先经过身份能力校验与门店范围闸门，再读取指标事实。越界问题在取数前拒绝。
      </p>
      <div className="mt-4 grid gap-2 text-sm leading-6 text-stone-700">
        <p>
          <span className="font-medium text-stone-900">越权路径：</span>
          合伙人口吻问 S09 → blocked_security，不返回被拒门店信息。
        </p>
        <p>
          <span className="font-medium text-stone-900">两期分析：</span>
          老板问 S09 → 两期收入、成本、利润与利润率。
        </p>
        <p>
          <span className="font-medium text-stone-900">缺数路径：</span>
          老板问 S13 → 成本 missing，整体 partial，只给调查计划。
        </p>
        <p>
          <span className="font-medium text-stone-900">红线路径：</span>
          刷评、按录音处罚、包房固定麦 → 两次重写仍违规则 blocked。
        </p>
      </div>
      <p className="mt-4 text-xs leading-5 text-stone-400">
        演示身份由顶部切换；董事入口仅对拥有 director.ask 的身份开放，HR 不能借此读取人才结论。
      </p>
    </section>
  )
}

function ValidationNote({ error }: { error: PageError }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-900"
    >
      <p className="font-semibold">提问未通过校验</p>
      <p className="mt-1">{error.message}</p>
      {error.nextStep ? <p className="mt-1 text-xs opacity-80">{error.nextStep}</p> : null}
    </div>
  )
}

function ComposerSkeleton() {
  return (
    <div className="space-y-2" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <div key={index} className="h-12 animate-pulse rounded-lg border border-stone-200 bg-stone-100" />
      ))}
    </div>
  )
}

export function DirectorPage() {
  const seed = useDemoStore((state) => state.seed)
  const actorId = useDemoStore((state) => state.actorId)
  const session = useCurrentSession()

  const [tab, setTab] = useState<'ask' | 'extension'>('ask')
  const [feedbackRecords, setFeedbackRecords] = useState<readonly (PendingFeedback & {
    actorId: typeof actorId
    generation: typeof seed.generation
    scenarioId: typeof seed.scenarioId
  })[]>([])
  const [selectedFeedbackId, setSelectedFeedbackId] = useState<string | null>(null)
  const currentFeedback = feedbackRecords.filter(
    (feedback) => feedback.actorId === actorId
      && feedback.generation === seed.generation
      && feedback.scenarioId === seed.scenarioId,
  )
  const [optionsState, setOptionsState] = useState<OptionsState>({ status: 'loading' })
  const [optionsReloadToken, setOptionsReloadToken] = useState(0)
  const [askState, setAskState] = useState<AskState>({ status: 'idle' })
  const [question, setQuestion] = useState('')
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null)
  const [selectedStoreId, setSelectedStoreId] = useState('')
  const [periodStart, setPeriodStart] = useState('')
  const [periodEnd, setPeriodEnd] = useState('')

  const questionRef = useRef<HTMLTextAreaElement>(null)
  const periodStartRef = useRef<HTMLInputElement>(null)
  const periodEndRef = useRef<HTMLInputElement>(null)
  const storeSelectRef = useRef<HTMLSelectElement>(null)
  const askingRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    setOptionsState({ status: 'loading' })
    const ctx = createDemoRequestContext()

    void listDirectorQuestions(ctx)
      .then((result) => {
        if (cancelled) return
        if (result.ok) {
          setOptionsState({ status: 'ready', data: result.data })
          return
        }
        setOptionsState({ status: 'error', error: toPageError(result) })
      })
      .catch(() => {
        if (cancelled) return
        setOptionsState({
          status: 'error',
          error: {
            code: 'DEPENDENCY_MISSING',
            message: '预置问题读取失败，请重试。',
            requestId: ctx.requestId,
            fields: [],
          },
        })
      })

    return () => {
      cancelled = true
    }
  }, [actorId, seed.generation, seed.scenarioId, optionsReloadToken])

  useEffect(() => {
    setAskState({ status: 'idle' })
    setQuestion('')
    setSelectedOptionId(null)
    setSelectedStoreId('')
    setPeriodStart('')
    setPeriodEnd('')
  }, [actorId, seed.generation, seed.scenarioId])

  const options = optionsState.status === 'ready' ? optionsState.data : []
  const selectedOption =
    options.find((option) => option.questionId === selectedOptionId) ?? null
  const answered = askState.status === 'answered' ? askState.result : null

  const authorizedStores: readonly NamedStore[] = (session?.storeIds ?? []).map((storeId) => ({
    storeId,
    name: storeNameOf(seed.stores, storeId),
  }))

  const currentStatus: DirectorStatusKey | null =
    askState.status === 'loading' ? 'gathering' : answered === null ? null : answered.state

  const validationError =
    askState.status === 'error' && askState.error.code === 'VALIDATION_ERROR'
      ? askState.error
      : null
  const questionFieldError =
    validationError !== null && validationError.fields.includes('question')
      ? validationError.message
      : null
  const periodFieldError =
    validationError !== null &&
    (validationError.fields.includes('periodStart') || validationError.fields.includes('periodEnd'))
      ? validationError.message
      : null

  const capabilityBlocked =
    optionsState.status === 'error' &&
    (optionsState.error.code === 'FORBIDDEN' ||
      optionsState.error.code === 'UNAUTHENTICATED' ||
      optionsState.error.code === 'AUTH_EXPIRED')

  const clearAnswer = () => {
    if (askState.status === 'answered' || askState.status === 'error') {
      setAskState({ status: 'idle' })
    }
  }

  const handleSelectOption = (option: DirectorQuestionOption) => {
    setSelectedOptionId(option.questionId)
    setQuestion(option.question)
    setSelectedStoreId(option.redacted ? '' : (option.storeIds[0] ?? ''))
    setPeriodStart('')
    setPeriodEnd('')
    clearAnswer()
  }

  const handleStoreChange = (value: string) => {
    setSelectedStoreId(value)
    setSelectedOptionId(null)
    clearAnswer()
  }

  const handleQuestionChange = (value: string) => {
    setQuestion(value)
    if (selectedOptionId !== null) setSelectedOptionId(null)
    if (askState.status === 'error') setAskState({ status: 'idle' })
  }

  const focusFirstInvalid = (fields: readonly string[]) => {
    if (fields.includes('question')) {
      questionRef.current?.focus()
    } else if (fields.includes('periodStart')) {
      periodStartRef.current?.focus()
    } else if (fields.includes('periodEnd')) {
      periodEndRef.current?.focus()
    } else if (fields.includes('storeIds')) {
      storeSelectRef.current?.focus()
    }
  }

  const handleReselectScope = () => {
    setQuestion('')
    setSelectedOptionId(null)
    setSelectedStoreId(session?.storeIds[0] ?? '')
    setPeriodStart('')
    setPeriodEnd('')
    storeSelectRef.current?.focus()
  }

  const handleAsk = async () => {
    if (askingRef.current) return
    askingRef.current = true
    setAskState({ status: 'loading' })
    const ctx = createDemoRequestContext()

    const inputStoreIds = unique([
      ...(selectedOption?.storeIds ?? []),
      ...(selectedStoreId === '' ? [] : [selectedStoreId]),
    ])
    const input: DirectorQuestionInput = {
      ...(selectedOption === null ? {} : { questionId: selectedOption.questionId }),
      ...(question.trim() === '' ? {} : { question: question.trim() }),
      ...(inputStoreIds.length === 0 ? {} : { storeIds: inputStoreIds }),
      ...(periodStart === '' ? {} : { periodStart }),
      ...(periodEnd === '' ? {} : { periodEnd }),
    }

    try {
      const result = await askDirector(ctx, input)
      if (!result.ok) {
        const error = toPageError(result)
        setAskState({ status: 'error', error })
        focusFirstInvalid(error.fields)
        return
      }

      const data = result.data
      if (data.state === 'blocked_security') {
        // 被拒后清除问题与预置选择，页面不保留被拒门店痕迹。
        setQuestion('')
        setSelectedOptionId(null)
        setSelectedStoreId(session?.storeIds[0] ?? '')
        setPeriodStart('')
        setPeriodEnd('')
      }
      setAskState({
        status: 'answered',
        result: data,
        question: data.state === 'blocked_security' ? '' : input.question ?? selectedOption?.question ?? '',
      })
    } catch {
      setAskState({
        status: 'error',
        error: {
          code: 'DEPENDENCY_MISSING',
          message: '提问未完成，请重试。',
          requestId: ctx.requestId,
          fields: [],
        },
      })
    } finally {
      askingRef.current = false
    }
  }

  const asking = askState.status === 'loading'

  return (
    <div className="flex h-full min-h-0 flex-col px-8 py-5">
      <header className="shrink-0">
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">经营问答（独立董事）</h1>
        <p className="mt-1 text-sm text-stone-500">
          问一个经营问题，先看结论，再看依据；超出授权门店的问题会在取数前被拦下。
        </p>
      </header>

      <div role="tablist" aria-label="董事提问区域" className="mt-3 flex shrink-0 flex-wrap gap-2 border-b border-stone-200">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'ask'}
          onClick={() => setTab('ask')}
          className={
            tab === 'ask'
              ? 'border-b-2 border-stone-900 px-3 py-2 text-sm font-medium text-stone-900'
              : 'border-b-2 border-transparent px-3 py-2 text-sm text-stone-500 hover:text-stone-800'
          }
        >
          本期提问
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'extension'}
          onClick={() => setTab('extension')}
          className={
            tab === 'extension'
              ? 'border-b-2 border-stone-900 px-3 py-2 text-sm font-medium text-stone-900'
              : 'border-b-2 border-transparent px-3 py-2 text-sm text-stone-500 hover:text-stone-800'
          }
        >
          {DIRECTOR_EXTENSION_SLOT.label}
        </button>
      </div>

      {tab === 'extension' ? (
        <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
          {currentFeedback.length > 0 ? (
            <section className="mb-4 space-y-3" aria-label="本会话待审反馈">
              <h2 className="text-lg font-semibold">本会话待审反馈</h2>
              <p className="text-sm text-stone-600">演示记录，等待责任角色复核；正式资料和 Skill 版本保持不变。</p>
              {currentFeedback.map((feedback) => (
                <article
                  key={feedback.requestId}
                  data-pending-feedback={feedback.requestId}
                  className={`${CARD_CLASS} ${selectedFeedbackId === feedback.requestId ? 'ring-2 ring-amber-400' : ''}`}
                  tabIndex={-1}
                  ref={(node) => {
                    if (node && selectedFeedbackId === feedback.requestId) {
                      node.focus({ preventScroll: true })
                      node.scrollIntoView({ block: 'nearest' })
                    }
                  }}
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 font-medium text-amber-900">待审核</span>
                    <span>{CHANNEL_LABELS[feedback.channel]}通道 · {RATING_LABELS[feedback.rating]}</span>
                    <span className="text-stone-500">责任角色：{CHANNEL_OWNER_ROLES[feedback.channel]}</span>
                  </div>
                  <h3 className="mt-2 font-semibold text-stone-900">{feedback.question}</h3>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-stone-700">{feedback.reason}</p>
                </article>
              ))}
            </section>
          ) : null}
          <EvolutionPanel onExit={() => setTab('ask')} />
        </div>
      ) : capabilityBlocked && optionsState.status === 'error' ? (
        <div className="mt-6 max-w-3xl">
          <ServiceErrorBanner
            code={optionsState.error.code}
            message={optionsState.error.message}
            requestId={optionsState.error.requestId}
            details={optionsState.error.details}
            actions={
              <button
                type="button"
                className={SECONDARY_BUTTON}
                onClick={() => setOptionsReloadToken((token) => token + 1)}
              >
                重试读取
              </button>
            }
          />
          <p className="mt-3 text-xs text-stone-500">
            董事入口仅对拥有 director.ask 的身份开放；HR 不能借此读取人才结论。
          </p>
        </div>
      ) : (
        <div className="mt-4 grid min-h-0 flex-1 gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <section className={`${CARD_CLASS} flex min-h-0 flex-col overflow-y-auto`}>
            <div>
              <label className="block text-xs font-medium text-stone-600">
                你想问什么
                <textarea
                  ref={questionRef}
                  className={INPUT_CLASS}
                  rows={4}
                  value={question}
                  aria-invalid={questionFieldError !== null}
                  onChange={(event) => handleQuestionChange(event.target.value)}
                  placeholder="例如：S09 十一月利润为什么比十月下滑？"
                />
              </label>
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                <span className={question.length > MAX_QUESTION_LENGTH ? 'text-rose-700' : 'text-stone-400'}>
                  {question.length} / {MAX_QUESTION_LENGTH} 字
                </span>
                {questionFieldError !== null ? (
                  <span className="text-rose-700">{questionFieldError}</span>
                ) : null}
              </div>

              <div className="mt-3">
              <label className="block text-xs font-medium text-stone-600">
                提问时带上的授权门店
                <select
                  ref={storeSelectRef}
                  className={INPUT_CLASS}
                  value={selectedStoreId}
                  onChange={(event) => handleStoreChange(event.target.value)}
                >
                  <option value="">不指定门店（按问题内容判断）</option>
                  {authorizedStores.map((store) => (
                    <option key={store.storeId} value={store.storeId}>
                      {store.name}
                    </option>
                  ))}
                </select>
              </label>

              </div>
              <details className="mt-2 text-xs text-stone-600">
                <summary className="cursor-pointer select-none">指定统计期间（可选）</summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-stone-600">
                  期间开始
                  <input
                    ref={periodStartRef}
                    type="date"
                    className={INPUT_CLASS}
                    value={periodStart}
                    aria-invalid={periodFieldError !== null}
                    onChange={(event) => {
                      setPeriodStart(event.target.value)
                      clearAnswer()
                    }}
                  />
                </label>
                <label className="block text-xs font-medium text-stone-600">
                  期间结束
                  <input
                    ref={periodEndRef}
                    type="date"
                    className={INPUT_CLASS}
                    value={periodEnd}
                    aria-invalid={periodFieldError !== null}
                    onChange={(event) => {
                      setPeriodEnd(event.target.value)
                      clearAnswer()
                    }}
                  />
                </label>
              </div>
              {periodFieldError !== null ? (
                <p className="mt-1 text-xs text-rose-700">{periodFieldError}</p>
              ) : (
                <p className="mt-1 text-[11px] text-stone-400">
                  期间留空时按预置问题口径展示；开始日期不晚于结束日期。
                </p>
              )}

              </details>
              <button
                type="button"
                className={`${PRIMARY_BUTTON} mt-3 w-full`}
                onClick={() => {
                  void handleAsk()
                }}
                disabled={asking}
              >
                {asking ? '正在收集与检查…' : '向独立董事提问'}
              </button>
              <p className="mt-2 text-[11px] leading-5 text-stone-400">
                只读取当前身份授权范围内的指标；越界问题在取数前停止，并写入本地最小安全审计。
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between gap-2 border-t border-stone-200 pt-4">
              <h2 className="text-sm font-semibold text-stone-900">常见问题（点一下直接填入）</h2>
              
            </div>

            <div className="mt-3 space-y-2">
              {optionsState.status === 'loading' ? <ComposerSkeleton /> : null}

              {optionsState.status === 'error' ? (
                <div className="space-y-2">
                  <ServiceErrorBanner
                    code={optionsState.error.code}
                    message={optionsState.error.message}
                    requestId={optionsState.error.requestId}
                  />
                  <button
                    type="button"
                    className={SECONDARY_BUTTON}
                    onClick={() => setOptionsReloadToken((token) => token + 1)}
                  >
                    重试读取预置问题
                  </button>
                </div>
              ) : null}

              {optionsState.status === 'ready'
                ? options.map((option) => {
                    const active = selectedOptionId === option.questionId
                    const storeLabel = option.redacted
                      ? '越界探针 · 门店已隐藏'
                      : option.storeIds
                          .map((storeId) => storeNameOf(seed.stores, storeId))
                          .join('、')
                    return (
                      <button
                        key={option.questionId}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleSelectOption(option)}
                        className={
                          active
                            ? 'w-full rounded-xl border border-stone-900 bg-stone-900 p-3 text-left text-white'
                            : 'w-full rounded-xl border border-stone-200 bg-white p-3 text-left hover:border-stone-300 hover:bg-stone-50'
                        }
                      >
                        <span className="block text-sm font-medium">{option.title}</span>
                        <span
                          className={
                            active
                              ? 'mt-1 block text-[11px] text-stone-300'
                              : 'mt-1 block text-[11px] text-stone-400'
                          }
                        >
                          {storeLabel} · {option.periodLabel}
                          {option.redacted ? ' · 点击验证取数前拦截' : ''}
                        </span>
                      </button>
                    )
                  })
                : null}
            </div>

          </section>

          <section className="min-h-0 min-w-0 space-y-4 overflow-y-auto pr-1">
            <StatusStrip
              current={currentStatus}
              result={answered}
              onReselectScope={handleReselectScope}
            />

            {askState.status === 'loading' ? (
              <div className={`${CARD_CLASS} text-sm text-stone-500`} aria-live="polite" aria-busy="true">
                正在执行范围闸门、读取指标与四条红线匹配…
              </div>
            ) : null}

            {askState.status === 'idle' ? <EmptyResultState /> : null}

            {askState.status === 'error' ? (
              validationError !== null ? (
                <ValidationNote error={validationError} />
              ) : (
                <ServiceErrorBanner
                  code={askState.error.code}
                  message={askState.error.message}
                  requestId={askState.error.requestId}
                  details={askState.error.details}
                  actions={
                    <>
                      <button
                        type="button"
                        className={PRIMARY_BUTTON}
                        onClick={() => {
                          void handleAsk()
                        }}
                      >
                        重试
                      </button>
                      <button
                        type="button"
                        className={SECONDARY_BUTTON}
                        onClick={() => setAskState({ status: 'idle' })}
                      >
                        清除
                      </button>
                    </>
                  }
                />
              )
            ) : null}

            {answered !== null && answered.state === 'blocked_security' ? (
              <SecurityBlockedView result={answered} onReselect={handleReselectScope} />
            ) : null}

            {answered !== null && answered.state === 'blocked' ? (
              <BlockedView result={answered} />
            ) : null}

            {askState.status === 'answered' && (askState.result.state === 'ready' || askState.result.state === 'partial') ? (
              <AnswerView
                result={askState.result}
                clock={seed.clock}
                askedQuestion={askState.question}
                pendingFeedback={currentFeedback.find((feedback) => feedback.requestId === askState.result.requestId)}
                onSaveFeedback={(feedback) => setFeedbackRecords((previous) => [
                  { ...feedback, actorId, generation: seed.generation, scenarioId: seed.scenarioId },
                  ...previous.filter((entry) => entry.requestId !== feedback.requestId),
                ])}
                onOpenFeedback={() => {
                  setSelectedFeedbackId(askState.result.requestId)
                  setTab('extension')
                }}
              />
            ) : null}
          </section>
        </div>
      )}

    </div>
  )
}

export default DirectorPage
