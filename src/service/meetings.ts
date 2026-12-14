import type { DataState, GapExplanation, GapReasonKind } from '../components/common'
import { deriveMeetingState, type MeetingStateFacts } from '../domain/meeting-state'
import type { JobState, MeetingState, MeetingType } from '../domain/enums'
import type { BusinessDate, DateTime, Id } from '../domain/primitives'
import type {
  SeedMeetingData,
  SeedMeetingFixture,
  SeedMeetingHistoryGap,
  SeedState,
} from '../seeds'
import { evaluateAccess } from './access'
import { describeStoreScope } from './shell'
import type { AuthenticatedSession } from './session'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TALENT_HREF = '/talent?scenario=SCN-TALENT'
const MIN_FRAME_COVERAGE = 0.95
const MAX_UNEXPLAINED_GAP_SECONDS = 60

export const MEETING_STATE_LABELS: Readonly<Record<MeetingState, string>> = {
  processing: '处理中',
  partial: '部分覆盖',
  complete: '完整',
}

export const MEETING_TYPE_LABELS: Readonly<Record<MeetingType, string>> = {
  morning_huddle: '早会',
  weekly_ops: '周经营会',
  monthly_review: '月度复盘',
  training: '培训',
  briefing: '单向宣讲',
  emergency: '临时会议',
}

export const SLICE_STATE_LABELS: Readonly<Record<JobState, string>> = {
  queued: '排队',
  running: '处理中',
  succeeded: '成功',
  failed: '失败',
  blocked: '阻塞',
}

export const MEETING_THRESHOLDS = {
  completeFrameCoverage: MIN_FRAME_COVERAGE,
  completeMaxUnexplainedGapSeconds: MAX_UNEXPLAINED_GAP_SECONDS,
  morningHuddleMinEffectiveSpeechSeconds: 180,
  interactionHostShareExclusive: 0.85,
  interactionOtherValidTurnsExclusive: 3,
  relativeShortWindowDays: 28,
  relativeShortMinHistoryCount: 3,
  relativeShortBaselineMaxAverageSeconds: 300,
  relativeShortMultiplier: 3,
  overlapPauseShare: 0.3,
} as const

export type AttentionRuleId = 'morning_huddle_short' | 'interaction_imbalance' | 'relative_short'

export const ATTENTION_RULE_LABELS: Readonly<Record<AttentionRuleId, string>> = {
  morning_huddle_short: '早会过短',
  interaction_imbalance: '互动失衡',
  relative_short: '相对变短',
}

export type AttentionOutcome =
  | 'hit'
  | 'not_hit'
  | 'not_applicable'
  | 'insufficient_baseline'
  | 'unknown'

const OUTCOME_LABELS: Readonly<Record<AttentionOutcome, string>> = {
  hit: '命中',
  not_hit: '未命中',
  not_applicable: '不适用',
  insufficient_baseline: '无法判断',
  unknown: '未知',
}

export interface MeetingQuery {
  readonly storeId: string | null
  readonly businessDate: string | null
}

export interface MeetingPageOptions {
  readonly seed: SeedState
  readonly session: AuthenticatedSession
  readonly query: MeetingQuery
}

export interface MeetingSliceProjection {
  readonly sliceId: Id
  readonly state: JobState
  readonly stateLabel: string
  readonly rangeLabel: string
  readonly fromMs: number
  readonly toMs: number
}

export interface MeetingCoverageProjection {
  readonly state: MeetingState
  readonly stateLabel: string
  readonly dataState: DataState | null
  readonly expectedSliceCount: number
  readonly succeededSliceCount: number
  readonly failedSliceCount: number
  readonly pendingSliceCount: number
  readonly failedSlices: readonly MeetingSliceProjection[]
  readonly slices: readonly MeetingSliceProjection[]
  readonly frameCoverage: number | null
  readonly frameCoverageLabel: string
  readonly largestUnexplainedGapSeconds: number | null
  readonly largestUnexplainedGapLabel: string
  readonly boundaryConfirmed: boolean
  readonly meetsCoverageThreshold: boolean
  readonly exceedsGapThreshold: boolean
  readonly overlapShare: number | null
  readonly overlapShareLabel: string
  readonly overlapPaused: boolean
  readonly summary: string
  readonly gap: GapExplanation | null
}

export interface AttentionConditionProjection {
  readonly key: string
  readonly label: string
  readonly actual: string
  readonly threshold: string
  readonly met: boolean | null
  readonly note?: string
}

export interface AttentionRuleEvaluation {
  readonly ruleId: AttentionRuleId
  readonly label: string
  readonly outcome: AttentionOutcome
  readonly outcomeLabel: string
  readonly headline: string
  readonly reason: string
  readonly conditions: readonly AttentionConditionProjection[]
  readonly dataState: DataState | null
}

