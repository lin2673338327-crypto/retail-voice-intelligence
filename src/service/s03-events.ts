import type {
  BusinessDate,
  DateTime,
  EventCategory,
  EventChange,
  ExternalReportStatus,
  Id,
  MatchStatus,
  OccurrenceStatus,
  ReviewState,
  SpeakerIdentity,
  StatementOrigin,
  TranscriptSource,
} from '../domain'
import { validateStructuredEventReviewTransition } from '../domain'
import type {
  SeedBackgroundOaRecord,
  SeedComplaintEvent,
  SeedMatchReceipt,
  SeedS03Data,
} from '../seeds'
import { createS03ScenarioData } from '../seeds/scenario-s03'
import { useDemoStore, demoAppService } from '../stores/useDemoStore'
import { denialFailure, evaluateAccess } from './access'
import type { RequestContext } from './context'
import { checkExpectedRevision } from './revision'
import { failure, success, type ServiceFailureResult, type ServiceResult } from './results'
import type { AuthenticatedSession } from './session'

export const PENDING_VERIFICATION_LABEL = '待核实'
export const SIMULATED_PLAYBACK_NOTICE = '模拟回放，无实际音频'
export const DOWNSTREAM_RECEIPT_NOTICE = '回执来自下游，本系统不做匹配与成立认定'
export const S03_BOUNDARY_NOTICE = '本系统不做投诉匹配、差异计算、成立认定与工单。'
export const S03_MATCHING_BOUNDARY = '系统唯一能说的是：这两条尚无下游逐条回执，仍待核实。'

const DEFAULT_STORE_ID: Id = 'S03'
const DEFAULT_BUSINESS_DATE: BusinessDate = '2026-12-03'
const AUDIO_RETENTION_UNTIL = '2026-12-11T23:59:59+08:00'
const TEXT_RETENTION_UNTIL = '2027-01-03T23:59:59+08:00'
const EVIDENCE_CREATED_AT = '2026-12-03T20:00:00+08:00'
const COVERAGE_WINDOW = '2026-12-03 06:00 至 2026-12-04 06:00'

export const STATEMENT_ORIGIN_LABELS: Readonly<Record<StatementOrigin, string>> = {
  customer_direct: '顾客直接陈述',
  employee_retelling: '员工复述他日内容',
  employee_current_handling: '员工正在处理当前客诉',
  unknown: '陈述来源未知',
}

export const OCCURRENCE_STATUS_LABELS: Readonly<Record<OccurrenceStatus, string>> = {
  current_observed: '当前发生',
  historical_reported: '历史转述',
  unresolved: '发生时间未确认',
}

export const REVIEW_STATUS_LABELS: Readonly<Record<ReviewState, string>> = {
  pending: '待复核',
  in_review: '复核中',
  confirmed: '已确认',
  rejected: '已驳回',
  insufficient_evidence: '资料不足（已挂起）',
  reopened: '已重新打开',
}

export const EXTERNAL_REPORT_STATUS_LABELS: Readonly<Record<ExternalReportStatus, string>> = {
  reported: '已上报',
  not_reported: '未上报',
  unknown: '上报状态未知',
}

export const SPEAKER_IDENTITY_LABELS: Readonly<Record<SpeakerIdentity, string>> = {
  confirmed_employee: '员工（身份已确认）',
  unknown: '身份未知',
}

export const MATCH_STATUS_LABELS: Readonly<Record<MatchStatus, string>> = {
  matched: '已匹配',
  unmatched: PENDING_VERIFICATION_LABEL,
  ambiguous: '匹配有歧义',
  pending: PENDING_VERIFICATION_LABEL,
}

export type S03CategoryKey =
  | 'customer_feedback'
  | 'hygiene_check'
  | 'employee_care'
  | 'daily_summary'
  | 'management_huddle'

export const S03_CATEGORY_TABS: readonly { key: S03CategoryKey; label: string }[] = [
  { key: 'customer_feedback', label: '顾客反馈' },
  { key: 'hygiene_check', label: '卫生检查' },
  { key: 'employee_care', label: '关怀' },
  { key: 'daily_summary', label: '日常' },
  { key: 'management_huddle', label: '管理' },
]

export type EventReviewAction =
  | 'start_review'
  | 'confirm'
  | 'reject'
  | 'suspend'
  | 'reopen'
  | 'withdraw'
  | 'select_transcript'

export const EVENT_REVIEW_ACTION_LABELS: Readonly<Record<EventReviewAction, string>> = {
  start_review: '进入复核',
  confirm: '确认',
  reject: '驳回',
  suspend: '挂起为资料不足',
  reopen: '重新打开',
  withdraw: '撤回已发布投影',
  select_transcript: '选定确认版',
}

export const ILLEGAL_STATE_TRANSITION_CODE = 'ILLEGAL_STATE_TRANSITION'

export type SourceNoteKind = 'employee_retelling' | 'not_reported'

export interface SourceNote {
  readonly noteId: Id
  readonly kind: SourceNoteKind
  readonly text: string
  readonly createdBy: Id
  readonly createdAt: DateTime
  readonly revision: number
}

export interface DimensionView {
  readonly key: string
  readonly label: string
  readonly value: string
}

export interface ReceiptView {
  readonly receiptId: Id
  readonly eventId: Id
  readonly matchStatus: MatchStatus
  readonly matchStatusLabel: string
  readonly reportStatus: ExternalReportStatus
  readonly reportStatusLabel: string
  readonly externalReference: string
  readonly oaRecordIds: readonly Id[]
  readonly observedAt: DateTime
  readonly coverageStart: DateTime
  readonly coverageEnd: DateTime
  readonly receiptVersion: number
  readonly comparability: 'current' | 'stale'
  readonly comparabilityLabel: '当前可用' | '过期／不可比'
  readonly reason: string
}

export interface ReceiptBundleView {
  readonly loadedAt: DateTime
  readonly revision: number
  readonly matched: number
  readonly pendingVerification: number
  readonly coverageWindow: string
}

export interface CandidateView {
  readonly eventId: Id
  readonly category: EventCategory
  readonly summary: string | null
  readonly summaryMode: 'original' | 'projection' | 'unavailable'
  readonly projectionAvailable: boolean
  readonly candidateEligible: boolean
  readonly candidateRationale: string
  readonly excludedReason: 'not_independent_occurrence' | null
  readonly reviewStatus: ReviewState
  readonly reviewStatusLabel: string
  readonly revision: number
  readonly dimensions: readonly DimensionView[]
  readonly primaryTags: readonly string[]
  readonly duplicateOf: Id | null
  readonly duplicateLabel: string
  readonly sourceNotes: readonly SourceNote[]
  readonly assignedReviewerId: Id | null
  readonly nextReviewAt: DateTime | null
  readonly receipt: ReceiptView | null
}

export interface BackgroundRecordView {
  readonly oaRecordId: Id
  readonly summary: string
  readonly recordedAt: DateTime
  readonly businessDate: BusinessDate
  readonly externalReference: string
  readonly outsideBusinessDate: boolean
}

export interface S03Overview {
  readonly storeId: Id
  readonly storeName: string
  readonly businessDate: BusinessDate
  readonly requestedStoreId: Id | null
  readonly requestedBusinessDate: BusinessDate | null
  readonly availability: 'available' | 'store_not_s03' | 'date_mismatch'
  readonly counts: {
    readonly mainCandidates: number
    readonly historicalRetellings: number
    readonly backgroundRecords: number
    readonly matchedReceipts: number | null
    readonly pendingVerification: number | null
  }
  readonly receiptsLoaded: boolean
  readonly receiptsRevision: number
  readonly receiptBundle: ReceiptBundleView | null
  readonly receipts: readonly ReceiptView[] | null
  readonly candidates: readonly CandidateView[]
  readonly excludedCandidates: readonly CandidateView[]
  readonly background: readonly BackgroundRecordView[]
  readonly categoryCounts: Readonly<Record<S03CategoryKey, number>>
  readonly permissions: {
    readonly canReview: boolean
    readonly canListenEvidence: boolean
    readonly canAppendMetadata: boolean
    readonly canLoadReceipts: boolean
    readonly canViewOriginal: boolean
  }
  readonly viewerMode: 'reviewer' | 'projection'
  readonly notes: readonly string[]
}

