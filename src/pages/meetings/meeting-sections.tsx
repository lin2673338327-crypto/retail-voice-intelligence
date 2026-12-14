import type { ReactNode } from 'react'
import { DataStateBadge, GapExplainer, PrototypeTag } from '../../components/common'
import type {
  AttentionOutcome,
  AttentionRuleEvaluation,
  MeetingCoverageProjection,
  MeetingProjection,
  MeetingSliceProjection,
} from '../../service/meetings'

const STATE_TONE: Record<MeetingProjection['state'], string> = {
  complete: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  partial: 'border-amber-300 bg-amber-50 text-amber-900',
  processing: 'border-sky-300 bg-sky-50 text-sky-900',
}

export function MeetingStateBadge({
  meeting,
}: {
  meeting: Pick<MeetingProjection, 'state' | 'stateLabel'>
}) {
  return (
    <span
      data-meeting-state={meeting.state}
      className={[
        'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',
        STATE_TONE[meeting.state],
      ].join(' ')}
    >
      {meeting.stateLabel}
    </span>
  )
}

const OUTCOME_TONE: Record<AttentionOutcome, string> = {
  hit: 'border-rose-300 bg-rose-50 text-rose-900',
  not_hit: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  not_applicable: 'border-stone-300 bg-stone-100 text-stone-700',
  insufficient_baseline: 'border-amber-300 bg-amber-50 text-amber-900',
  unknown: 'border-violet-300 bg-violet-50 text-violet-900',
}

export function OutcomeBadge({ rule }: { rule: AttentionRuleEvaluation }) {
  return (
    <span
      data-attention-outcome={rule.outcome}
      className={[
        'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',
        OUTCOME_TONE[rule.outcome],
      ].join(' ')}
    >
      {rule.outcomeLabel}
    </span>
  )
}

function MetCell({ met }: { met: boolean | null }) {
  if (met === null) {
    return <DataStateBadge state="unknown" label="未知" />
  }
  return (
    <span className={met ? 'font-medium text-rose-700' : 'font-medium text-stone-500'}>
      {met ? '是' : '否'}
    </span>
  )
}