export interface MeetingAttentionProjection {
  readonly rules: readonly AttentionRuleEvaluation[]
  readonly hits: readonly AttentionRuleEvaluation[]
  readonly hasHits: boolean
  readonly summary: string
}

export interface MeetingProjection {
  readonly meetingId: Id
  readonly storeId: Id
  readonly storeName: string
  readonly businessDate: BusinessDate
  readonly meetingType: MeetingType
  readonly meetingTypeLabel: string
  readonly startAt: DateTime
  readonly endAt: DateTime
  readonly startAtLabel: string
  readonly endAtLabel: string
  readonly durationSeconds: number
  readonly effectiveSpeechSeconds: number | null
  readonly effectiveSpeechLabel: string
  readonly effectiveSpeechHumanLabel: string
  readonly state: MeetingState
  readonly stateLabel: string
  readonly inspectionDay: boolean | null
  readonly qualitySignals: readonly string[]
  readonly note: string
  readonly coverage: MeetingCoverageProjection
  readonly attention: MeetingAttentionProjection | null
  readonly attentionReason: string
  readonly signalHeadline: string
}

export interface MeetingCoverageSummary {
  readonly total: number
  readonly complete: number
  readonly partial: number
  readonly processing: number
  readonly dataState: DataState | null
  readonly label: string
  readonly detail: string
}

export interface TalentEntryProjection {
  readonly href: string
  readonly allowed: boolean
  readonly label: string
  readonly reason: string
}

export interface MeetingPageProjection {
  readonly scenarioActive: boolean
  readonly scenarioId: string
  readonly storeScopeLabel: string
  readonly appliedStoreId: string | null
  readonly appliedBusinessDate: string | null
  readonly queryNotice: string | null
  readonly meetings: readonly MeetingProjection[]
  readonly coverageSummary: MeetingCoverageSummary
  readonly attentionCards: readonly MeetingProjection[]
  readonly signalExamples: readonly MeetingProjection[]
  readonly talentEntry: TalentEntryProjection
  readonly historyGapNote: string | null
  readonly seedNotes: readonly string[]
}

export interface MorningHuddleRuleInput {
  readonly meetingType: MeetingType
  readonly coverageState: MeetingState
  readonly effectiveSpeechSeconds: number | null
  readonly hasRetrospective?: boolean | null
  readonly hasHandoff?: boolean | null
}

export interface InteractionRuleInput {
  readonly meetingType: MeetingType
  readonly coverageState: MeetingState
  readonly hostShare: number | null
  readonly otherValidTurns: number | null
}

export interface RelativeShortRuleInput {
  readonly coverageState: MeetingState
  readonly inspectionDay: boolean | null
  readonly effectiveSpeechSeconds: number | null
  readonly baselineCount: number
  readonly baselineAverageSeconds: number | null
}

interface MeetingHistoryBaseline {
  readonly count: number
  readonly averageSeconds: number | null
}

function readMeetingData(seed: SeedState): SeedMeetingData | null {
  if (seed.scenarioId !== 'SCN-MEETING') return null
  const data = seed.scenarioData
  if (!('fixtures' in data) || !('historyGap' in data)) return null
  return data
}

function toStateFacts(fixture: SeedMeetingFixture): MeetingStateFacts {
  return {
    boundaryConfirmed: fixture.boundaryConfirmed,
    frameCoverage: fixture.frameCoverage,
    largestUnexplainedGapSeconds: fixture.largestUnexplainedGapSeconds,
    slices: fixture.slices.map((slice) => ({ state: slice.state })),
  }
}

function formatPercent(value: number): string {
  const pct = Math.round(value * 1000) / 10
  return `${Number.isInteger(pct) ? pct.toFixed(0) : pct.toFixed(1)}%`
}

function formatSeconds(value: number): string {
  const seconds = Math.max(0, Math.round(value))
  if (seconds < 60) return `${seconds} 秒`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest === 0 ? `${minutes} 分` : `${minutes} 分 ${rest} 秒`
}