export interface EvidenceLineView {
  readonly lineId: Id
  readonly fromMs: number
  readonly toMs: number
  readonly text: string
  readonly isAnchor: boolean
  readonly asrScore: number | null
  readonly identityScore: number | null
  readonly speakerIdentity: SpeakerIdentity | null
}

export interface TranscriptVersionView {
  readonly transcriptId: Id
  readonly source: TranscriptSource
  readonly sourceLabel: string
  readonly label: string
  readonly engineVersion: string
  readonly createdAt: DateTime
  readonly contentHash: string
  readonly parentTranscriptId: Id | null
  readonly lineCount: number
  readonly transcriptText: string
  readonly isChosen: boolean
  readonly statusLabel: string
}

export interface EvidenceScoreView {
  readonly key: 'asr' | 'identity' | 'category'
  readonly label: string
  readonly valueText: string
  readonly value: number | null
  readonly method: string
  readonly nullReason: string | null
  readonly note: string
}

export interface WithdrawalChangeView {
  readonly changeId: Id
  readonly changeType: 'withdrawn'
  readonly revision: number
  readonly occurredAt: DateTime
  readonly reasonCode: string
}

export interface EvidenceDrawerView {
  readonly eventId: Id
  readonly eventRevision: number
  readonly reviewStatus: ReviewState
  readonly reviewStatusLabel: string
  readonly mode: 'original' | 'projection_only'
  readonly summary: string | null
  readonly projectionId: Id | null
  readonly receipt: ReceiptView | null
  readonly durationMs: number
  readonly simulatedPlaybackNotice: string
  readonly downstreamNotice: string
  readonly transcripts: readonly TranscriptVersionView[]
  readonly defaultTranscript: TranscriptVersionView | null
  readonly manualTranscript: TranscriptVersionView | null
  readonly chosenTranscript: TranscriptVersionView | null
  readonly chosenTranscriptId: Id | null
  readonly lowDivergence: {
    readonly label: string
    readonly note: string
    readonly confirmed: boolean
  }
  readonly lines: readonly EvidenceLineView[]
  readonly anchorLineId: Id | null
  readonly scores: readonly EvidenceScoreView[]
  readonly retention: {
    readonly audioRetentionUntil: DateTime
    readonly textRetentionUntil: DateTime
    readonly audioExpired: boolean
    readonly textExpired: boolean
    readonly note: string
  }
  readonly withdrawal: {
    readonly withdrawn: boolean
    readonly change: WithdrawalChangeView | null
    readonly downstreamEffect: string
  }
  readonly permissions: {
    readonly canReview: boolean
    readonly canListenEvidence: boolean
    readonly canRevise: boolean
  }
  readonly legalActions: {
    readonly startReview: boolean
    readonly confirm: boolean
    readonly reject: boolean
    readonly suspend: boolean
    readonly reopen: boolean
    readonly withdraw: boolean
  }
}

export interface EvidenceRangeView {
  readonly eventId: Id
  readonly fromMs: number
  readonly toMs: number
  readonly durationMs: number
  readonly contextSeconds: 15 | 30 | null
  readonly clampedFrom: boolean
  readonly clampedTo: boolean
  readonly lines: readonly EvidenceLineView[]
  readonly requestId: Id
}

export interface ReviewActionResult {
  readonly eventId: Id
  readonly action: EventReviewAction
  readonly reviewStatus: ReviewState
  readonly revision: number
  readonly change: WithdrawalChangeView | null
  readonly invalidatedSnapshots: number
  readonly chosenTranscriptId: Id | null
  readonly message: string
}

export interface ReceiptLoadResult {
  readonly receipts: readonly ReceiptView[]
  readonly matched: number
  readonly pendingVerification: number
  readonly bundle: ReceiptBundleView
  readonly revision: number
}

export interface ReviseTranscriptResult {
  readonly eventId: Id
  readonly transcript: TranscriptVersionView
  readonly chosenTranscriptId: Id
  readonly eventRevision: number
}

export interface TranscriptReloadResult {
  readonly eventId: Id
  readonly defaultTranscript: TranscriptVersionView | null
  readonly chosenTranscriptId: Id | null
  readonly chosenPreserved: boolean
  readonly message: string
}

export interface S03AuditEntry {
  readonly requestId: Id
  readonly actorId: Id
  readonly action: string
  readonly result: 'allowed' | 'denied' | 'failed'
  readonly occurredAt: DateTime
}

interface WorkLine {
  readonly lineId: Id
  readonly fromMs: number
  readonly toMs: number
  readonly text: string
  readonly isAnchor: boolean
  readonly asrScore: number | null
  readonly identityScore: number | null
  readonly speakerIdentity: SpeakerIdentity | null
}

interface WorkTranscript {
  readonly transcriptId: Id
  readonly source: TranscriptSource
  readonly engineVersion: string
  readonly createdAt: DateTime
  readonly contentHash: string
  readonly parentTranscriptId: Id | null
  readonly manual: boolean
  readonly lines: readonly WorkLine[]
}

interface WorkEvidence {
  readonly durationMs: number
  readonly transcripts: WorkTranscript[]
  defaultTranscriptId: Id
  chosenTranscriptId: Id | null
  reloadCount: number
  readonly anchorLineId: Id
}

interface WorkEvent extends SeedComplaintEvent {
  externalReportStatus: ExternalReportStatus
  collectionContext: string
  sourceNotes: SourceNote[]
  assignedReviewerId: Id | null
  nextReviewAt: DateTime | null
  lastRequestId: Id | null
  lastAction: EventReviewAction | null
}

interface WorkingState {
  readonly generation: number
  readonly scenarioId: string
  readonly storeId: Id
  readonly businessDate: BusinessDate
  readonly events: WorkEvent[]
  readonly background: SeedBackgroundOaRecord[]
  readonly receipts: SeedMatchReceipt[]
  readonly changes: EventChange[]
  readonly evidence: Map<Id, WorkEvidence>
  receiptsLoaded: boolean
  receiptsRevision: number
  receiptLoadedAt: DateTime | null
  noteSequence: number
  evidenceSequence: number
}

const auditLog: S03AuditEntry[] = []

function recordAudit(
  ctx: RequestContext,
  action: string,
  result: S03AuditEntry['result'],
): void {
  auditLog.push({
    requestId: ctx.requestId,
    actorId: ctx.actorId,
    action,
    result,
    occurredAt: ctx.now,
  })
  if (auditLog.length > 100) auditLog.shift()
}

export function getS03AuditLog(): readonly S03AuditEntry[] {
  return [...auditLog]
}

let working: WorkingState | null = null

function cloneEvent(event: SeedComplaintEvent): WorkEvent {
  return {
    ...event,
    // 竖切演示从待复核开始，种子中的预置确认态不当作本轮演示起点。
    reviewStatus: 'pending',
    externalReportStatus: 'unknown',
    collectionContext: defaultCollectionContext(event.eventId),
    sourceNotes: [],
    assignedReviewerId: null,
    nextReviewAt: null,
    lastRequestId: null,
    lastAction: null,
  }
}

function defaultCollectionContext(eventId: Id): string {
  return eventId.endsWith('01') ? '前台固定麦' : '值班录音豆'
}

