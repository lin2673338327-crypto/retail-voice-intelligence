import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { DataStateBadge, PrototypeTag } from '../../components/common'
import type {
  AttentionRuleEvaluation,
  AttentionRuleId,
  MeetingProjection,
} from '../../service/meetings'
import {
  ATTENTION_RULE_LABELS,
  evaluateInteractionRule,
  evaluateMorningHuddleRule,
  evaluateRelativeShortRule,
  MEETING_THRESHOLDS,
  MEETING_TYPE_LABELS,
  projectMeetingPage,
} from '../../service/meetings'
import { useCurrentSession, useDemoStore } from '../../stores/useDemoStore'
import {
  AttentionPanel,
  AttendancePanel,
  CoveragePanel,
  MeetingStateBadge,
  RuleCard,
  RuleSummary,
  SectionHeading,
  SignalExampleCard,
  StrategyPanel,
  TopicsPanel,
} from './meeting-sections'

type ReviewMark = 'reasonable' | 'false_positive' | 'investigate'

const REVIEW_MARK_LABELS: Readonly<Record<ReviewMark, string>> = {
  reasonable: '合理',
  false_positive: '误报',
  investigate: '待调查',
}

const REVIEW_MARK_OPTIONS: readonly { mark: ReviewMark; label: string }[] = [
  { mark: 'reasonable', label: REVIEW_MARK_LABELS.reasonable },
  { mark: 'false_positive', label: REVIEW_MARK_LABELS.false_positive },
  { mark: 'investigate', label: REVIEW_MARK_LABELS.investigate },
]

interface ReviewEntry {
  readonly id: string
  readonly meetingId: string
  readonly ruleId: AttentionRuleId
  readonly mark: ReviewMark
  readonly actorLabel: string
  readonly at: string
}

type DetailTab = 'coverage' | 'topics' | 'strategy'

const DETAIL_TABS: readonly { id: DetailTab; label: string }[] = [
  { id: 'coverage', label: '资料（覆盖与分片）' },
  { id: 'topics', label: '议题' },
  { id: 'strategy', label: '战略' },
]

interface BoundaryDemo {
  readonly id: string
  readonly title: string
  readonly note: string
  readonly rule: AttentionRuleEvaluation
}

const BOUNDARY_DEMOS: readonly BoundaryDemo[] = [
  {
    id: 'morning-180',
    title: `早会 ${MEETING_THRESHOLDS.morningHuddleMinEffectiveSpeechSeconds} 秒整`,
    note: '严格小于才算过短；180 秒整不命中。',
    rule: evaluateMorningHuddleRule({
      meetingType: 'morning_huddle',
      coverageState: 'complete',
      effectiveSpeechSeconds: MEETING_THRESHOLDS.morningHuddleMinEffectiveSpeechSeconds,
      hasRetrospective: true,
      hasHandoff: true,
    }),
  },
  {
    id: 'host-085',
    title: `主持占比恰为 ${MEETING_THRESHOLDS.interactionHostShareExclusive * 100}%、他人 2 轮`,
    note: '主持占比必须严格大于 85%；等于 85% 时单条件不命中。',
    rule: evaluateInteractionRule({
      meetingType: 'weekly_ops',
      coverageState: 'complete',
      hostShare: MEETING_THRESHOLDS.interactionHostShareExclusive,
      otherValidTurns: 2,
    }),
  },
  {
    id: 'turns-3',
    title: `主持占比 0.91、他人 ${MEETING_THRESHOLDS.interactionOtherValidTurnsExclusive} 轮`,
    note: '他人互动必须严格少于 3 轮；等于 3 轮时单条件不命中。',
    rule: evaluateInteractionRule({
      meetingType: 'weekly_ops',
      coverageState: 'complete',
      hostShare: 0.91,
      otherValidTurns: MEETING_THRESHOLDS.interactionOtherValidTurnsExclusive,
    }),
  },
  {
    id: 'training',
    title: `${MEETING_TYPE_LABELS.training}不套用互动规则`,
    note: '培训与单向宣讲不评估互动失衡，避免误伤。',
    rule: evaluateInteractionRule({
      meetingType: 'training',
      coverageState: 'complete',
      hostShare: 0.95,
      otherValidTurns: 1,
    }),
  },
  {
    id: 'relative-hit',
    title: '历史 3 场均值 240 秒，检查日 810 秒',
    note: '基线足够且检查日达到 3 倍均值时命中相对变短。',
    rule: evaluateRelativeShortRule({
      coverageState: 'complete',
      inspectionDay: true,
      effectiveSpeechSeconds: 810,
      baselineCount: MEETING_THRESHOLDS.relativeShortMinHistoryCount,
      baselineAverageSeconds: 240,
    }),
  },
  {
    id: 'relative-insufficient',
    title: '历史仅 2 场，检查日 810 秒',
    note: '倍数看似满足，但基线不足 3 场，只能显示“无法判断”。',
    rule: evaluateRelativeShortRule({
      coverageState: 'complete',
      inspectionDay: true,
      effectiveSpeechSeconds: 810,
      baselineCount: 2,
      baselineAverageSeconds: 240,
    }),
  },
]

function formatMeetingDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} 秒`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (minutes < 60) {
    return rest === 0 ? `${minutes} 分` : `${minutes} 分 ${rest} 秒`
  }
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  return remainingMinutes === 0
    ? `${hours} 小时`
    : `${hours} 小时 ${remainingMinutes} 分`
}

function formatReviewTime(value: string): string {
  return value.length >= 16 ? `${value.slice(0, 10)} ${value.slice(11, 16)}` : value
}

function QueryChip({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-600">
      <span className="text-stone-400">{label}</span>
      <span className="font-medium text-stone-900">{value}</span>
    </span>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-stone-200 bg-stone-50/60 p-2.5">
      <p className="text-[11px] font-medium text-stone-500">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums text-stone-900">{value}</p>
    </div>
  )
}

function AttentionCardBlock({
  meeting,
  reviewLog,
  onMark,
}: {
  meeting: MeetingProjection
  reviewLog: readonly ReviewEntry[]
  onMark: (meetingId: string, ruleId: AttentionRuleId, mark: ReviewMark) => void
}) {
  return (
    <article className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-stone-900">
            {meeting.storeName} · {meeting.meetingTypeLabel}
          </p>
          <p className="mt-0.5 text-xs text-stone-500">
            {meeting.businessDate} · {meeting.startAtLabel}–{meeting.endAtLabel.slice(11)} · 有效发言{' '}
            {meeting.effectiveSpeechLabel}
          </p>
        </div>
        <MeetingStateBadge meeting={meeting} />
      </div>

      <div className="mt-3 space-y-3">
        {meeting.attention?.hits.map((rule) => (
          <div key={rule.ruleId}>
            <RuleCard rule={rule} />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-stone-500">人工核实：</span>
              {REVIEW_MARK_OPTIONS.map((option) => (
                <button
                  key={option.mark}
                  type="button"
                  onClick={() => onMark(meeting.meetingId, rule.ruleId, option.mark)}
                  className="rounded-md border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <p className="mt-3 text-xs leading-5 text-stone-500">
        只给核实线索，不触发处罚或工单。标记只保留在当前页面会话，用于演示人工核实留痕。
      </p>

      {reviewLog.length > 0 ? (
        <div className="mt-3 rounded-xl border border-stone-200 bg-white/70 p-3">
          <p className="text-[11px] font-medium text-stone-500">人工核实留痕（本页会话）</p>
          <ul className="mt-1 space-y-1">
            {reviewLog.slice(0, 6).map((entry) => (
              <li key={entry.id} className="text-xs text-stone-600">
                {formatReviewTime(entry.at)} · {entry.actorLabel} ·{' '}
                {ATTENTION_RULE_LABELS[entry.ruleId]} ·{' '}
                <span className="font-medium">{REVIEW_MARK_LABELS[entry.mark]}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </article>
  )
}

export function MeetingsPage() {
  const seed = useDemoStore((state) => state.seed)
  const filters = useDemoStore((state) => state.filters)
  const session = useCurrentSession()
  const [searchParams] = useSearchParams()
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<DetailTab>('coverage')
  const [reviewLog, setReviewLog] = useState<ReviewEntry[]>([])
  const [view, setView] = useState<'overview' | 'list' | 'rules'>('overview')

  const searchStoreId = searchParams.get('storeId')
  const searchBusinessDate = searchParams.get('businessDate')
  const effectiveStoreId = searchStoreId ?? filters.storeId
  const effectiveBusinessDate = searchBusinessDate ?? filters.businessDate

  const projection = useMemo(() => {
    if (session === null) return null
    return projectMeetingPage({
      seed,
      session,
      query: { storeId: effectiveStoreId, businessDate: effectiveBusinessDate },
    })
  }, [seed, session, effectiveStoreId, effectiveBusinessDate])

  if (session === null || projection === null) {
    return (
      <div className="px-10 py-12 text-sm text-stone-500">当前身份不可用，无法加载会议页。</div>
    )
  }

  const { meetings } = projection
  const selectedMeeting =
    meetings.find((meeting) => meeting.meetingId === selectedMeetingId) ?? meetings[0] ?? null
  const appliedStoreLabel =
    projection.appliedStoreId === null
      ? '全部门店'
      : (seed.stores.find((store) => store.storeId === projection.appliedStoreId)?.name ??
        projection.appliedStoreId)

  const handleSelect = (meetingId: string) => {
    setSelectedMeetingId(meetingId)
    setActiveTab('coverage')
  }

  const handleMark = (meetingId: string, ruleId: AttentionRuleId, mark: ReviewMark) => {
    setReviewLog((entries) => [
      {
        id: `${meetingId}-${ruleId}-${entries.length + 1}`,
        meetingId,
        ruleId,
        mark,
        actorLabel: session.principal.displayName,
        at: seed.clock,
      },
      ...entries,
    ])
  }

  return (
    <div className="flex h-full min-h-0 flex-col px-8 py-5">
      <header className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-stone-900">
            会议关注与战略
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-stone-500">
            先回答“这段时间会议资料是否采全”，再回答“哪场会值得看”。阈值只给核实线索，不触发处罚或工单。
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex flex-wrap justify-end gap-2">
            <QueryChip label="门店" value={appliedStoreLabel} />
            <QueryChip label="业务日" value={projection.appliedBusinessDate ?? '不限'} />
            <QueryChip label="范围" value={projection.storeScopeLabel} />
          </div>
          <Link
            to={projection.talentEntry.href}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            {projection.talentEntry.label} ↗
          </Link>
          <p className="max-w-xs text-right text-[11px] leading-4 text-stone-400">
            {projection.talentEntry.reason}
          </p>
        </div>
      </header>

      {projection.queryNotice ? (
        <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {projection.queryNotice}
        </div>
      ) : null}

      {!projection.scenarioActive ? (
        <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
          <SectionHeading
            eyebrow="场景提示"
            title="当前场景不是会议覆盖场景"
            description={`会议页需要 SCN-MEETING 的样例数据；当前场景是 ${projection.scenarioId}。`}
          />
          <Link
            to="/meetings?scenario=SCN-MEETING&storeId=S02"
            className="mt-4 inline-flex items-center rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800"
          >
            载入 S02 长会样例
          </Link>
        </section>
      ) : (
        <div className="mt-4 flex min-h-0 flex-1 flex-col">
          <nav className="flex shrink-0 gap-2 border-b border-stone-200 pb-3" aria-label="会议页内容切换">
            {(
              [
                ['overview', '总览与关注'],
                ['list', '会议列表与详情'],
                ['rules', '判定规则示例'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                className={[
                  'rounded-full px-4 py-1.5 text-sm font-medium transition',
                  view === id
                    ? 'bg-stone-900 text-white'
                    : 'bg-white text-stone-500 ring-1 ring-stone-200 hover:text-stone-800',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
          {view === 'overview' ? (
          <>
          <section className="grid gap-4">
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium tracking-[0.18em] text-stone-400">
                    第一步 · 资料是否采全
                  </p>
                  <h2 className="mt-1 text-xl font-semibold text-stone-900">
                    {projection.coverageSummary.label}
                  </h2>
                </div>
                {projection.coverageSummary.dataState ? (
                  <DataStateBadge state={projection.coverageSummary.dataState} />
                ) : (
                  <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-900">
                    全部完整
                  </span>
                )}
              </div>
              <p className="mt-3 text-sm leading-6 text-stone-600">
                {projection.coverageSummary.detail}
              </p>
              <div className="mt-4 grid grid-cols-4 gap-2">
                <Stat label="会议" value={projection.coverageSummary.total} />
                <Stat label="完整" value={projection.coverageSummary.complete} />
                <Stat label="部分覆盖" value={projection.coverageSummary.partial} />
                <Stat label="处理中" value={projection.coverageSummary.processing} />
              </div>
              <p className="mt-4 text-xs leading-5 text-stone-400">
                状态由 deriveMeetingState 派生；没有把 partial 手动改成 complete 的入口。
              </p>
            </div>

          </section>

          <section className="mt-8">
            <SectionHeading
              eyebrow="第二步 · 哪场值得看"
              title="关注卡（仅完整会议）"
              description="只在资料 complete 的会议上出现；只给核实线索，不触发处罚或工单。"
              aside={
                <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900">
                  命中 {projection.attentionCards.length} 场
                </span>
              }
            />
            {projection.attentionCards.length === 0 ? (
              <p className="mt-4 rounded-xl border border-stone-200 bg-white p-4 text-sm text-stone-500">
                当前范围没有命中关注规则的完整会议。
              </p>
            ) : (
              <div className="mt-4 grid gap-4 xl:grid-cols-2">
                {projection.attentionCards.map((meeting) => (
                  <AttentionCardBlock
                    key={meeting.meetingId}
                    meeting={meeting}
                    reviewLog={reviewLog.filter((entry) => entry.meetingId === meeting.meetingId)}
                    onMark={handleMark}
                  />
                ))}
              </div>
            )}
          </section>

          </>
          ) : null}
          {view === 'rules' ? (
          <>
          <section className="mt-8">
            <SectionHeading
              eyebrow="阈值判定"
              title="命中、未命中、不适用、无法判断都要说清"
              description="展开每条规则可查看会议类型、有效发言、主持占比、他人互动轮数与历史基线。"
            />
            <div className="mt-4 grid gap-4 xl:grid-cols-2">
              {projection.signalExamples.map((meeting) => (
                <SignalExampleCard key={meeting.meetingId} meeting={meeting} />
              ))}
            </div>
          </section>

          <section className="mt-8 rounded-2xl border border-stone-200 bg-white p-5">
            <SectionHeading
              eyebrow="边界演示"
              title="阈值不是模糊判断"
              description="以下为假设输入，只用于演示规则边界，不写入会议记录。"
              aside={<PrototypeTag kind="preset" />}
            />
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {BOUNDARY_DEMOS.map((demo) => (
                <div key={demo.id}>
                  <p className="text-xs font-medium text-stone-700">{demo.title}</p>
                  <p className="mt-0.5 text-[11px] leading-4 text-stone-400">{demo.note}</p>
                  <div className="mt-2">
                    <RuleSummary rule={demo.rule} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          </>
          ) : null}
          {view === 'list' ? (
          <>
          <section className="mt-8">
            <SectionHeading
              eyebrow="会议列表"
              title="会议类型、有效发言与关注原因"
              description="资料未采全的会议排在前面；点击“查看”进入详情。"
            />
            <div className="mt-4 overflow-hidden rounded-2xl border border-stone-200 bg-white">
              {meetings.length === 0 ? (
                <p className="p-6 text-sm text-stone-500">
                  当前门店/业务日没有会议样例。请调整 URL 的 storeId 或 businessDate，或切换场景。
                </p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="bg-stone-50 text-xs text-stone-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">门店</th>
                      <th className="px-4 py-3 font-medium">业务日</th>
                      <th className="px-4 py-3 font-medium">类型</th>
                      <th className="px-4 py-3 font-medium">有效发言</th>
                      <th className="px-4 py-3 font-medium">资料状态</th>
                      <th className="px-4 py-3 font-medium">关注原因</th>
                      <th className="px-4 py-3 font-medium" />
                    </tr>
                  </thead>
                  <tbody>
                    {meetings.map((meeting) => (
                      <tr
                        key={meeting.meetingId}
                        className={[
                          'border-t border-stone-100 align-top',
                          selectedMeeting?.meetingId === meeting.meetingId ? 'bg-stone-50' : '',
                        ].join(' ')}
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium text-stone-900">{meeting.storeName}</p>
                          <p className="text-[11px] text-stone-400">{meeting.storeId}</p>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-stone-700">
                          {meeting.businessDate}
                        </td>
                        <td className="px-4 py-3 text-stone-700">{meeting.meetingTypeLabel}</td>
                        <td className="px-4 py-3 tabular-nums text-stone-900">
                          {meeting.effectiveSpeechLabel}
                          <span className="block text-[11px] text-stone-400">
                            {meeting.effectiveSpeechHumanLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            <MeetingStateBadge meeting={meeting} />
                            {meeting.coverage.dataState ? (
                              <DataStateBadge state={meeting.coverage.dataState} />
                            ) : null}
                          </div>
                        </td>
                        <td className="max-w-[18rem] px-4 py-3 text-xs leading-5 text-stone-600">
                          {meeting.attentionReason}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleSelect(meeting.meetingId)}
                            className="rounded-md border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
                          >
                            查看
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          {selectedMeeting ? (
            <section className="mt-8 rounded-2xl border border-stone-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium tracking-[0.16em] text-stone-400">
                    {selectedMeeting.meetingId}
                  </p>
                  <h2 className="mt-1 text-xl font-semibold text-stone-900">
                    {selectedMeeting.storeName} · {selectedMeeting.meetingTypeLabel}
                  </h2>
                  <p className="mt-1 text-xs text-stone-500">
                    {selectedMeeting.businessDate} · {selectedMeeting.startAtLabel}–
                    {selectedMeeting.endAtLabel.slice(11)} · 会议时长{' '}
                    {formatMeetingDuration(selectedMeeting.durationSeconds)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <MeetingStateBadge meeting={selectedMeeting} />
                  {selectedMeeting.coverage.dataState ? (
                    <DataStateBadge state={selectedMeeting.coverage.dataState} />
                  ) : null}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-1 border-b border-stone-200">
                {DETAIL_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={[
                      '-mb-px border-b-2 px-3 py-2 text-sm font-medium',
                      activeTab === tab.id
                        ? 'border-stone-900 text-stone-900'
                        : 'border-transparent text-stone-400 hover:text-stone-700',
                    ].join(' ')}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="mt-4">
                {activeTab === 'coverage' ? (
                  <div className="space-y-6">
                    <CoveragePanel meeting={selectedMeeting} />
                    <div>
                      <h3 className="text-sm font-semibold text-stone-900">关注规则判定</h3>
                      <p className="mt-1 text-xs leading-5 text-stone-500">
                        覆盖未达 complete 时不参与判定；命中、未命中、不适用、无法判断都给理由。
                      </p>
                      <div className="mt-3">
                        <AttentionPanel meeting={selectedMeeting} />
                      </div>
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-stone-900">参会与身份</h3>
                      <p className="mt-1 text-xs leading-5 text-stone-500">
                        名单不是身份确认；无人说话不等于缺席。
                      </p>
                      <div className="mt-3">
                        <AttendancePanel meeting={selectedMeeting} />
                      </div>
                    </div>
                  </div>
                ) : null}
                {activeTab === 'topics' ? <TopicsPanel /> : null}
                {activeTab === 'strategy' ? (
                  <StrategyPanel
                    meeting={selectedMeeting}
                    historyGapNote={projection.historyGapNote}
                  />
                ) : null}
              </div>
            </section>
          ) : null}

          </>
          ) : null}
          </div>
        </div>
      )}
    </div>
  )
}

export default MeetingsPage