function formatOffsetMs(value: number): string {
  const totalSeconds = Math.max(0, Math.floor(value / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function formatDateTimeLabel(value: string): string {
  return value.length >= 16 ? `${value.slice(0, 10)} ${value.slice(11, 16)}` : value
}

function storeNameFor(seed: SeedState, storeId: Id): string {
  return seed.stores.find((store) => store.storeId === storeId)?.name ?? storeId
}

function appendNotice(current: string | null, next: string): string {
  return current === null ? next : `${current} ${next}`
}

function projectSlice(slice: SeedMeetingFixture['slices'][number]): MeetingSliceProjection {
  return {
    sliceId: slice.sliceId,
    state: slice.state,
    stateLabel: SLICE_STATE_LABELS[slice.state],
    rangeLabel: `${formatOffsetMs(slice.rangeFromMs)}–${formatOffsetMs(slice.rangeToMs)}`,
    fromMs: slice.rangeFromMs,
    toMs: slice.rangeToMs,
  }
}

function buildCoverageSummaryText(
  fixture: SeedMeetingFixture,
  state: MeetingState,
  sliceCount: number,
  succeeded: number,
  pending: number,
  failed: number,
): string {
  const parts = [`预期 ${sliceCount} 片`, `成功 ${succeeded} 片`]
  if (failed > 0) parts.push(`失败/阻塞 ${failed} 片`)
  if (pending > 0) parts.push(`待处理 ${pending} 片`)
  parts.push(
    fixture.frameCoverage === null
      ? '帧覆盖未知'
      : `帧覆盖 ${formatPercent(fixture.frameCoverage)}`,
  )
  parts.push(
    fixture.largestUnexplainedGapSeconds === null
      ? '最长未解释缺口未知'
      : `最长未解释缺口 ${fixture.largestUnexplainedGapSeconds} 秒`,
  )
  parts.push(`派生状态 ${MEETING_STATE_LABELS[state]}`)
  return parts.join('，')
}

function buildGapExplanation(
  fixture: SeedMeetingFixture,
  state: MeetingState,
  failedSlices: readonly MeetingSliceProjection[],
): GapExplanation {
  if (state === 'processing') {
    return {
      missing: '分片仍在处理中，会议尚未形成完整资料。',
      reason: '预期分片尚未全部成功，当前不能当作完整会议判断。',
      reasonKind: 'pending_review',
      owner: '系统自动处理；长时间卡住时由现场运维重试。',
      workaround: '等待处理完成或重试后重新检查；状态由资料事实派生，不能手动改成 complete。',
    }
  }

  const missing: string[] = []
  if (failedSlices.length > 0) {
    missing.push(
      `失败分片：${failedSlices
        .map((slice) => `${slice.sliceId}（${slice.rangeLabel}）`)
        .join('、')}`,
    )
  }
  if (fixture.frameCoverage === null) {
    missing.push('帧覆盖率未知')
  } else if (fixture.frameCoverage < MIN_FRAME_COVERAGE) {
    missing.push(`帧覆盖 ${formatPercent(fixture.frameCoverage)}，低于 95%`)
  }
  if (fixture.largestUnexplainedGapSeconds === null) {
    missing.push('最长未解释缺口未知')
  } else if (fixture.largestUnexplainedGapSeconds > MAX_UNEXPLAINED_GAP_SECONDS) {
    missing.push(`最长未解释缺口 ${fixture.largestUnexplainedGapSeconds} 秒，超过 60 秒`)
  }
  if (!fixture.boundaryConfirmed) {
    missing.push('会议边界未确认')
  }
  if (missing.length === 0) {
    missing.push('存在影响完整性的资料缺口')
  }

  const reasonKind: GapReasonKind = fixture.boundaryConfirmed ? 'uncollected' : 'pending_review'
  return {
    missing: missing.join('；'),
    reason:
      failedSlices.length > 0
        ? '分片处理失败导致资料不完整，不能把半场当整场。'
        : '分片可能已经处理，但帧级覆盖、未解释缺口或边界确认不满足完整条件，不能把已覆盖部分当成整场结论。',
    reasonKind,
    owner: '现场运维补取缺失分片/帧；总部复核补处理后再检查完整性。',
    workaround:
      '补齐后重新检查，状态会按 deriveMeetingState 自动派生为 complete；页面没有把 partial 手动改为 complete 的入口。',
  }
}

function projectCoverage(
  fixture: SeedMeetingFixture,
  state: MeetingState,
): MeetingCoverageProjection {
  const slices = fixture.slices.map(projectSlice)
  const succeeded = slices.filter((slice) => slice.state === 'succeeded').length
  const failedSlices = slices.filter(
    (slice) => slice.state === 'failed' || slice.state === 'blocked',
  )
  const pending = slices.filter(
    (slice) => slice.state === 'queued' || slice.state === 'running',
  ).length
  const dataState: DataState | null =
    state === 'processing' ? 'unknown' : state === 'partial' ? 'insufficient' : null
  const gap = state === 'complete' ? null : buildGapExplanation(fixture, state, failedSlices)

  return {
    state,
    stateLabel: MEETING_STATE_LABELS[state],
    dataState,
    expectedSliceCount: slices.length,
    succeededSliceCount: succeeded,
    failedSliceCount: failedSlices.length,
    pendingSliceCount: pending,
    failedSlices,
    slices,
    frameCoverage: fixture.frameCoverage,
    frameCoverageLabel:
      fixture.frameCoverage === null ? '未知' : formatPercent(fixture.frameCoverage),
    largestUnexplainedGapSeconds: fixture.largestUnexplainedGapSeconds,
    largestUnexplainedGapLabel:
      fixture.largestUnexplainedGapSeconds === null
        ? '未知'
        : `${fixture.largestUnexplainedGapSeconds} 秒（${formatSeconds(fixture.largestUnexplainedGapSeconds)}）`,
    boundaryConfirmed: fixture.boundaryConfirmed,
    meetsCoverageThreshold:
      fixture.frameCoverage !== null && fixture.frameCoverage >= MIN_FRAME_COVERAGE,
    exceedsGapThreshold:
      fixture.largestUnexplainedGapSeconds !== null &&
      fixture.largestUnexplainedGapSeconds > MAX_UNEXPLAINED_GAP_SECONDS,
    overlapShare: fixture.unknownOrOverlapShare,
    overlapShareLabel:
      fixture.unknownOrOverlapShare === null
        ? '未知'
        : formatPercent(fixture.unknownOrOverlapShare),
    overlapPaused:
      fixture.unknownOrOverlapShare !== null &&
      fixture.unknownOrOverlapShare > MEETING_THRESHOLDS.overlapPauseShare,
    summary: buildCoverageSummaryText(
      fixture,
      state,
      slices.length,
      succeeded,
      pending,
      failedSlices.length,
    ),
    gap,
  }
}

function evaluation(
  ruleId: AttentionRuleId,
  outcome: AttentionOutcome,
  headline: string,
  reason: string,
  conditions: readonly AttentionConditionProjection[],
  dataState: DataState | null,
): AttentionRuleEvaluation {
  return {
    ruleId,
    label: ATTENTION_RULE_LABELS[ruleId],
    outcome,
    outcomeLabel: OUTCOME_LABELS[outcome],
    headline,
    reason,
    conditions,
    dataState,
  }
}

function notApplicable(
  ruleId: AttentionRuleId,
  headline: string,
  reason: string,
): AttentionRuleEvaluation {
  return evaluation(ruleId, 'not_applicable', headline, reason, [], null)
}

function coverageNotApplicable(
  ruleId: AttentionRuleId,
  coverageState: MeetingState,
): AttentionRuleEvaluation {
  return notApplicable(
    ruleId,
    '资料未采全，暂不判定',
    `覆盖状态为${MEETING_STATE_LABELS[coverageState]}，关注规则暂不参与判定。`,
  )
}

export function evaluateMorningHuddleRule(
  input: MorningHuddleRuleInput,
): AttentionRuleEvaluation {
  const ruleId = 'morning_huddle_short' as const
  if (input.coverageState !== 'complete') {
    return coverageNotApplicable(ruleId, input.coverageState)
  }
  if (input.meetingType !== 'morning_huddle') {
    return notApplicable(
      ruleId,
      '仅适用于早会',
      `会议类型为${MEETING_TYPE_LABELS[input.meetingType]}，不套用早会过短规则。`,
    )
  }

  const duration = input.effectiveSpeechSeconds
  const retrospective = input.hasRetrospective ?? null
  const handoff = input.hasHandoff ?? null
  const durationMet =
    duration === null
      ? null
      : duration < MEETING_THRESHOLDS.morningHuddleMinEffectiveSpeechSeconds
  const retrospectiveMet = retrospective === null ? null : retrospective === false
  const handoffMet = handoff === null ? null : handoff === false

  const conditions: AttentionConditionProjection[] = [
    {
      key: 'duration',
      label: '有效发言时长',
      actual: duration === null ? '未提供' : `${duration} 秒`,
      threshold: '< 180 秒',
      met: durationMet,
      ...(duration === 180
        ? { note: '180 秒整不满足严格小于 180 秒，边界不命中。' }
        : {}),
    },
    {
      key: 'retrospective',
      label: '复盘记录缺失',
      actual:
        retrospective === null
          ? '未提供（不据此判缺失）'
          : retrospective
            ? '有记录'
            : '缺失',
      threshold: '缺失即命中',
      met: retrospectiveMet,
      ...(retrospective === null ? { note: '样例未提供该字段时保持未知。' } : {}),
    },
    {
      key: 'handoff',
      label: '分工记录缺失',
      actual: handoff === null ? '未提供（不据此判缺失）' : handoff ? '有记录' : '缺失',
      threshold: '缺失即命中',
      met: handoffMet,
      ...(handoff === null ? { note: '样例未提供该字段时保持未知。' } : {}),
    },
  ]

  if (duration !== null && durationMet === true) {
    return evaluation(
      ruleId,
      'hit',
      `${duration} 秒 < 180 秒`,
      `早会有效发言 ${duration} 秒，低于 180 秒阈值，命中早会过短。`,
      conditions,
      null,
    )
  }
  if (retrospectiveMet === true || handoffMet === true) {
    const missing = [
      retrospectiveMet === true ? '复盘' : null,
      handoffMet === true ? '分工' : null,
    ]
      .filter((value): value is string => value !== null)
      .join('、')
    return evaluation(
      ruleId,
      'hit',
      `${missing}缺失`,
      `早会${missing}记录缺失，命中早会过短规则（与时长条件为或关系）。`,
      conditions,
      null,
    )
  }
  if (duration !== null && durationMet === false) {
    const boundary =
      duration === 180
        ? '180 秒整不满足 < 180 秒（边界不命中）'
        : `有效发言 ${duration} 秒不低于 180 秒`
    return evaluation(
      ruleId,
      'not_hit',
      boundary,
      `${boundary}；复盘与分工记录未显示缺失，未命中。`,
      conditions,
      null,
    )
  }
  return evaluation(
    ruleId,
    'unknown',
    '时长与缺失项均未知',
    '有效发言时长、复盘与分工记录均未提供，无法判断。',
    conditions,
    'unknown',
  )
}

export function evaluateInteractionRule(input: InteractionRuleInput): AttentionRuleEvaluation {
  const ruleId = 'interaction_imbalance' as const
  if (input.coverageState !== 'complete') {
    return coverageNotApplicable(ruleId, input.coverageState)
  }
  if (input.meetingType === 'training' || input.meetingType === 'briefing') {
    const label = MEETING_TYPE_LABELS[input.meetingType]
    return notApplicable(
      ruleId,
      `${label}不适用`,
      `${label}类会议不套用互动失衡规则，避免培训与单向宣讲被误伤。`,
    )
  }

  const host = input.hostShare
  const turns = input.otherValidTurns
  const hostMet =
    host === null ? null : host > MEETING_THRESHOLDS.interactionHostShareExclusive
  const turnsMet =
    turns === null ? null : turns < MEETING_THRESHOLDS.interactionOtherValidTurnsExclusive

  const conditions: AttentionConditionProjection[] = [
    {
      key: 'host-share',
      label: '主持占比',
      actual: host === null ? '未提供' : formatPercent(host),
      threshold: '> 85%',
      met: hostMet,
      ...(host === 0.85 ? { note: '恰为 85% 不满足严格大于，单条件不命中。' } : {}),
    },
    {
      key: 'other-turns',
      label: '他人互动轮数',
      actual: turns === null ? '未提供' : `${turns} 轮`,
      threshold: '< 3 轮',
      met: turnsMet,
      ...(turns === 3 ? { note: '恰为 3 轮不满足严格小于，单条件不命中。' } : {}),
    },
  ]

  if (host !== null && turns !== null && hostMet === true && turnsMet === true) {
    return evaluation(
      ruleId,
      'hit',
      `主持 ${formatPercent(host)} > 85%，他人 ${turns} 轮 < 3 轮`,
      `主持占比 ${formatPercent(host)} 超过 0.85 且他人互动 ${turns} 轮少于 3 轮，两个条件同时成立，命中互动失衡。`,
      conditions,
      null,
    )
  }
  if (hostMet === false || turnsMet === false) {
    const failures: string[] = []
    if (host !== null && hostMet === false) {
      failures.push(`主持占比 ${formatPercent(host)} 未超过 85%`)
    }
    if (turns !== null && turnsMet === false) {
      failures.push(`他人互动 ${turns} 轮未少于 3 轮`)
    }
    const reason = failures.length > 0 ? failures.join('；') : '有单条件未满足'
    return evaluation(
      ruleId,
      'not_hit',
      reason,
      `${reason}；需要两个条件同时成立才命中。`,
      conditions,
      null,
    )
  }

  const unknownParts: string[] = []
  if (hostMet === null) unknownParts.push('主持占比未提供')
  if (turnsMet === null) unknownParts.push('他人互动轮数未提供')
  return evaluation(
    ruleId,
    'unknown',
    '输入不完整',
    `${unknownParts.join('，')}，无法判断互动是否失衡。`,
    conditions,
    'unknown',
  )
}

export function evaluateRelativeShortRule(
  input: RelativeShortRuleInput,
): AttentionRuleEvaluation {
  const ruleId = 'relative_short' as const
  if (input.coverageState !== 'complete') {
    return coverageNotApplicable(ruleId, input.coverageState)
  }
  if (input.inspectionDay !== true) {
    return notApplicable(
      ruleId,
      '非检查日',
      '只有检查日才比较相对变短，普通会议不做该判断。',
    )
  }

  const average = input.baselineAverageSeconds
  const speech = input.effectiveSpeechSeconds
  const countMet =
    input.baselineCount >= MEETING_THRESHOLDS.relativeShortMinHistoryCount
  const averageMet =
    average === null
      ? null
      : average < MEETING_THRESHOLDS.relativeShortBaselineMaxAverageSeconds
  const triple =
    average === null
      ? null
      : Math.round(average * MEETING_THRESHOLDS.relativeShortMultiplier)
  const speechMet = triple === null || speech === null ? null : speech >= triple

  const conditions: AttentionConditionProjection[] = [
    {
      key: 'history-count',
      label: '前 28 天同型完整会议',
      actual: `${input.baselineCount} 场`,
      threshold: '≥ 3 场',
      met: countMet,
    },
    {
      key: 'history-average',
      label: '历史均值',
      actual: average === null ? '未知' : `${average} 秒`,
      threshold: '< 300 秒',
      met: averageMet,
    },
    {
      key: 'inspection-speech',
      label: '检查日有效发言',
      actual: speech === null ? '未知' : `${speech} 秒`,
      threshold: triple === null ? '≥ 3 × 历史均值' : `≥ ${triple} 秒`,
      met: speechMet,
    },
  ]

  if (!countMet) {
    const comparison =
      average !== null && speech !== null && triple !== null
        ? `；倍数比较 ${speech} 秒 vs 3×${average} = ${triple} 秒仅供参考`
        : ''
    return evaluation(
      ruleId,
      'insufficient_baseline',
      `历史仅 ${input.baselineCount} 场 < 3 场`,
      `前 28 天仅 ${input.baselineCount} 场同型完整会议，基线不足 3 场，无法判断${comparison}。`,
      conditions,
      'insufficient',
    )
  }
  if (averageMet === null) {
    return evaluation(
      ruleId,
      'unknown',
      '历史均值未知',
      '历史均值未提供，无法判断相对变短。',
      conditions,
      'unknown',
    )
  }
  if (average !== null && averageMet === false) {
    return evaluation(
      ruleId,
      'not_hit',
      `历史均值 ${average} 秒 ≥ 300 秒`,
      `历史均值 ${average} 秒不低于 300 秒，基线本身不短，不构成相对变短。`,
      conditions,
      null,
    )
  }
  if (average === null || speech === null || triple === null || speechMet === null) {
    return evaluation(
      ruleId,
      'unknown',
      '检查日发言未知',
      '检查日有效发言未提供，无法比较倍数。',
      conditions,
      'unknown',
    )
  }
  if (speechMet === true) {
    return evaluation(
      ruleId,
      'hit',
      `${speech} 秒 ≥ 3×${average}=${triple} 秒`,
      `检查日有效发言 ${speech} 秒，达到 3 倍历史均值 ${average} 秒的 ${triple} 秒，且历史有 ${input.baselineCount} 场同型完整会议，命中相对变短。`,
      conditions,
      null,
    )
  }
  return evaluation(
    ruleId,
    'not_hit',
    `${speech} 秒 < 3×${average}=${triple} 秒`,
    `检查日有效发言 ${speech} 秒低于 3 倍历史均值的 ${triple} 秒，未命中。`,
    conditions,
    null,
  )
}

function buildHistoryBaseline(
  fixture: SeedMeetingFixture,
  allFixtures: readonly SeedMeetingFixture[],
  historyGap: SeedMeetingHistoryGap | null,
): MeetingHistoryBaseline {
  if (
    fixture.meetingType === 'morning_huddle' &&
    historyGap !== null &&
    historyGap.storeId === fixture.storeId
  ) {
    return {
      count: historyGap.historicalMeetingCount,
      averageSeconds: historyGap.averageEffectiveSpeechSeconds,
    }
  }

  const checkTime = Date.parse(`${fixture.businessDate}T00:00:00Z`)
  const windowStart = new Date(
    checkTime - MEETING_THRESHOLDS.relativeShortWindowDays * 86_400_000,
  )
    .toISOString()
    .slice(0, 10)
  const prior = allFixtures.filter((candidate) => {
    if (candidate.storeId !== fixture.storeId) return false
    if (candidate.meetingType !== fixture.meetingType) return false
    if (candidate.inspectionDay === true) return false
    if (candidate.businessDate >= fixture.businessDate) return false
    if (candidate.businessDate < windowStart) return false
    return deriveMeetingState(toStateFacts(candidate)) === 'complete'
  })
  const speechValues = prior
    .map((candidate) => candidate.effectiveSpeechSeconds)
    .filter((value): value is number => value !== null)
  const averageSeconds =
    speechValues.length === 0
      ? null
      : Math.round(
          speechValues.reduce((sum, value) => sum + value, 0) / speechValues.length,
        )
  return { count: prior.length, averageSeconds }
}

function projectAttention(
  fixture: SeedMeetingFixture,
  state: MeetingState,
  baseline: MeetingHistoryBaseline,
): MeetingAttentionProjection | null {
  if (state !== 'complete') return null

  const rules: AttentionRuleEvaluation[] = [
    evaluateMorningHuddleRule({
      meetingType: fixture.meetingType,
      coverageState: state,
      effectiveSpeechSeconds: fixture.effectiveSpeechSeconds,
    }),
    evaluateInteractionRule({
      meetingType: fixture.meetingType,
      coverageState: state,
      hostShare: fixture.hostShare,
      otherValidTurns: fixture.otherValidTurns,
    }),
    evaluateRelativeShortRule({
      coverageState: state,
      inspectionDay: fixture.inspectionDay,
      effectiveSpeechSeconds: fixture.effectiveSpeechSeconds,
      baselineCount: baseline.count,
      baselineAverageSeconds: baseline.averageSeconds,
    }),
  ]
  const hits = rules.filter((rule) => rule.outcome === 'hit')
  return {
    rules,
    hits,
    hasHits: hits.length > 0,
    summary:
      hits.length > 0
        ? hits.map((rule) => `${rule.label}：${rule.headline}`).join('；')
        : '未命中关注规则',
  }
}

function attentionReasonFor(
  state: MeetingState,
  attention: MeetingAttentionProjection | null,
): string {
  if (state !== 'complete') {
    return `资料未达完整（${MEETING_STATE_LABELS[state]}），暂不做关注判定`
  }
  if (attention === null || !attention.hasHits) {
    return '未命中关注规则'
  }
  return attention.hits.map((rule) => `${rule.label}：${rule.headline}`).join('；')
}

function projectMeeting(
  fixture: SeedMeetingFixture,
  seed: SeedState,
  allFixtures: readonly SeedMeetingFixture[],
  historyGap: SeedMeetingHistoryGap | null,
): MeetingProjection {
  const state = deriveMeetingState(toStateFacts(fixture))
  const coverage = projectCoverage(fixture, state)
  const baseline = buildHistoryBaseline(fixture, allFixtures, historyGap)
  const attention = projectAttention(fixture, state, baseline)
  const attentionReason = attentionReasonFor(state, attention)

  return {
    meetingId: fixture.meetingId,
    storeId: fixture.storeId,
    storeName: storeNameFor(seed, fixture.storeId),
    businessDate: fixture.businessDate,
    meetingType: fixture.meetingType,
    meetingTypeLabel: MEETING_TYPE_LABELS[fixture.meetingType],
    startAt: fixture.startAt,
    endAt: fixture.endAt,
    startAtLabel: formatDateTimeLabel(fixture.startAt),
    endAtLabel: formatDateTimeLabel(fixture.endAt),
    durationSeconds: fixture.durationSeconds,
    effectiveSpeechSeconds: fixture.effectiveSpeechSeconds,
    effectiveSpeechLabel:
      fixture.effectiveSpeechSeconds === null
        ? '未知'
        : `${fixture.effectiveSpeechSeconds} 秒`,
    effectiveSpeechHumanLabel:
      fixture.effectiveSpeechSeconds === null
        ? '未知'
        : formatSeconds(fixture.effectiveSpeechSeconds),
    state,
    stateLabel: MEETING_STATE_LABELS[state],
    inspectionDay: fixture.inspectionDay,
    qualitySignals: [...fixture.qualitySignals],
    note: fixture.note,
    coverage,
    attention,
    attentionReason,
    signalHeadline:
      fixture.qualitySignals.length > 0
        ? fixture.qualitySignals.join(' · ')
        : attentionReason,
  }
}

const STATE_SORT_RANK: Readonly<Record<MeetingState, number>> = {
  partial: 0,
  processing: 1,
  complete: 2,
}

function compareMeetings(a: MeetingProjection, b: MeetingProjection): number {
  const rankDiff = STATE_SORT_RANK[a.state] - STATE_SORT_RANK[b.state]
  if (rankDiff !== 0) return rankDiff
  return b.startAt.localeCompare(a.startAt)
}

function summarizeCoverage(meetings: readonly MeetingProjection[]): MeetingCoverageSummary {
  const total = meetings.length
  const complete = meetings.filter((meeting) => meeting.state === 'complete').length
  const partial = meetings.filter((meeting) => meeting.state === 'partial').length
  const processing = meetings.filter((meeting) => meeting.state === 'processing').length

  if (total === 0) {
    return {
      total,
      complete,
      partial,
      processing,
      dataState: 'unknown',
      label: '无会议样例',
      detail: '当前门店/业务日没有会议样例；请确认场景与筛选。',
    }
  }
  if (partial > 0) {
    return {
      total,
      complete,
      partial,
      processing,
      dataState: 'insufficient',
      label: '资料未采全',
      detail: `${total} 场中 ${partial} 场部分覆盖${processing > 0 ? `、${processing} 场处理中` : ''}；先看缺口，再看关注信号。`,
    }
  }
  if (processing > 0) {
    return {
      total,
      complete,
      partial,
      processing,
      dataState: 'unknown',
      label: '仍有会议处理中',
      detail: `${total} 场中 ${processing} 场仍在处理；处理完成后重新检查完整性。`,
    }
  }
  return {
    total,
    complete,
    partial,
    processing,
    dataState: null,
    label: '资料已采全',
    detail: `${total} 场会议均已派生为 complete，可以查看关注信号。`,
  }
}

function buildTalentEntry(session: AuthenticatedSession): TalentEntryProjection {
  const decision = evaluateAccess(session, {
    capability: 'talent.review',
    talentSensitive: true,
  })
  if (decision.allowed) {
    return {
      href: TALENT_HREF,
      allowed: true,
      label: '进入 HQ 人才专项',
      reason:
        '当前身份具备 talent.review，可直接进入人才专项；若同时是老板身份，顶栏会显示两顶帽子。',
    }
  }
  if (session.hrHardDeny) {
    return {
      href: TALENT_HREF,
      allowed: false,
      label: '查看人才专项授权说明',
      reason:
        'HR/HRD 对人才专项为硬拒绝，复合 HQ 复核身份也不能绕过；进入后只会看到授权说明页。',
    }
  }
  return {
    href: TALENT_HREF,
    allowed: false,
    label: '查看人才专项授权说明',
    reason:
      '当前身份缺少 talent.review；进入后需显式切换“总部人才专项”（U-HQ-T）或“老板兼总部人才专项”身份。',
  }
}

export function projectMeetingPage(options: MeetingPageOptions): MeetingPageProjection {
  const { seed, session, query } = options
  const data = readMeetingData(seed)
  const allFixtures = data?.fixtures ?? []
  const historyGap = data?.historyGap ?? null
  const storeScope = new Set(session.storeIds)

  let fixtures = allFixtures.filter((fixture) => storeScope.has(fixture.storeId))
  let queryNotice: string | null = null
  let appliedStoreId: string | null = null
  let appliedBusinessDate: string | null = null

  if (query.storeId !== null && query.storeId.trim() !== '') {
    if (!storeScope.has(query.storeId)) {
      queryNotice = `请求的门店 ${query.storeId} 不在当前身份的门店范围内，会议资料已隐藏。`
      fixtures = []
    } else {
      appliedStoreId = query.storeId
      fixtures = fixtures.filter((fixture) => fixture.storeId === query.storeId)
    }
  }

  if (query.businessDate !== null && query.businessDate.trim() !== '') {
    if (DATE_PATTERN.test(query.businessDate)) {
      appliedBusinessDate = query.businessDate
      fixtures = fixtures.filter((fixture) => fixture.businessDate === query.businessDate)
    } else {
      queryNotice = appendNotice(
        queryNotice,
        `业务日“${query.businessDate}”格式无效，已忽略该筛选。`,
      )
    }
  }

  const meetings = fixtures
    .map((fixture) => projectMeeting(fixture, seed, allFixtures, historyGap))
    .sort(compareMeetings)
  const attentionCards = meetings.filter(
    (meeting) => meeting.attention?.hasHits === true,
  )
  const signalExamples = meetings.filter(
    (meeting) =>
      meeting.state === 'complete' && meeting.qualitySignals.length > 0,
  )

  return {
    scenarioActive: data !== null,
    scenarioId: seed.scenarioId,
    storeScopeLabel: describeStoreScope(session.principal, seed.stores),
    appliedStoreId,
    appliedBusinessDate,
    queryNotice,
    meetings,
    coverageSummary: summarizeCoverage(meetings),
    attentionCards,
    signalExamples,
    talentEntry: buildTalentEntry(session),
    historyGapNote: historyGap?.note ?? null,
    seedNotes: data?.notes ?? [],
  }
}