function createWorkingState(
  generation: number,
  scenarioId: string,
  data: SeedS03Data,
): WorkingState {
  const events = [
    ...data.currentMainCandidates.map(cloneEvent),
    ...data.historicalRetellings.map(cloneEvent),
  ]
  return {
    generation,
    scenarioId,
    storeId: data.storeId,
    businessDate: events[0]?.businessDate ?? DEFAULT_BUSINESS_DATE,
    events,
    background: data.backgroundOaRecords.map((record) => ({ ...record })),
    receipts: data.matchReceipts.map((receipt) => ({
      ...receipt,
      oaRecordIds: [...receipt.oaRecordIds],
    })),
    changes: [],
    evidence: new Map<Id, WorkEvidence>(),
    receiptsLoaded: false,
    receiptsRevision: 0,
    receiptLoadedAt: null,
    noteSequence: 0,
    evidenceSequence: 0,
  }
}

function ensureWorking(): WorkingState {
  const state = useDemoStore.getState()
  if (
    working !== null &&
    working.generation === state.seed.generation &&
    working.scenarioId === state.seed.scenarioId
  ) {
    return working
  }
  const data: SeedS03Data =
    state.seed.scenarioId === 'SCN-S03'
      ? (state.seed.scenarioData as SeedS03Data)
      : createS03ScenarioData()
  working = createWorkingState(state.seed.generation, state.seed.scenarioId, data)
  return working
}

function findEvent(state: WorkingState, eventId: Id): WorkEvent | null {
  return state.events.find((event) => event.eventId === eventId) ?? null
}

export function isIndependentOccurrence(event: {
  occurrenceStatus: OccurrenceStatus
  statementOrigin: StatementOrigin
}): boolean {
  if (event.occurrenceStatus === 'historical_reported') return false
  return (
    event.statementOrigin === 'customer_direct' ||
    event.statementOrigin === 'employee_current_handling'
  )
}

function receiptFor(state: WorkingState, eventId: Id): SeedMatchReceipt | null {
  return state.receipts.find((receipt) => receipt.eventId === eventId) ?? null
}

function effectiveExternalStatus(event: WorkEvent, receipt: SeedMatchReceipt | null): ExternalReportStatus {
  return receipt?.reportStatus ?? event.externalReportStatus
}

function compareReceipt(
  receipt: SeedMatchReceipt,
  event: WorkEvent,
  businessDate: BusinessDate,
): ReceiptView {
  const stale =
    receipt.eventRevision !== event.revision ||
    !receipt.coverageComplete ||
    receipt.coverageStart >= receipt.coverageEnd ||
    receipt.coverageEnd < `${businessDate}T06:00:00+08:00`
  return {
    receiptId: receipt.receiptId,
    eventId: receipt.eventId,
    matchStatus: receipt.matchStatus,
    matchStatusLabel: MATCH_STATUS_LABELS[receipt.matchStatus],
    reportStatus: receipt.reportStatus,
    reportStatusLabel: EXTERNAL_REPORT_STATUS_LABELS[receipt.reportStatus],
    externalReference: receipt.externalReference,
    oaRecordIds: [...receipt.oaRecordIds],
    observedAt: receipt.observedAt,
    coverageStart: receipt.coverageStart,
    coverageEnd: receipt.coverageEnd,
    receiptVersion: receipt.receiptVersion,
    comparability: stale ? 'stale' : 'current',
    comparabilityLabel: stale ? '过期／不可比' : '当前可用',
    reason:
      receipt.matchStatus === 'matched'
        ? '下游已返回逐条匹配结果，仍以本系统复核状态为准。'
        : '下游回执尚未给出逐条匹配结果，保留待核实；这不表示未上报或漏记。',
  }
}

function buildDimensions(event: WorkEvent, reportStatus: ExternalReportStatus): DimensionView[] {
  return [
    { key: 'statementOrigin', label: '陈述来源', value: STATEMENT_ORIGIN_LABELS[event.statementOrigin] },
    {
      key: 'occurrenceStatus',
      label: '发生状态',
      value: OCCURRENCE_STATUS_LABELS[event.occurrenceStatus],
    },
    { key: 'reviewStatus', label: '复核状态', value: REVIEW_STATUS_LABELS[event.reviewStatus] },
    {
      key: 'externalReportStatus',
      label: '是否上报',
      value: EXTERNAL_REPORT_STATUS_LABELS[reportStatus],
    },
    {
      key: 'duplicateOf',
      label: '重复关系',
      value: event.duplicateOf === null ? '未标记重复' : `与 ${event.duplicateOf} 重复`,
    },
    {
      key: 'speakerIdentity',
      label: '说话人身份',
      value: SPEAKER_IDENTITY_LABELS[event.speakerIdentity],
    },
    { key: 'collectionContext', label: '采集上下文', value: event.collectionContext },
  ]
}

function candidateRationale(event: WorkEvent, eligible: boolean): string {
  if (!eligible) {
    return '判定为非一次独立发生的顾客陈述（历史转述），不进入当日主候选；记录、标签与音频仍完整保留。'
  }
  if (event.statementOrigin === 'employee_current_handling') {
    return '员工正在处理当前客诉：仍属一次独立发生的顾客陈述，保留在当日主候选；员工身份不构成排除条件。'
  }
  return '判定为一次独立发生的顾客陈述，进入当日主候选；说话人身份、复核状态与上报状态都不参与此判定。'
}

function buildCandidateView(
  state: WorkingState,
  event: WorkEvent,
  canListen: boolean,
): CandidateView {
  const receipt = state.receiptsLoaded ? receiptFor(state, event.eventId) : null
  const reportStatus = effectiveExternalStatus(event, receipt)
  const eligible = isIndependentOccurrence(event)
  const summaryMode: CandidateView['summaryMode'] = canListen
    ? 'original'
    : event.projectionId !== null
      ? 'projection'
      : 'unavailable'
  return {
    eventId: event.eventId,
    category: 'customer_feedback',
    summary: summaryMode === 'unavailable' ? null : event.summary,
    summaryMode,
    projectionAvailable: event.projectionId !== null,
    candidateEligible: eligible,
    candidateRationale: candidateRationale(event, eligible),
    excludedReason: eligible ? null : 'not_independent_occurrence',
    reviewStatus: event.reviewStatus,
    reviewStatusLabel: REVIEW_STATUS_LABELS[event.reviewStatus],
    revision: event.revision,
    dimensions: buildDimensions(event, reportStatus),
    primaryTags: [
      STATEMENT_ORIGIN_LABELS[event.statementOrigin],
      OCCURRENCE_STATUS_LABELS[event.occurrenceStatus],
      REVIEW_STATUS_LABELS[event.reviewStatus],
      EXTERNAL_REPORT_STATUS_LABELS[reportStatus],
    ],
    duplicateOf: event.duplicateOf,
    duplicateLabel: event.duplicateOf === null ? '未标记重复' : `与 ${event.duplicateOf} 重复`,
    sourceNotes: event.sourceNotes.map((note) => ({ ...note })),
    assignedReviewerId: event.assignedReviewerId,
    nextReviewAt: event.nextReviewAt,
    receipt: receipt === null ? null : compareReceipt(receipt, event, state.businessDate),
  }
}

function buildBundle(state: WorkingState): ReceiptBundleView | null {
  if (!state.receiptsLoaded || state.receiptLoadedAt === null) return null
  const matched = state.receipts.filter((receipt) => receipt.matchStatus === 'matched').length
  return {
    loadedAt: state.receiptLoadedAt,
    revision: state.receiptsRevision,
    matched,
    pendingVerification: state.receipts.length - matched,
    coverageWindow: COVERAGE_WINDOW,
  }
}