export function ConditionTable({ rule }: { rule: AttentionRuleEvaluation }) {
  if (rule.conditions.length === 0) {
    return <p className="text-xs leading-5 text-stone-500">{rule.reason}</p>
  }
  return (
    <table className="w-full text-left text-xs">
      <thead>
        <tr className="text-[11px] text-stone-400">
          <th className="pb-1 pr-2 font-medium">条件</th>
          <th className="pb-1 pr-2 font-medium">实际</th>
          <th className="pb-1 pr-2 font-medium">阈值</th>
          <th className="pb-1 font-medium">判定</th>
        </tr>
      </thead>
      <tbody>
        {rule.conditions.map((condition) => (
          <tr key={condition.key} className="border-t border-stone-100 align-top">
            <td className="py-1.5 pr-2 font-medium text-stone-700">{condition.label}</td>
            <td className="py-1.5 pr-2 tabular-nums text-stone-900">
              {condition.actual}
              {condition.note ? (
                <span className="mt-0.5 block text-[11px] font-normal leading-4 text-stone-400">
                  {condition.note}
                </span>
              ) : null}
            </td>
            <td className="py-1.5 pr-2 text-stone-600">{condition.threshold}</td>
            <td className="py-1.5">
              <MetCell met={condition.met} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function RuleCard({ rule }: { rule: AttentionRuleEvaluation }) {
  return (
    <article
      data-rule-id={rule.ruleId}
      data-rule-outcome={rule.outcome}
      className="rounded-xl border border-stone-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-stone-900">{rule.label}</p>
          <p className="mt-0.5 text-xs text-stone-500">{rule.headline}</p>
        </div>
        <OutcomeBadge rule={rule} />
      </div>
      <p className="mt-2 text-sm leading-6 text-stone-600">{rule.reason}</p>
      <details className="mt-3">
        <summary className="cursor-pointer select-none text-xs font-medium text-stone-500">
          规则输入与判定
        </summary>
        <div className="mt-2">
          <ConditionTable rule={rule} />
        </div>
      </details>
      {rule.dataState ? (
        <div className="mt-3">
          <DataStateBadge state={rule.dataState} />
        </div>
      ) : null}
    </article>
  )
}

export function RuleSummary({ rule }: { rule: AttentionRuleEvaluation }) {
  return (
    <details
      data-rule-id={rule.ruleId}
      data-rule-outcome={rule.outcome}
      className="rounded-lg border border-stone-200 bg-stone-50/70 p-3"
    >
      <summary className="cursor-pointer list-none select-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-stone-800">{rule.label}</span>
          <span className="flex items-center gap-2">
            <span className="text-[11px] text-stone-500">{rule.headline}</span>
            <OutcomeBadge rule={rule} />
          </span>
        </div>
      </summary>
      <p className="mt-2 text-xs leading-5 text-stone-600">{rule.reason}</p>
      <div className="mt-2">
        <ConditionTable rule={rule} />
      </div>
      {rule.dataState ? (
        <div className="mt-2">
          <DataStateBadge state={rule.dataState} />
        </div>
      ) : null}
    </details>
  )
}

interface CoverageFact {
  readonly label: string
  readonly value: string
  readonly warn?: boolean
}

export function CoverageFacts({ coverage }: { coverage: MeetingCoverageProjection }) {
  const facts: readonly CoverageFact[] = [
    { label: '预期分片', value: `${coverage.expectedSliceCount} 片` },
    { label: '成功分片', value: `${coverage.succeededSliceCount} 片` },
    {
      label: '失败/阻塞',
      value: `${coverage.failedSliceCount} 片`,
      warn: coverage.failedSliceCount > 0,
    },
    {
      label: '待处理',
      value: `${coverage.pendingSliceCount} 片`,
      warn: coverage.pendingSliceCount > 0,
    },
    { label: '帧覆盖率', value: coverage.frameCoverageLabel, warn: !coverage.meetsCoverageThreshold },
    {
      label: '最长未解释缺口',
      value: coverage.largestUnexplainedGapLabel,
      warn: coverage.exceedsGapThreshold,
    },
    {
      label: '会议边界',
      value: coverage.boundaryConfirmed ? '已确认' : '未确认',
      warn: !coverage.boundaryConfirmed,
    },
    {
      label: '未知/重叠占比',
      value: coverage.overlapShareLabel,
      warn: coverage.overlapPaused,
    },
  ]

  return (
    <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {facts.map((fact) => (
        <div
          key={fact.label}
          className={[
            'rounded-lg border p-2.5',
            fact.warn
              ? 'border-amber-200 bg-amber-50/60'
              : 'border-stone-200 bg-stone-50/60',
          ].join(' ')}
        >
          <dt className="text-[11px] font-medium text-stone-500">{fact.label}</dt>
          <dd
            className={[
              'mt-0.5 text-sm font-medium tabular-nums',
              fact.warn ? 'text-amber-900' : 'text-stone-900',
            ].join(' ')}
          >
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

const SLICE_TONE: Record<MeetingSliceProjection['state'], string> = {
  succeeded: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  failed: 'border-rose-300 bg-rose-50 text-rose-900',
  blocked: 'border-rose-300 bg-rose-50 text-rose-900',
  running: 'border-sky-300 bg-sky-50 text-sky-900',
  queued: 'border-stone-300 bg-stone-100 text-stone-700',
}

export function SliceTable({ slices }: { slices: readonly MeetingSliceProjection[] }) {
  if (slices.length === 0) {
    return <p className="text-xs text-stone-500">没有分片记录。</p>
  }
  return (
    <div className="overflow-hidden rounded-xl border border-stone-200">
      <table className="w-full text-left text-xs">
        <thead className="bg-stone-50 text-[11px] text-stone-500">
          <tr>
            <th className="px-3 py-2 font-medium">分片</th>
            <th className="px-3 py-2 font-medium">时间范围</th>
            <th className="px-3 py-2 font-medium">状态</th>
          </tr>
        </thead>
        <tbody>
          {slices.map((slice) => (
            <tr key={slice.sliceId} data-slice-state={slice.state} className="border-t border-stone-100">
              <td className="px-3 py-1.5 font-mono text-[11px] text-stone-600">{slice.sliceId}</td>
              <td className="px-3 py-1.5 tabular-nums text-stone-700">{slice.rangeLabel}</td>
              <td className="px-3 py-1.5">
                <span
                  className={[
                    'inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium',
                    SLICE_TONE[slice.state],
                  ].join(' ')}
                >
                  {slice.stateLabel}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function CoveragePanel({ meeting }: { meeting: MeetingProjection }) {
  const { coverage } = meeting
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <MeetingStateBadge meeting={meeting} />
        {coverage.dataState ? (
          <DataStateBadge
            state={coverage.dataState}
            detail={coverage.state === 'partial' ? '不能把半场当整场' : undefined}
          />
        ) : (
          <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-900">
            资料完整
          </span>
        )}
      </div>
      <p className="text-sm leading-6 text-stone-600">{coverage.summary}</p>
      <CoverageFacts coverage={coverage} />
      {coverage.gap ? (
        <GapExplainer gap={coverage.gap} title="覆盖缺口说明" />
      ) : (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-sm leading-6 text-emerald-900">
          所有预期分片成功、帧覆盖 ≥95%、且没有单个超过 60 秒的未解释缺口，派生为 complete。
        </div>
      )}
      <SliceTable slices={coverage.slices} />
    </div>
  )
}

export function AttentionPanel({ meeting }: { meeting: MeetingProjection }) {
  if (meeting.attention === null) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-sm leading-6 text-amber-900">
        资料未达完整，关注卡不出现。先补齐覆盖：{meeting.coverage.summary}
      </div>
    )
  }
  return (
    <div className="space-y-2">
      {meeting.attention.rules.map((rule) => (
        <RuleCard key={rule.ruleId} rule={rule} />
      ))}
    </div>
  )
}

export function AttendancePanel({ meeting }: { meeting: MeetingProjection }) {
  const { coverage } = meeting
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <DataStateBadge state="unknown" label="身份未知" detail="名单 ≠ 身份确认" />
        {coverage.overlapPaused ? (
          <DataStateBadge
            state="stale"
            label="个人判断暂停"
            detail={`重叠 ${coverage.overlapShareLabel} > 30%`}
          />
        ) : (
          <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-900">
            未触发重叠暂停 · 重叠 {coverage.overlapShareLabel}
          </span>
        )}
      </div>
      <GapExplainer
        gap={{
          missing: '参会名单、说话人候选与身份确认样例未提供。',
          reason: '名单不等于身份确认；未确认身份保持未知；无人说话不等于缺席。',
          reasonKind: 'synthetic_unavailable',
          owner: '总部质量专项或现场运维补齐人工记录/可信元数据。',
          workaround: `本页先展示判断边界：重叠超过 30% 时个人判断必须暂停；本样例重叠 ${coverage.overlapShareLabel}，${coverage.overlapPaused ? '已暂停' : '未触发暂停'}。`,
        }}
        title="参会与身份"
      />
      <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-stone-500">
        <li>参会依据需区分“人工记录”与“可信元数据”。</li>
        <li>未确认身份保持“未知”，不把名单直接当成声音归属。</li>
        <li>无人说话不等于缺席；采集问题不能推出缺席结论。</li>
      </ul>
    </div>
  )
}

export function TopicsPanel() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <PrototypeTag kind="unexpanded" />
      </div>
      <GapExplainer
        gap={{
          missing: '会议议题切片、战略锚点关联与摘要。',
          reason: '当前会议样例只包含覆盖、发言结构与关注规则输入，未提供议题与战略锚点。',
          reasonKind: 'synthetic_unavailable',
          owner: '总部质量专项在后续切片补齐议题结构。',
          workaround: '本页先验证“资料是否采全”和“哪场值得看”；议题与战略保留说明，不伪造结论。',
        }}
        title="议题"
      />
    </div>
  )
}

export function StrategyPanel({
  meeting,
  historyGapNote,
}: {
  meeting: MeetingProjection
  historyGapNote: string | null
}) {
  const complete = meeting.state === 'complete'
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <DataStateBadge
          state={complete ? 'unknown' : 'insufficient'}
          label={complete ? '战略锚点未知' : '记录不足'}
          detail={complete ? '样例未附锚点版本' : '覆盖不足不判未提及'}
        />
        <PrototypeTag kind="unexpanded" />
      </div>
      {complete ? (
        <p className="text-sm leading-6 text-stone-600">
          该会议已完整覆盖，但样例未提供本期战略重点与版本号；不能因此判“未提及”。需要 7
          个完整覆盖业务日才能判未提及候选；14 天内同主题 ≥2 次独立会议才标“重复未决”。
        </p>
      ) : (
        <p className="text-sm leading-6 text-stone-600">
          覆盖不足时只说“记录不足”，不判“未提及”。需要 7 个完整覆盖业务日才能判未提及候选。
        </p>
      )}
      <GapExplainer
        gap={{
          missing: '本期战略重点、版本号与外部执行回执状态。',
          reason: '会议样例未附战略锚点与回执；缺回执时只能标“未知”，不能当成“没执行”。',
          reasonKind: 'synthetic_unavailable',
          owner: '总部质量专项补齐战略锚点与回执。',
          workaround: '本页只说明覆盖不足时“记录不足”；战略雷达后续补齐。',
        }}
        title="战略锚点"
      />
      {historyGapNote ? (
        <p className="text-xs leading-5 text-stone-400">历史基线说明：{historyGapNote}</p>
      ) : null}
    </div>
  )
}

export function SignalExampleCard({ meeting }: { meeting: MeetingProjection }) {
  return (
    <article className="rounded-xl border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-stone-900">
            {meeting.storeName} · {meeting.meetingTypeLabel}
          </p>
          <p className="mt-0.5 text-xs text-stone-500">
            {meeting.businessDate} · {meeting.effectiveSpeechLabel} · {meeting.signalHeadline}
          </p>
        </div>
        <MeetingStateBadge meeting={meeting} />
      </div>
      <div className="mt-3 space-y-2">
        {meeting.attention?.rules.map((rule) => (
          <RuleSummary key={rule.ruleId} rule={rule} />
        ))}
      </div>
    </article>
  )
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  aside,
}: {
  eyebrow?: string
  title: string
  description?: string
  aside?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        {eyebrow ? (
          <p className="text-[11px] font-medium tracking-[0.18em] text-stone-400">{eyebrow}</p>
        ) : null}
        <h2 className="mt-1 text-lg font-semibold tracking-tight text-stone-900">{title}</h2>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm leading-6 text-stone-500">{description}</p>
        ) : null}
      </div>
      {aside ? <div className="shrink-0">{aside}</div> : null}
    </div>
  )
}