function buildOverview(
  session: AuthenticatedSession,
  state: WorkingState,
  requestedStoreId: Id | null,
  requestedBusinessDate: BusinessDate | null,
): S03Overview {
  const canListen = session.capabilities.includes('evidence.listen')
  const canReview = session.capabilities.includes('review')
  const canAppendMetadata = session.capabilities.includes('metadata.append')
  const canLoadReceipts = canReview || session.capabilities.includes('receipt.write')
  const storeMatches = requestedStoreId === null || requestedStoreId === state.storeId
  const dateMatches =
    requestedBusinessDate === null || requestedBusinessDate === state.businessDate
  const availability: S03Overview['availability'] = !storeMatches
    ? 'store_not_s03'
    : !dateMatches
      ? 'date_mismatch'
      : 'available'
  const visible = availability === 'available'
  const allCandidates = state.events.map((event) => buildCandidateView(state, event, canListen))
  const candidates = visible ? allCandidates.filter((candidate) => candidate.candidateEligible) : []
  const excluded = visible
    ? allCandidates.filter((candidate) => !candidate.candidateEligible)
    : []
  const receipts = state.receiptsLoaded
    ? state.receipts.map((receipt) => {
        const event = findEvent(state, receipt.eventId)
        return event === null
          ? null
          : compareReceipt(receipt, event, state.businessDate)
      })
    : null
  const bundle = buildBundle(state)
  const store = useDemoStore
    .getState()
    .seed.stores.find((candidate) => candidate.storeId === state.storeId)
  const categoryCounts: Record<S03CategoryKey, number> = {
    customer_feedback: visible ? allCandidates.length : 0,
    hygiene_check: 0,
    employee_care: 0,
    daily_summary: 0,
    management_huddle: 0,
  }
  return {
    storeId: state.storeId,
    storeName: store?.name.replace('合成·', '') ?? state.storeId,
    businessDate: state.businessDate,
    requestedStoreId,
    requestedBusinessDate,
    availability,
    counts: {
      mainCandidates: candidates.length,
      historicalRetellings: excluded.length,
      backgroundRecords: visible ? state.background.length : 0,
      matchedReceipts: bundle === null ? null : bundle.matched,
      pendingVerification: bundle === null ? null : bundle.pendingVerification,
    },
    receiptsLoaded: state.receiptsLoaded,
    receiptsRevision: state.receiptsRevision,
    receiptBundle: bundle,
    receipts: receipts === null ? null : receipts.filter((item) => item !== null),
    candidates,
    excludedCandidates: excluded,
    background: visible
      ? state.background.map((record) => ({
          oaRecordId: record.oaRecordId,
          summary: record.summary,
          recordedAt: record.recordedAt,
          businessDate: record.businessDate,
          externalReference: record.externalReference,
          outsideBusinessDate: record.businessDate !== state.businessDate,
        }))
      : [],
    categoryCounts,
    permissions: {
      canReview,
      canListenEvidence: canListen,
      canAppendMetadata,
      canLoadReceipts,
      canViewOriginal: canListen,
    },
    viewerMode: canListen ? 'reviewer' : 'projection',
    notes: [
      '两个计数来自独立来源，只说明两边计数不同，不能据此定位具体对象。',
      `下游回执未加载时，只呈现数量差异；加载后逐条显示${PENDING_VERIFICATION_LABEL}。`,
      '员工正在处理当前客诉仍属主候选；历史复述不进入当日主候选但材料完整保留。',
      S03_BOUNDARY_NOTICE,
    ],
  }
}

function defaultLines(event: WorkEvent): WorkLine[] {
  const identityScore =
    event.speakerIdentity === 'confirmed_employee' ? 0.92 : null
  return [
    {
      lineId: 'L1',
      fromMs: 0,
      toMs: 8000,
      text: '顾客：您好，我这边有个情况想反馈一下。',
      isAnchor: false,
      asrScore: 0.81,
      identityScore: null,
      speakerIdentity: 'unknown',
    },
    {
      lineId: 'L2',
      fromMs: 8000,
      toMs: 20000,
      text: '员工：您请说，我在听。',
      isAnchor: false,
      asrScore: 0.88,
      identityScore,
      speakerIdentity: event.speakerIdentity === 'confirmed_employee' ? 'confirmed_employee' : null,
    },
    {
      lineId: 'L3',
      fromMs: 20000,
      toMs: 38000,
      text: `顾客：${event.summary}`,
      isAnchor: true,
      asrScore: 0.84,
      identityScore: null,
      speakerIdentity: 'unknown',
    },
    {
      lineId: 'L4',
      fromMs: 38000,
      toMs: 50000,
      text: '员工：明白，我先把您说的记下来，马上处理。',
      isAnchor: false,
      asrScore: 0.86,
      identityScore,
      speakerIdentity: event.speakerIdentity === 'confirmed_employee' ? 'confirmed_employee' : null,
    },
    {
      lineId: 'L5',
      fromMs: 50000,
      toMs: 64000,
      text: '顾客：好的，麻烦尽快。',
      isAnchor: false,
      asrScore: 0.79,
      identityScore: null,
      speakerIdentity: 'unknown',
    },
    {
      lineId: 'L6',
      fromMs: 64000,
      toMs: 78000,
      text: '员工：已通知当班负责人，预计稍后反馈处理结果。',
      isAnchor: false,
      asrScore: 0.87,
      identityScore,
      speakerIdentity: event.speakerIdentity === 'confirmed_employee' ? 'confirmed_employee' : null,
    },
    {
      lineId: 'L7',
      fromMs: 78000,
      toMs: 90000,
      text: '顾客：行，那我等一下。',
      isAnchor: false,
      asrScore: 0.77,
      identityScore: null,
      speakerIdentity: 'unknown',
    },
  ]
}

function createDefaultTranscript(event: WorkEvent, sequence: number): WorkTranscript {
  return {
    transcriptId: `TR-FEISHU-${event.eventId}-${String(sequence).padStart(2, '0')}`,
    source: 'feishu',
    engineVersion: `feishu-sim-v${sequence}`,
    createdAt: EVIDENCE_CREATED_AT,
    contentHash: `FEISHU-${event.eventId}-${sequence}`,
    parentTranscriptId: null,
    manual: false,
    lines: defaultLines(event),
  }
}

function ensureEvidence(state: WorkingState, event: WorkEvent): WorkEvidence {
  const existing = state.evidence.get(event.eventId)
  if (existing !== undefined) return existing
  const transcript = createDefaultTranscript(event, 1)
  const evidence: WorkEvidence = {
    durationMs: 90000,
    transcripts: [transcript],
    defaultTranscriptId: transcript.transcriptId,
    chosenTranscriptId: null,
    reloadCount: 0,
    anchorLineId: 'L3',
  }
  state.evidence.set(event.eventId, evidence)
  return evidence
}

function findTranscript(evidence: WorkEvidence, transcriptId: Id | null): WorkTranscript | null {
  if (transcriptId === null) return null
  return evidence.transcripts.find((transcript) => transcript.transcriptId === transcriptId) ?? null
}

function transcriptView(
  evidence: WorkEvidence,
  transcript: WorkTranscript,
): TranscriptVersionView {
  const isChosen = evidence.chosenTranscriptId === transcript.transcriptId
  const label = transcript.manual
    ? '人工修订版'
    : transcript.transcriptId === evidence.defaultTranscriptId
      ? '默认展示版（飞书转写）'
      : '历史默认版'
  return {
    transcriptId: transcript.transcriptId,
    source: transcript.source,
    sourceLabel: transcript.source === 'feishu' ? '飞书转写' : transcript.source === 'manual' ? '人工修订' : '私有 ASR',
    label,
    engineVersion: transcript.engineVersion,
    createdAt: transcript.createdAt,
    contentHash: transcript.contentHash,
    parentTranscriptId: transcript.parentTranscriptId,
    lineCount: transcript.lines.length,
    transcriptText: transcript.lines.map((line) => line.text).join('\n'),
    isChosen,
    statusLabel: isChosen
      ? '已选定为确认版'
      : transcript.manual
        ? '人工修订版（未选定）'
        : '待人工确认',
  }
}

function lineView(line: WorkLine): EvidenceLineView {
  return {
    lineId: line.lineId,
    fromMs: line.fromMs,
    toMs: line.toMs,
    text: line.text,
    isAnchor: line.isAnchor,
    asrScore: line.asrScore,
    identityScore: line.identityScore,
    speakerIdentity: line.speakerIdentity,
  }
}

function effectiveChosenTranscript(evidence: WorkEvidence): WorkTranscript | null {
  return findTranscript(evidence, evidence.chosenTranscriptId)
}

function latestManualTranscript(evidence: WorkEvidence): WorkTranscript | null {
  const manuals = evidence.transcripts.filter((transcript) => transcript.manual)
  return manuals.length === 0 ? null : manuals[manuals.length - 1]
}

function scoreViews(event: WorkEvent): EvidenceScoreView[] {
  return [
    {
      key: 'asr',
      label: 'ASR 转写分数',
      valueText: '0.84',
      value: 0.84,
      method: '预置 ASR 样例',
      nullReason: null,
      note: '预置结果，不代表本次实时计算。',
    },
    {
      key: 'identity',
      label: '身份分数',
      valueText: event.speakerIdentity === 'confirmed_employee' ? '0.92' : '未提供',
      value: event.speakerIdentity === 'confirmed_employee' ? 0.92 : null,
      method: '声纹匹配（模拟）',
      nullReason:
        event.speakerIdentity === 'confirmed_employee'
          ? null
          : '声纹未匹配到已登记员工，身份保持未知，不自动当成顾客。',
      note: '分数不是事实，身份未知就不会被写成顾客。',
    },
    {
      key: 'category',
      label: '分类分数',
      valueText: '未提供',
      value: null,
      method: '事件分类（模拟）',
      nullReason: '分类分数本期未提供合成样例，不能据此下结论。',
      note: '缺失会显示原因，不用 0 代替。',
    },
  ]
}

function withdrawalChange(state: WorkingState, eventId: Id): EventChange | null {
  const changes = state.changes.filter(
    (change) => change.eventId === eventId && change.changeType === 'withdrawn',
  )
  return changes.length === 0 ? null : changes[changes.length - 1]
}

function buildDrawer(
  state: WorkingState,
  event: WorkEvent,
  session: AuthenticatedSession,
  ctx: RequestContext,
): EvidenceDrawerView {
  const canListen = session.capabilities.includes('evidence.listen')
  const canReview = session.capabilities.includes('review')
  const evidence = ensureEvidence(state, event)
  const receipt = state.receiptsLoaded ? receiptFor(state, event.eventId) : null
  const chosen = effectiveChosenTranscript(evidence)
  const manual = latestManualTranscript(evidence)
  const defaultTranscript = findTranscript(evidence, evidence.defaultTranscriptId)
  const withdrawn = withdrawalChange(state, event.eventId)
  const audioExpired = ctx.now > AUDIO_RETENTION_UNTIL
  const textExpired = ctx.now > TEXT_RETENTION_UNTIL
  const mode: EvidenceDrawerView['mode'] = canListen ? 'original' : 'projection_only'
  const events = mode === 'original' ? evidence.transcripts : []
  return {
    eventId: event.eventId,
    eventRevision: event.revision,
    reviewStatus: event.reviewStatus,
    reviewStatusLabel: REVIEW_STATUS_LABELS[event.reviewStatus],
    mode,
    summary: canListen ? event.summary : event.projectionId === null ? null : event.summary,
    projectionId: event.projectionId,
    receipt: receipt === null ? null : compareReceipt(receipt, event, state.businessDate),
    durationMs: evidence.durationMs,
    simulatedPlaybackNotice: SIMULATED_PLAYBACK_NOTICE,
    downstreamNotice: DOWNSTREAM_RECEIPT_NOTICE,
    transcripts: events.map((transcript) => transcriptView(evidence, transcript)),
    defaultTranscript: defaultTranscript === null ? null : transcriptView(evidence, defaultTranscript),
    manualTranscript: manual === null ? null : transcriptView(evidence, manual),
    chosenTranscript: chosen === null ? null : transcriptView(evidence, chosen),
    chosenTranscriptId: evidence.chosenTranscriptId,
    lowDivergence: {
      label: '差异较小',
      note: '低分歧不等于已确认：默认展示版与人工确认版仍需人工选定后才能绑定。',
      confirmed: chosen !== null,
    },
    lines:
      mode === 'original'
        ? (chosen?.lines ?? defaultTranscript?.lines ?? []).map(lineView)
        : [],
    anchorLineId: mode === 'original' ? evidence.anchorLineId : null,
    scores: mode === 'original' ? scoreViews(event) : [],
    retention: {
      audioRetentionUntil: AUDIO_RETENTION_UNTIL,
      textRetentionUntil: TEXT_RETENTION_UNTIL,
      audioExpired,
      textExpired,
      note: audioExpired
        ? '音频留存已到期，当前只能查看转写文本。'
        : '音频与文本到期后不可回听或引用；本页只做模拟回放。',
    },
    withdrawal: {
      withdrawn: withdrawn !== null,
      change:
        withdrawn === null
          ? null
          : {
              changeId: withdrawn.changeId,
              changeType: 'withdrawn',
              revision: withdrawn.revision,
              occurredAt: withdrawn.occurredAt,
              reasonCode: withdrawn.reasonCode,
            },
      downstreamEffect:
        withdrawn === null
          ? '撤回后会产生 withdrawn 变更，依赖它的未提交日报确认与旧引用会标失效。'
          : '已产生 withdrawn 变更：依赖此投影的未提交日报确认已失效，旧董事引用标失效。',
    },
    permissions: {
      canReview,
      canListenEvidence: canListen,
      canRevise: canReview,
    },
    legalActions: {
      startReview: canTransition(event.reviewStatus, 'in_review'),
      confirm: canTransition(event.reviewStatus, 'confirmed'),
      reject: canTransition(event.reviewStatus, 'rejected'),
      suspend: canTransition(event.reviewStatus, 'insufficient_evidence'),
      reopen: canTransition(event.reviewStatus, 'reopened'),
      withdraw:
        event.projectionId !== null &&
        (event.reviewStatus === 'confirmed' ||
          event.reviewStatus === 'rejected' ||
          event.reviewStatus === 'insufficient_evidence'),
    },
  }
}

function canTransition(from: ReviewState, to: ReviewState): boolean {
  return validateStructuredEventReviewTransition(from, to).ok
}

function resolveSession(
  ctx: RequestContext,
): { ok: true; session: AuthenticatedSession } | { ok: false; result: ServiceFailureResult } {
  const resolved = demoAppService.session.resolve(ctx)
  if (!resolved.ok) return { ok: false, result: resolved }
  return { ok: true, session: resolved.data }
}

function storeAccessFailure(
  ctx: RequestContext,
  session: AuthenticatedSession,
  storeId: Id,
): ServiceFailureResult | null {
  const decision = evaluateAccess(session, { storeId })
  if (decision.allowed) return null
  return denialFailure(ctx, decision.code)
}

function capabilityFailure(
  ctx: RequestContext,
  session: AuthenticatedSession,
  capability: 'review' | 'evidence.listen' | 'metadata.append' | 'receipt.write',
): ServiceFailureResult | null {
  const decision = evaluateAccess(session, { capability })
  if (decision.allowed) return null
  recordAudit(ctx, `s03.${capability}`, 'denied')
  return denialFailure(ctx, decision.code)
}

function transitionFailure(
  ctx: RequestContext,
  event: WorkEvent,
  action: EventReviewAction,
  currentRevision: number,
): ServiceFailureResult {
  return failure(
    'VALIDATION_ERROR',
    `状态机拒绝：当前「${REVIEW_STATUS_LABELS[event.reviewStatus]}」不能执行「${EVENT_REVIEW_ACTION_LABELS[action]}」；${ILLEGAL_STATE_TRANSITION_CODE}，状态未修改`,
    ctx.requestId,
    {
      fields: ['reviewStatus'],
      currentRevision,
      nextStep: '请先进入复核，再执行确认、驳回或挂起。',
    },
  )
}

export async function loadS03Overview(
  ctx: RequestContext,
  input: { storeId?: Id | null; businessDate?: BusinessDate | null } = {},
): Promise<ServiceResult<S03Overview>> {
  const resolved = resolveSession(ctx)
  if (!resolved.ok) return resolved.result
  const session = resolved.session
  const state = ensureWorking()
  const requestedStoreId = input.storeId ?? null
  const requestedBusinessDate = input.businessDate ?? null
  if (requestedStoreId !== null) {
    const denied = storeAccessFailure(ctx, session, requestedStoreId)
    if (denied !== null) return denied
  } else {
    const denied = storeAccessFailure(ctx, session, state.storeId)
    if (denied !== null) return denied
  }
  return success(
    buildOverview(session, state, requestedStoreId, requestedBusinessDate),
    ctx.requestId,
  )
}

export async function receiveMatchReceipts(
  ctx: RequestContext,
  input: { expectedRevision?: number } = {},
): Promise<ServiceResult<ReceiptLoadResult>> {
  const resolved = resolveSession(ctx)
  if (!resolved.ok) return resolved.result
  const session = resolved.session
  const state = ensureWorking()
  const denied = storeAccessFailure(ctx, session, state.storeId)
  if (denied !== null) return denied
  if (
    !session.capabilities.includes('review') &&
    !session.capabilities.includes('receipt.write')
  ) {
    recordAudit(ctx, 's03.receipts.load', 'denied')
    return denialFailure(ctx, 'FORBIDDEN')
  }
  const expectedRevision = input.expectedRevision ?? ctx.expectedRevision ?? 0
  if (expectedRevision !== state.receiptsRevision) {
    recordAudit(ctx, 's03.receipts.load', 'denied')
    return failure('VERSION_CONFLICT', '回执状态已被更新，请刷新后重试', ctx.requestId, {
      currentRevision: state.receiptsRevision,
    })
  }
  if (!state.receiptsLoaded) {
    state.receiptsLoaded = true
    state.receiptsRevision += 1
    state.receiptLoadedAt = ctx.now
  }
  const views = state.receipts
    .map((receipt) => {
      const event = findEvent(state, receipt.eventId)
      return event === null ? null : compareReceipt(receipt, event, state.businessDate)
    })
    .filter((view): view is ReceiptView => view !== null)
  const matched = views.filter((view) => view.matchStatus === 'matched').length
  const bundle = buildBundle(state)
  if (bundle === null) {
    return failure('DEPENDENCY_MISSING', '下游回执尚未就绪', ctx.requestId)
  }
  recordAudit(ctx, 's03.receipts.load', 'allowed')
  return success(
    {
      receipts: views,
      matched,
      pendingVerification: views.length - matched,
      bundle,
      revision: state.receiptsRevision,
    },
    ctx.requestId,
    state.receiptsRevision,
  )
}

function isRepeatedRequest(event: WorkEvent, ctx: RequestContext, action: EventReviewAction): boolean {
  return event.lastRequestId === ctx.requestId && event.lastAction === action
}

export async function applyEventReviewAction(
  ctx: RequestContext,
  input: {
    eventId: Id
    action: EventReviewAction
    expectedRevision?: number
    transcriptId?: Id
    ownerId?: string
    nextReviewAt?: string
    note?: string
  },
): Promise<ServiceResult<ReviewActionResult>> {
  const resolved = resolveSession(ctx)
  if (!resolved.ok) return resolved.result
  const session = resolved.session
  const state = ensureWorking()
  const event = findEvent(state, input.eventId)
  if (event === null) {
    recordAudit(ctx, 's03.events.review', 'failed')
    return failure('NOT_FOUND', '记录不存在或当前不可查看', ctx.requestId)
  }
  const denied = storeAccessFailure(ctx, session, event.storeId)
  if (denied !== null) return denied
  const forbidden = capabilityFailure(ctx, session, 'review')
  if (forbidden !== null) return forbidden
  if (isRepeatedRequest(event, ctx, input.action)) {
    recordAudit(ctx, 's03.events.review', 'allowed')
    return success(
      {
        eventId: event.eventId,
        action: input.action,
        reviewStatus: event.reviewStatus,
        revision: event.revision,
        change: null,
        invalidatedSnapshots: 0,
        chosenTranscriptId: ensureEvidence(state, event).chosenTranscriptId,
        message: '重复请求已识别，未产生重复发布。',
      },
      ctx.requestId,
      event.revision,
    )
  }
  const expectedRevision = input.expectedRevision ?? ctx.expectedRevision
  const revisionCheck = checkExpectedRevision({
    expectedRevision,
    currentRevision: event.revision,
    requestId: ctx.requestId,
  })
  if (!revisionCheck.ok) {
    recordAudit(ctx, 's03.events.review', 'denied')
    return revisionCheck
  }
  const nextRevision = revisionCheck.data
  const evidence = ensureEvidence(state, event)

  if (input.action === 'select_transcript') {
    const transcript = findTranscript(evidence, input.transcriptId ?? null)
    if (transcript === null) {
      recordAudit(ctx, 's03.events.review', 'failed')
      return failure('VALIDATION_ERROR', '请选择一个当前存在的转写版本', ctx.requestId, {
        fields: ['transcriptId'],
      })
    }
    evidence.chosenTranscriptId = transcript.transcriptId
    event.revision = nextRevision
    event.lastRequestId = ctx.requestId
    event.lastAction = input.action
    recordAudit(ctx, 's03.events.review', 'allowed')
    return success(
      {
        eventId: event.eventId,
        action: input.action,
        reviewStatus: event.reviewStatus,
        revision: nextRevision,
        change: null,
        invalidatedSnapshots: 0,
        chosenTranscriptId: transcript.transcriptId,
        message: '已选定确认版，并与事件版本一起绑定。',
      },
      ctx.requestId,
      nextRevision,
    )
  }

  if (input.action === 'withdraw') {
    if (
      event.reviewStatus !== 'confirmed' &&
      event.reviewStatus !== 'rejected' &&
      event.reviewStatus !== 'insufficient_evidence'
    ) {
      recordAudit(ctx, 's03.events.review', 'denied')
      return transitionFailure(ctx, event, input.action, event.revision)
    }
    const previousProjectionId = event.projectionId
    const sequence = state.changes.filter((change) => change.eventId === event.eventId).length + 1
    const change: EventChange = {
      changeId: `CHG-${event.eventId}-${String(sequence).padStart(2, '0')}`,
      sequence,
      eventId: event.eventId,
      revision: nextRevision,
      changeType: 'withdrawn',
      occurredAt: ctx.now,
      reasonCode: 'withdrawn_by_reviewer',
      projectionId: previousProjectionId,
    }
    state.changes.push(change)
    event.reviewStatus = 'reopened'
    event.projectionId = null
    event.revision = nextRevision
    event.lastRequestId = ctx.requestId
    event.lastAction = input.action
    const snapshots = useDemoStore.getState().confirmedReportSnapshots
    const affected = snapshots.filter(
      (snapshot) =>
        snapshot.valid &&
        (snapshot.sourceIds.includes(event.eventId) ||
          (previousProjectionId !== null && snapshot.sourceIds.includes(previousProjectionId))),
    )
    if (affected.length > 0) {
      const affectedIds = new Set(affected.map((snapshot) => snapshot.confirmationId))
      useDemoStore.getState().setConfirmedReportSnapshots(
        snapshots.map((snapshot) =>
          affectedIds.has(snapshot.confirmationId) ? { ...snapshot, valid: false } : snapshot,
        ),
      )
    }
    recordAudit(ctx, 's03.events.review', 'allowed')
    return success(
      {
        eventId: event.eventId,
        action: input.action,
        reviewStatus: event.reviewStatus,
        revision: nextRevision,
        change: {
          changeId: change.changeId,
          changeType: 'withdrawn',
          revision: change.revision,
          occurredAt: change.occurredAt,
          reasonCode: change.reasonCode,
        },
        invalidatedSnapshots: affected.length,
        chosenTranscriptId: evidence.chosenTranscriptId,
        message: `已撤回已发布投影，产生 withdrawn 变更；${affected.length} 条依赖确认已标失效。`,
      },
      ctx.requestId,
      nextRevision,
    )
  }

  const target: ReviewState | null =
    input.action === 'start_review'
      ? 'in_review'
      : input.action === 'confirm'
        ? 'confirmed'
        : input.action === 'reject'
          ? 'rejected'
          : input.action === 'suspend'
            ? 'insufficient_evidence'
            : input.action === 'reopen'
              ? 'reopened'
              : null
  if (target === null) {
    recordAudit(ctx, 's03.events.review', 'failed')
    return failure('VALIDATION_ERROR', '未知的复核动作', ctx.requestId)
  }
  const transition = validateStructuredEventReviewTransition(event.reviewStatus, target)
  if (!transition.ok) {
    recordAudit(ctx, 's03.events.review', 'denied')
    return transitionFailure(ctx, event, input.action, event.revision)
  }
  if (input.action === 'confirm' && evidence.chosenTranscriptId === null) {
    recordAudit(ctx, 's03.events.review', 'failed')
    return failure(
      'VALIDATION_ERROR',
      '确认前必须选定要绑定的转写版本；默认展示版不等于最终确认版',
      ctx.requestId,
      { fields: ['chosenTranscriptId'], currentRevision: event.revision },
    )
  }
  if (input.action === 'suspend') {
    const ownerId = input.ownerId?.trim() ?? ''
    const nextReviewAt = input.nextReviewAt?.trim() ?? ''
    const missing: string[] = []
    if (ownerId === '') missing.push('ownerId')
    if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/.test(nextReviewAt)) {
      missing.push('nextReviewAt')
    }
    if (missing.length > 0) {
      recordAudit(ctx, 's03.events.review', 'failed')
      return failure(
        'VALIDATION_ERROR',
        '挂起为资料不足必须填写负责人与复查时间，缺失已被拦截',
        ctx.requestId,
        { fields: missing, currentRevision: event.revision },
      )
    }
    event.assignedReviewerId = ownerId
    event.nextReviewAt = nextReviewAt
  }
  event.reviewStatus = target
  event.revision = nextRevision
  event.lastRequestId = ctx.requestId
  event.lastAction = input.action
  recordAudit(ctx, 's03.events.review', 'allowed')
  return success(
    {
      eventId: event.eventId,
      action: input.action,
      reviewStatus: event.reviewStatus,
      revision: nextRevision,
      change: null,
      invalidatedSnapshots: 0,
      chosenTranscriptId: evidence.chosenTranscriptId,
      message: `已执行「${EVENT_REVIEW_ACTION_LABELS[input.action]}」，当前状态「${REVIEW_STATUS_LABELS[event.reviewStatus]}」。`,
    },
    ctx.requestId,
    nextRevision,
  )
}

export async function appendSourceNote(
  ctx: RequestContext,
  input: {
    eventId: Id
    kind: SourceNoteKind
    text?: string
    expectedRevision?: number
  },
): Promise<ServiceResult<{ note: SourceNote; revision: number }>> {
  const resolved = resolveSession(ctx)
  if (!resolved.ok) return resolved.result
  const session = resolved.session
  const state = ensureWorking()
  const event = findEvent(state, input.eventId)
  if (event === null) {
    recordAudit(ctx, 's03.events.metadata', 'failed')
    return failure('NOT_FOUND', '记录不存在或当前不可查看', ctx.requestId)
  }
  const denied = storeAccessFailure(ctx, session, event.storeId)
  if (denied !== null) return denied
  const forbidden = capabilityFailure(ctx, session, 'metadata.append')
  if (forbidden !== null) return forbidden
  const revisionCheck = checkExpectedRevision({
    expectedRevision: input.expectedRevision ?? ctx.expectedRevision,
    currentRevision: event.revision,
    requestId: ctx.requestId,
  })
  if (!revisionCheck.ok) {
    recordAudit(ctx, 's03.events.metadata', 'denied')
    return revisionCheck
  }
  const text =
    input.text?.trim() ||
    (input.kind === 'employee_retelling'
      ? '现场补录：此条为员工转述，不是顾客当前直接陈述。'
      : '现场补录：此条尚未上报，需继续核实上报状态。')
  state.noteSequence += 1
  const note: SourceNote = {
    noteId: `NOTE-${event.eventId}-${String(state.noteSequence).padStart(2, '0')}`,
    kind: input.kind,
    text,
    createdBy: ctx.actorId,
    createdAt: ctx.now,
    revision: revisionCheck.data,
  }
  event.sourceNotes.push(note)
  event.revision = revisionCheck.data
  recordAudit(ctx, 's03.events.metadata', 'allowed')
  return success(
    { note, revision: revisionCheck.data },
    ctx.requestId,
    revisionCheck.data,
  )
}

export async function getEvidenceDrawer(
  ctx: RequestContext,
  input: { eventId: Id; directAccess?: boolean },
): Promise<ServiceResult<EvidenceDrawerView>> {
  const resolved = resolveSession(ctx)
  if (!resolved.ok) return resolved.result
  const session = resolved.session
  const state = ensureWorking()
  const event = findEvent(state, input.eventId)
  if (event === null) {
    recordAudit(ctx, 's03.evidence.drawer', 'failed')
    return failure('NOT_FOUND', '记录不存在或当前不可查看', ctx.requestId)
  }
  const denied = storeAccessFailure(ctx, session, event.storeId)
  if (denied !== null) return denied
  if (input.directAccess === true && !session.capabilities.includes('evidence.listen')) {
    recordAudit(ctx, 's03.evidence.drawer', 'denied')
    return failure('NOT_FOUND', '记录不存在或当前不可查看', ctx.requestId)
  }
  recordAudit(ctx, 's03.evidence.drawer', 'allowed')
  return success(buildDrawer(state, event, session, ctx), ctx.requestId, event.revision)
}

export async function requestEvidenceRange(
  ctx: RequestContext,
  input: {
    eventId: Id
    fromMs: number
    toMs: number
    contextSeconds?: 15 | 30
  },
): Promise<ServiceResult<EvidenceRangeView>> {
  const resolved = resolveSession(ctx)
  if (!resolved.ok) return resolved.result
  const session = resolved.session
  const state = ensureWorking()
  const event = findEvent(state, input.eventId)
  if (event === null) {
    recordAudit(ctx, 's03.evidence.range', 'failed')
    return failure('NOT_FOUND', '记录不存在或当前不可查看', ctx.requestId)
  }
  const denied = storeAccessFailure(ctx, session, event.storeId)
  if (denied !== null) return denied
  const forbidden = capabilityFailure(ctx, session, 'evidence.listen')
  if (forbidden !== null) return forbidden
  const evidence = ensureEvidence(state, event)
  const duration = evidence.durationMs
  if (
    !Number.isInteger(input.fromMs) ||
    !Number.isInteger(input.toMs) ||
    input.fromMs < 0 ||
    input.fromMs >= input.toMs ||
    input.toMs > duration
  ) {
    recordAudit(ctx, 's03.evidence.range', 'failed')
    return failure(
      'VALIDATION_ERROR',
      `回放区间必须满足 0 ≤ fromMs < toMs ≤ ${duration}`,
      ctx.requestId,
      { fields: ['fromMs', 'toMs'] },
    )
  }
  const contextSeconds = input.contextSeconds ?? null
  if (contextSeconds !== null && contextSeconds !== 15 && contextSeconds !== 30) {
    recordAudit(ctx, 's03.evidence.range', 'failed')
    return failure('VALIDATION_ERROR', '上下文只支持 15 秒或 30 秒', ctx.requestId, {
      fields: ['contextSeconds'],
    })
  }
  const padded = contextSeconds === null ? 0 : contextSeconds * 1000
  const rawFrom = input.fromMs - padded
  const rawTo = input.toMs + padded
  const fromMs = Math.max(0, rawFrom)
  const toMs = Math.min(duration, rawTo)
  const chosen = effectiveChosenTranscript(evidence)
  const defaultTranscript = findTranscript(evidence, evidence.defaultTranscriptId)
  const lines = (chosen?.lines ?? defaultTranscript?.lines ?? [])
    .filter((line) => line.fromMs < toMs && line.toMs > fromMs)
    .map(lineView)
  recordAudit(ctx, 's03.evidence.range', 'allowed')
  return success(
    {
      eventId: event.eventId,
      fromMs,
      toMs,
      durationMs: duration,
      contextSeconds,
      clampedFrom: rawFrom < 0,
      clampedTo: rawTo > duration,
      lines,
      requestId: ctx.requestId,
    },
    ctx.requestId,
  )
}

export async function reviseTranscript(
  ctx: RequestContext,
  input: {
    eventId: Id
    text: string
    reason: string
    expectedRevision?: number
  },
): Promise<ServiceResult<ReviseTranscriptResult>> {
  const resolved = resolveSession(ctx)
  if (!resolved.ok) return resolved.result
  const session = resolved.session
  const state = ensureWorking()
  const event = findEvent(state, input.eventId)
  if (event === null) {
    recordAudit(ctx, 's03.evidence.revise', 'failed')
    return failure('NOT_FOUND', '记录不存在或当前不可查看', ctx.requestId)
  }
  const denied = storeAccessFailure(ctx, session, event.storeId)
  if (denied !== null) return denied
  const forbidden = capabilityFailure(ctx, session, 'review')
  if (forbidden !== null) return forbidden
  if (input.text.trim() === '' || input.reason.trim() === '') {
    recordAudit(ctx, 's03.evidence.revise', 'failed')
    return failure('VALIDATION_ERROR', '人工修订必须填写更正文本与原因', ctx.requestId, {
      fields: ['text', 'reason'],
    })
  }
  const revisionCheck = checkExpectedRevision({
    expectedRevision: input.expectedRevision ?? ctx.expectedRevision,
    currentRevision: event.revision,
    requestId: ctx.requestId,
  })
  if (!revisionCheck.ok) {
    recordAudit(ctx, 's03.evidence.revise', 'denied')
    return revisionCheck
  }
  const evidence = ensureEvidence(state, event)
  const parent =
    findTranscript(evidence, evidence.chosenTranscriptId) ??
    findTranscript(evidence, evidence.defaultTranscriptId)
  if (parent === null) {
    recordAudit(ctx, 's03.evidence.revise', 'failed')
    return failure('DEPENDENCY_MISSING', '原始转写版本尚未就绪', ctx.requestId)
  }
  state.evidenceSequence += 1
  const transcriptId = `TR-MANUAL-${event.eventId}-${String(state.evidenceSequence).padStart(2, '0')}`
  const correctedLines = parent.lines.map((line) =>
    line.isAnchor ? { ...line, text: input.text.trim(), speakerIdentity: line.speakerIdentity } : { ...line },
  )
  const manual: WorkTranscript = {
    transcriptId,
    source: 'manual',
    engineVersion: `manual-${String(state.evidenceSequence).padStart(2, '0')}`,
    createdAt: ctx.now,
    contentHash: `MANUAL-${event.eventId}-${state.evidenceSequence}`,
    parentTranscriptId: parent.transcriptId,
    manual: true,
    lines: correctedLines,
  }
  evidence.transcripts.push(manual)
  evidence.chosenTranscriptId = transcriptId
  event.revision = revisionCheck.data
  recordAudit(ctx, 's03.evidence.revise', 'allowed')
  return success(
    {
      eventId: event.eventId,
      transcript: transcriptView(evidence, manual),
      chosenTranscriptId: transcriptId,
      eventRevision: revisionCheck.data,
    },
    ctx.requestId,
    revisionCheck.data,
  )
}

export async function simulateTranscriptReload(
  ctx: RequestContext,
  input: { eventId: Id; expectedRevision?: number },
): Promise<ServiceResult<TranscriptReloadResult>> {
  const resolved = resolveSession(ctx)
  if (!resolved.ok) return resolved.result
  const session = resolved.session
  const state = ensureWorking()
  const event = findEvent(state, input.eventId)
  if (event === null) {
    recordAudit(ctx, 's03.evidence.reload', 'failed')
    return failure('NOT_FOUND', '记录不存在或当前不可查看', ctx.requestId)
  }
  const denied = storeAccessFailure(ctx, session, event.storeId)
  if (denied !== null) return denied
  if (
    !session.capabilities.includes('evidence.listen') &&
    !session.capabilities.includes('review')
  ) {
    recordAudit(ctx, 's03.evidence.reload', 'denied')
    return denialFailure(ctx, 'FORBIDDEN')
  }
  const expectedRevision = input.expectedRevision ?? ctx.expectedRevision
  if (expectedRevision !== undefined && expectedRevision !== event.revision) {
    recordAudit(ctx, 's03.evidence.reload', 'denied')
    return failure('VERSION_CONFLICT', '内容已被更新，请对比未保存内容后重试', ctx.requestId, {
      currentRevision: event.revision,
    })
  }
  const evidence = ensureEvidence(state, event)
  evidence.reloadCount += 1
  const nextDefault = createDefaultTranscript(event, evidence.reloadCount + 1)
  evidence.transcripts.push(nextDefault)
  evidence.defaultTranscriptId = nextDefault.transcriptId
  const chosenPreserved = evidence.chosenTranscriptId !== null
  const defaultView = transcriptView(evidence, nextDefault)
  const chosen = effectiveChosenTranscript(evidence)
  recordAudit(ctx, 's03.evidence.reload', 'allowed')
  return success(
    {
      eventId: event.eventId,
      defaultTranscript: defaultView,
      chosenTranscriptId: evidence.chosenTranscriptId,
      chosenPreserved,
      message: chosenPreserved
        ? `已模拟重新拉取默认版；已确认版 ${chosen?.transcriptId ?? ''} 未被替换。`
        : '已模拟重新拉取默认版；尚未选定确认版。',
    },
    ctx.requestId,
    event.revision,
  )
}

export function buildMeetingsHref(storeId: Id, businessDate: BusinessDate): string {
  const params = new URLSearchParams()
  params.set('storeId', storeId)
  params.set('businessDate', businessDate)
  return `/meetings?${params.toString()}`
}

export function defaultS03Filters(): { storeId: Id; businessDate: BusinessDate } {
  return { storeId: DEFAULT_STORE_ID, businessDate: DEFAULT_BUSINESS_DATE }
}

export function categoryHasRecords(
  category: S03CategoryKey,
  overview: S03Overview | null,
): boolean {
  if (overview === null) return category === 'customer_feedback'
  return overview.categoryCounts[category] > 0
}
