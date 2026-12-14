import type {
  BusinessDate,
  DateTime,
  Id,
  LoungeObservation,
  PrivacyRequest,
  PrivacyRequestType,
  Recording,
  RequestState,
  Sensitivity,
  SkillShare,
} from '../domain'
import { CLOCK_PLUS_31_DAYS, CLOCK_PLUS_8_DAYS, advanceClockDays } from '../seeds'
import { createLoungeScenarioData } from '../seeds/scenario-lounge'
import { createPrivacyScenarioData } from '../seeds/scenario-privacy'
import { createShareScenarioData } from '../seeds/scenario-share'
import { demoAppService, useDemoStore } from '../stores/useDemoStore'
import { denialFailure } from './access'
import type { RequestContext } from './context'
import { failure, success, type ServiceResult } from './results'
import { loadS03Overview, type S03Overview } from './s03-events'
import type { AuthenticatedSession } from './session'
import { ROLE_LABELS, describeStoreScope, evaluateRouteAccess, findShellRoute } from './shell'

export const EVIDENCE_CHAIN_STORE_ID: Id = 'S03'
export const EVIDENCE_CHAIN_BUSINESS_DATE: BusinessDate = '2026-12-03'

export const RETENTION_DAYS = {
  ordinaryAudio: 30,
  sensitiveAudio: 7,
  text: 180,
} as const

export const LOUNGE_MIN_INDEPENDENT_SEGMENTS = 3
export const LOUNGE_MIN_BUSINESS_DAYS = 2

export const LOUNGE_HARD_BOUNDARY =
  '休息室禁录：不建立声纹、不保留或提供休息室原始录音、不生成个人身份或稳定匿名编号、不做排名；只展示通过阈值的聚合群体议题。'

export interface EvidenceGapView {
  readonly missing: string
  readonly reason: string
  readonly reasonKind:
    | 'uncollected'
    | 'pending_review'
    | 'no_permission'
    | 'synthetic_unavailable'
  readonly owner: string
  readonly workaround: string
}

export interface RetentionRuleView {
  readonly key: 'ordinary_audio' | 'sensitive_audio' | 'text'
  readonly label: string
  readonly days: number
  readonly daysLabel: string
  readonly basis: string
  readonly note: string
}

export interface RetentionAssetView {
  readonly key: 'sensitive' | 'ordinary'
  readonly label: string
  readonly assetRef: string
  readonly sensitivityLabel: string
  readonly occurredAt: DateTime
  readonly audioRetentionUntil: DateTime
  readonly textRetentionUntil: DateTime
  readonly audioDays: number
  readonly textDays: number
  readonly audioExpired: boolean
  readonly textExpired: boolean
  readonly note: string
}

export type RetentionAvailability = 'available' | 'expired'

export interface RetentionCheckpointRowView {
  readonly key: string
  readonly label: string
  readonly state: RetentionAvailability
}

export interface RetentionCheckpointView {
  readonly checkpointId: string
  readonly at: DateTime
  readonly label: string
  readonly note: string
  readonly rows: readonly RetentionCheckpointRowView[]
}

export interface RetentionSectionView {
  readonly rules: readonly RetentionRuleView[]
  readonly assets: readonly RetentionAssetView[]
  readonly assetsNote: string | null
  readonly checkpoints: readonly RetentionCheckpointView[]
  readonly fromOccurrenceNote: string
  readonly noRenewalNote: string
  readonly computedNote: string
}

export type CascadeTone = 'invalid' | 'recheck' | 'prompt' | 'unchanged'

export interface CascadeRowView {
  readonly key: string
  readonly label: string
  readonly before: string
  readonly after: string
  readonly tone: CascadeTone
  readonly note: string
}

export interface WithdrawalSectionView {
  readonly available: boolean
  readonly eventId: Id | null
  readonly summaryLabel: string | null
  readonly beforeLabel: string
  readonly afterLabel: string
  readonly rows: readonly CascadeRowView[]
  readonly triggerNote: string
  readonly linkHref: string
  readonly gateNote: string | null
}

export interface PrivacyRecordView {
  readonly key: 'sensitive' | 'ordinary'
  readonly label: string
  readonly assetRef: string
  readonly sensitivityLabel: string
  readonly occurredAt: DateTime
  readonly audioRetentionUntil: DateTime
  readonly textRetentionUntil: DateTime
  readonly audioExpired: boolean
  readonly textExpired: boolean
  readonly note: string
}

export interface PrivacyRequestItemView {
  readonly requestId: Id
  readonly typeLabel: string
  readonly stateLabel: string
  readonly resourceLabel: string
  readonly reason: string
  readonly reviewedByLabel: string | null
  readonly decisionReason: string | null
  readonly holdReason: string | null
  readonly reviewDueAt: DateTime | null
  readonly simulatedOnly: boolean
  readonly verificationLabel: string | null
}

export interface PrivacyResignedProfileView {
  readonly profileRef: string
  readonly consentLabel: string
  readonly activeLabel: string
  readonly purgeDueAt: DateTime | null
  readonly applicableLabel: string
  readonly note: string
}

export interface PrivacyLegalHoldView {
  readonly requestId: Id
  readonly stateLabel: string
  readonly holdReason: string
  readonly approvedByLabel: string | null
  readonly reviewDueAt: DateTime | null
  readonly simulatedOnly: boolean
  readonly verificationLabel: string
  readonly note: string
}

export interface PrivacySectionView {
  readonly available: boolean
  readonly gateNote: string | null
  readonly records: readonly PrivacyRecordView[]
  readonly resignedProfile: PrivacyResignedProfileView | null
  readonly requests: readonly PrivacyRequestItemView[]
  readonly legalHold: PrivacyLegalHoldView | null
  readonly notes: readonly string[]
}

export interface SharingLibraryView {
  readonly libraryId: Id
  readonly name: string
  readonly ownerRoleLabel: string
  readonly delegatedCount: number
  readonly isolationNote: string
}

export interface SharingEventView {
  readonly shareId: Id
  readonly fromLabel: string
  readonly toLabel: string
  readonly skillLabel: string
  readonly state: SkillShare['state']
  readonly stateLabel: string
  readonly note: string
}

export interface SharingSectionView {
  readonly libraries: readonly SharingLibraryView[]
  readonly events: readonly SharingEventView[]
  readonly acceptanceRule: string
  readonly fewShotBlocked: {
    readonly expectedErrorLabel: string
    readonly note: string
  }
  readonly revoke: {
    readonly note: string
  }
  readonly exportBoundary: {
    readonly allowed: string
    readonly closed: string
    readonly note: string
  }
  readonly notes: readonly string[]
}

export interface GovernanceSearchHitView {
  readonly eventId: Id
  readonly summary: string | null
  readonly summaryMode: 'original' | 'projection' | 'unavailable'
  readonly reviewStatusLabel: string
  readonly hasProjection: boolean
  readonly linkHref: string
}

export interface GovernanceSearchView {
  readonly keyword: string
  readonly scannedCount: number
  readonly totalMatched: number
  readonly hits: readonly GovernanceSearchHitView[]
  readonly sourceGap: EvidenceGapView | null
  readonly note: string
}

export interface EvidenceGovernanceView {
  readonly clock: DateTime
  readonly roleLabels: readonly string[]
  readonly storeScopeLabel: string
  readonly storeDataVisible: boolean
  readonly canListenEvidence: boolean
  readonly search: GovernanceSearchView
  readonly retention: RetentionSectionView
  readonly withdrawal: WithdrawalSectionView
  readonly privacy: PrivacySectionView
  readonly sharing: SharingSectionView
  readonly gaps: readonly EvidenceGapView[]
  readonly boundaryNotes: readonly string[]
  readonly exits: {
    readonly homeHref: string
    readonly eventsHref: string
    readonly loungeHref: string
  }
}

export interface LoungeThresholdCheckView {
  readonly key: 'segments' | 'business_days' | 'deidentification'
  readonly label: string
  readonly required: string
  readonly actual: string
  readonly passed: boolean
  readonly note: string
}

export interface LoungeShareView {
  readonly numerator: number
  readonly denominator: number
  readonly fractionLabel: string
  readonly percentageLabel: string
}

export interface LoungeObservationCardView {
  readonly observationId: Id
  readonly storeId: Id
  readonly storeLabel: string
  readonly topicLabel: string
  readonly windowLabel: string
  readonly segmentCount: number
  readonly businessDayCount: number
  readonly classifiedCount: number
  readonly unknownCount: number
  readonly breakdown: {
    readonly positive: number
    readonly neutral: number
    readonly negative: number
  }
  readonly share: LoungeShareView | null
  readonly sufficient: boolean
  readonly statusLabel: string
  readonly reason: string
  readonly sampleNote: string | null
  readonly thresholdChecks: readonly LoungeThresholdCheckView[]
  readonly projectionLabel: string
  readonly privacy: {
    readonly containsNames: false
    readonly containsStableAnonymousIds: false
    readonly containsRanking: false
  }
}

export interface LoungeThresholdView {
  readonly minIndependentSegments: number
  readonly minBusinessDays: number
  readonly requiresDeidentification: boolean
  readonly segmentsLabel: string
  readonly businessDaysLabel: string
  readonly deidentificationLabel: string
  readonly passNote: string
  readonly splitSegmentNote: string
}

export interface LoungeOverviewView {
  readonly clock: DateTime
  readonly roleLabels: readonly string[]
  readonly storeScopeLabel: string
  readonly canReview: boolean
  readonly hardBoundary: string
  readonly threshold: LoungeThresholdView
  readonly observations: readonly LoungeObservationCardView[]
  readonly orderingNote: string
  readonly privacyStatements: readonly string[]
  readonly notes: readonly string[]
  readonly gaps: readonly EvidenceGapView[]
  readonly exits: {
    readonly homeHref: string
    readonly eventsHref: string
    readonly evidenceHref: string
  }
}

const SENSITIVITY_LABELS: Readonly<Record<Sensitivity, string>> = {
  L1: '普通（L1）',
  L2: '内部（L2）',
  'L3-A': '敏感（L3-A）',
  'L3-B': '高敏（L3-B）',
}

const PRIVACY_REQUEST_TYPE_LABELS: Readonly<Record<PrivacyRequestType, string>> = {
  correction: '更正请求',
  consent_withdrawal: '撤回同意',
  deletion: '删除请求',
  legal_hold_review: '法务保全复核',
}

const PRIVACY_REQUEST_STATE_LABELS: Readonly<Record<RequestState, string>> = {
  requested: '已请求',
  verifying: '核验中',
  approved: '已批准',
  rejected: '已拒绝',
  processed: '已处理',
}

const SHARE_STATE_LABELS: Readonly<Record<SkillShare['state'], string>> = {
  offered: '待回应',
  accepted: '已接受',
  declined: '已拒绝',
  revoked: '已撤销',
}

const USER_ROLE_LABELS: Readonly<Record<string, string>> = {
  'U-FOUNDER': '老板',
  'U-PART-A': '合伙人 A',
  'U-PART-B': '合伙人 B',
  'U-KNOWLEDGE': '知识运营',
  'U-HRD': 'HRD',
  'U-ADMIN': '系统管理员',
  'U-COMP-APPROVER': '授权审批人',
}

const RETENTION_RULES: readonly RetentionRuleView[] = [
  {
    key: 'ordinary_audio',
    label: '普通原声',
    days: RETENTION_DAYS.ordinaryAudio,
    daysLabel: `${RETENTION_DAYS.ordinaryAudio} 天`,
    basis: '从发生时起算',
    note: '普通原声 30 天后不可回听，也不可被新结论引用。',
  },
  {
    key: 'sensitive_audio',
    label: '敏感原声',
    days: RETENTION_DAYS.sensitiveAudio,
    daysLabel: `${RETENTION_DAYS.sensitiveAudio} 天`,
    basis: '从发生时起算',
    note: '敏感原声 7 天后不可回听；与文本留存分开计时。',
  },
  {
    key: 'text',
    label: '文本／结构化',
    days: RETENTION_DAYS.text,
    daysLabel: `${RETENTION_DAYS.text} 天`,
    basis: '从发生时起算',
    note: '转写与结构化文本 180 天后不可引用；音频到期不影响文本各自计时。',
  },
]

const WITHDRAWAL_ROWS: readonly CascadeRowView[] = [
  {
    key: 'projection',
    label: '已发布证据投影',
    before: '有效（已确认）',
    after: '已撤回，产生 withdrawn 变更',
    tone: 'invalid',
    note: '旧投影不再作为结论依据，证据抽屉保留撤回变更记录。',
  },
  {
    key: 'director',
    label: '董事回答引用',
    before: '引用有效',
    after: '引用失效',
    tone: 'invalid',
    note: '旧回答原句保留，但依赖此投影的引用标“引用失效”。',
  },
  {
    key: 'talent',
    label: '人才复核依据',
    before: '参与当前复核结论',
    after: '转重审',
    tone: 'recheck',
    note: '人才结论需按可用证据重新复核，不自动下调，也不自动改判。',
  },
  {
    key: 'daily_unsubmitted',
    label: '未提交日报确认',
    before: '已绑定确认',
    after: '确认失效',
    tone: 'invalid',
    note: '需重新确认后才能提交；未提交内容不会被静默改写。',
  },
  {
    key: 'daily_submitted',
    label: '已提交日报（OA 快照）',
    before: 'OA 旧快照有效',
    after: '仅提示更正，OA 旧快照不变',
    tone: 'prompt',
    note: '已发生的外部快照不由本系统回写，只能发起更正提示。',
  },
]

const GOVERNANCE_BOUNDARY_NOTES: readonly string[] = [
  '本页只展示治理规则与预置结果，不执行真实删除、真实保全或真实外发。',
  '撤回动作要在 S03 证据抽屉中执行；这里的撤回前后对比是预置连锁影响。',
  '导出边界：仅授权脱敏摘要可导出；音频、人才结论与逐字稿导出本期关闭。',
]

const GOVERNANCE_GAPS: readonly EvidenceGapView[] = [
  {
    missing: '休息室原始录音与个人声纹',
    reason: '休息室禁录是产品硬边界，不是可由角色开通的权限；不建立声纹、不保留原始录音。',
    reasonKind: 'no_permission',
    owner: '产品与合规（硬边界）',
    workaround: '查看 P-LOUNGE 中通过阈值的聚合群体议题卡。',
  },
  {
    missing: '真实留存执行与合规结论',
    reason: '原型只展示规则与模拟检查点，未连接真实存储、法务保全或合规执行。',
    reasonKind: 'synthetic_unavailable',
    owner: '平台工程与合规',
    workaround: '推进模拟时钟到 +8／+31 天，查看预置到期结果。',
  },
  {
    missing: 'legal_hold 的生产级结果',
    reason: '原型只模拟“标记受限并进入复核”，不代表真实法务保全已生效或合规已通过。',
    reasonKind: 'synthetic_unavailable',
    owner: '法务与合规',
    workaround: '把卡片当作流程示意，结论统一标注“待生产核验”。',
  },
]

const LOUNGE_PRIVACY_STATEMENTS: readonly string[] = [
  '不显示姓名、员工号或可回溯到个人的字段。',
  '不生成稳定匿名编号（如 A1、B2）；同一人跨议题不可串联。',
  '不生成个人或门店排名；卡片按门店编号展示，不按负向数量排序。',
  '不建立声纹、不做声纹比对、不提供休息室原始录音。',
  '管理者不能从群体议题跳到原始音频；总部专项原件调取须走 P-EVIDENCE 授权流程。',
]

const LOUNGE_THRESHOLD: LoungeThresholdView = {
  minIndependentSegments: LOUNGE_MIN_INDEPENDENT_SEGMENTS,
  minBusinessDays: LOUNGE_MIN_BUSINESS_DAYS,
  requiresDeidentification: true,
  segmentsLabel: `≥${LOUNGE_MIN_INDEPENDENT_SEGMENTS} 个独立片段`,
  businessDaysLabel: `覆盖 ≥${LOUNGE_MIN_BUSINESS_DAYS} 个业务日`,
  deidentificationLabel: '通过去识别审核',
  passNote: '达到门槛只代表可以形成群体观察，不等于绝对匿名保证。',
  splitSegmentNote: '同一录音切三段只计 1 个独立样本，不能凑成 3 个样本。',
}

function storeLabel(storeId: Id): string {
  const store = useDemoStore
    .getState()
    .seed.stores.find((candidate) => candidate.storeId === storeId)
  return store === undefined ? storeId : store.name.replace('合成·', '')
}

function scopeLabel(session: AuthenticatedSession): string {
  return describeStoreScope(session.principal, useDemoStore.getState().seed.stores)
}

function roleLabelsOf(session: AuthenticatedSession): string[] {
  return [...new Set(session.roles.map((role) => ROLE_LABELS[role]))]
}

function isExpired(now: DateTime, until: DateTime): boolean {
  return Date.parse(now) >= Date.parse(until)
}

function isSensitive(recording: Recording): boolean {
  return recording.sensitivity === 'L3-A' || recording.sensitivity === 'L3-B'
}

function maskedRecordingRef(recording: Recording, canListen: boolean): string {
  if (canListen) return recording.recordingId
  return isSensitive(recording) ? '敏感原声 · 编号已遮蔽' : '普通原声 · 编号已遮蔽'
}

function retentionAsset(
  recording: Recording,
  now: DateTime,
  canListen: boolean,
): RetentionAssetView {
  const audioDays = isSensitive(recording) ? RETENTION_DAYS.sensitiveAudio : RETENTION_DAYS.ordinaryAudio
  const audioRetentionUntil = advanceClockDays(recording.occurredAt, audioDays)
  const textRetentionUntil = advanceClockDays(recording.occurredAt, RETENTION_DAYS.text)
  return {
    key: isSensitive(recording) ? 'sensitive' : 'ordinary',
    label: isSensitive(recording) ? '敏感原声' : '普通原声',
    assetRef: maskedRecordingRef(recording, canListen),
    sensitivityLabel: SENSITIVITY_LABELS[recording.sensitivity],
    occurredAt: recording.occurredAt,
    audioRetentionUntil,
    textRetentionUntil,
    audioDays,
    textDays: RETENTION_DAYS.text,
    audioExpired: isExpired(now, audioRetentionUntil),
    textExpired: isExpired(now, textRetentionUntil),
    note: isSensitive(recording)
      ? '敏感原声按 7 天计时；文本按 180 天计时，两者各自到期。'
      : '普通原声按 30 天计时；文本按 180 天计时，两者各自到期。',
  }
}

function availability(now: DateTime, until: DateTime): RetentionAvailability {
  return isExpired(now, until) ? 'expired' : 'available'
}

function checkpointView(
  checkpointId: string,
  at: DateTime,
  label: string,
  note: string,
  sensitive: RetentionAssetView,
  ordinary: RetentionAssetView,
): RetentionCheckpointView {
  return {
    checkpointId,
    at,
    label,
    note,
    rows: [
      {
        key: 'sensitive_audio',
        label: '敏感原声',
        state: availability(at, sensitive.audioRetentionUntil),
      },
      {
        key: 'ordinary_audio',
        label: '普通原声',
        state: availability(at, ordinary.audioRetentionUntil),
      },
      {
        key: 'sensitive_text',
        label: '敏感文本',
        state: availability(at, sensitive.textRetentionUntil),
      },
      {
        key: 'ordinary_text',
        label: '普通文本',
        state: availability(at, ordinary.textRetentionUntil),
      },
    ],
  }
}

function buildRetention(
  now: DateTime,
  canListen: boolean,
  visible: boolean,
): RetentionSectionView {
  if (!visible) {
    return {
      rules: RETENTION_RULES,
      assets: [],
      assetsNote: '当前身份门店范围不含 S03，不返回该门店录音的到期时间。',
      checkpoints: [],
      fromOccurrenceNote: '三条留存规则都从“发生时”起算，不从入库或复核时起算。',
      noRenewalNote: '到期不能靠重拉续期：重拉、切分段或重新运行都不会延长留存。',
      computedNote: '到期时间按发生时间重新计算，不使用预置的到期字段。',
    }
  }
  const privacyData = createPrivacyScenarioData()
  const sensitive = retentionAsset(privacyData.sensitiveRecording, now, canListen)
  const ordinary = retentionAsset(privacyData.ordinaryRecording, now, canListen)
  return {
    rules: RETENTION_RULES,
    assets: [sensitive, ordinary],
    assetsNote: null,
    checkpoints: [
      checkpointView(
        'retention-now',
        now,
        '当前模拟时钟',
        '按当前时钟检查：音频与文本各自对照留存规则。',
        sensitive,
        ordinary,
      ),
      checkpointView(
        'retention-plus-8',
        CLOCK_PLUS_8_DAYS,
        '+8 天检查点',
        '敏感原声已到期不可用；普通原声与文本仍按各自留存期判断。',
        sensitive,
        ordinary,
      ),
      checkpointView(
        'retention-plus-31',
        CLOCK_PLUS_31_DAYS,
        '+31 天检查点',
        '普通原声也已到期；推进时钟不会自动产生新的合规事实。',
        sensitive,
        ordinary,
      ),
    ],
    fromOccurrenceNote: '三条留存规则都从“发生时”起算，不从入库或复核时起算。',
    noRenewalNote: '到期不能靠重拉续期：重拉、切分段或重新运行都不会延长留存。',
    computedNote: '到期时间按发生时间重新计算，不使用预置的到期字段。',
  }
}

function buildWithdrawal(visible: boolean, linkHref: string): WithdrawalSectionView {
  return {
    available: visible,
    eventId: visible ? 'E-S03-02' : null,
    summaryLabel: visible ? '预置顾客反馈投影（E-S03-02）' : null,
    beforeLabel: '撤回前',
    afterLabel: '撤回后',
    rows: WITHDRAWAL_ROWS,
    triggerNote:
      '一次撤回会在依赖链上同时留下四类影响：引用失效、人才重审、未提交确认失效、已提交只提示更正。',
    linkHref,
    gateNote: visible ? null : '当前身份门店范围不含 S03，不展示该门店的证据撤回样例。',
  }
}

function privacyResourceLabel(resourceId: Id, canListen: boolean): string {
  if (canListen) return resourceId
  if (resourceId.startsWith('VP-')) return '离职声纹模板（编号已遮蔽）'
  if (resourceId === 'REC-S03-SENSITIVE') return '敏感原声（编号已遮蔽）'
  if (resourceId === 'REC-S03-ORDINARY') return '普通原声（编号已遮蔽）'
  return '资源编号已遮蔽'
}

function reviewerLabel(userId: Id | null): string | null {
  if (userId === null) return null
  return USER_ROLE_LABELS[userId] ?? '已复核'
}

function toPrivacyRequestView(
  request: PrivacyRequest,
  canListen: boolean,
): PrivacyRequestItemView {
  return {
    requestId: request.requestId,
    typeLabel: PRIVACY_REQUEST_TYPE_LABELS[request.requestType],
    stateLabel: PRIVACY_REQUEST_STATE_LABELS[request.state],
    resourceLabel: request.resourceIds
      .map((resourceId) => privacyResourceLabel(resourceId, canListen))
      .join('、'),
    reason: request.reason,
    reviewedByLabel: reviewerLabel(request.reviewedBy),
    decisionReason: request.decisionReason,
    holdReason: request.holdReason,
    reviewDueAt: request.reviewDueAt,
    simulatedOnly: request.requestType === 'legal_hold_review',
    verificationLabel:
      request.requestType === 'legal_hold_review' ? '待生产核验' : null,
  }
}

function buildPrivacy(
  now: DateTime,
  canListen: boolean,
  visible: boolean,
): PrivacySectionView {
  const data = createPrivacyScenarioData()
  if (!visible) {
    return {
      available: false,
      gateNote: '当前身份门店范围不含 S03，不返回该门店的隐私样例与请求状态。',
      records: [],
      resignedProfile: null,
      requests: [],
      legalHold: null,
      notes: data.notes,
    }
  }
  const sensitive = retentionAsset(data.sensitiveRecording, now, canListen)
  const ordinary = retentionAsset(data.ordinaryRecording, now, canListen)
  const records: PrivacyRecordView[] = [sensitive, ordinary].map((asset) => ({
    key: asset.key,
    label: asset.label,
    assetRef: asset.assetRef,
    sensitivityLabel: asset.sensitivityLabel,
    occurredAt: asset.occurredAt,
    audioRetentionUntil: asset.audioRetentionUntil,
    textRetentionUntil: asset.textRetentionUntil,
    audioExpired: asset.audioExpired,
    textExpired: asset.textExpired,
    note: asset.note,
  }))
  const resigned = data.resignedProfile
  const legalHoldRequest =
    data.requests.find((request) => request.requestType === 'legal_hold_review') ?? null
  return {
    available: true,
    gateNote: null,
    records,
    resignedProfile: {
      profileRef: '离职员工声纹模板（编号已遮蔽）',
      consentLabel: resigned.consent === 'withdrawn' ? '已撤回同意' : resigned.consent,
      activeLabel: resigned.active ? '模板仍启用' : '模板已停用',
      purgeDueAt: resigned.purgeDueAt,
      applicableLabel: resigned.applicableLocations.includes('front_desk')
        ? '前台点位'
        : '适用点位已停用',
      note: '离职立即停模板，+7 天只模拟清除；不声称真实存储已经删除。',
    },
    requests: data.requests.map((request) => toPrivacyRequestView(request, canListen)),
    legalHold:
      legalHoldRequest === null
        ? null
        : {
            requestId: legalHoldRequest.requestId,
            stateLabel: PRIVACY_REQUEST_STATE_LABELS[legalHoldRequest.state],
            holdReason:
              legalHoldRequest.holdReason ?? '模拟受限：仅标记受限并进入复核。',
            approvedByLabel: reviewerLabel(legalHoldRequest.holdApprovedBy),
            reviewDueAt: legalHoldRequest.reviewDueAt,
            simulatedOnly: true,
            verificationLabel: '待生产核验',
            note: '原型只模拟“标记受限并进入复核”，不自称合规已通过。',
          },
    notes: data.notes,
  }
}

function skillLabel(skillVersionId: Id): string {
  if (skillVersionId.startsWith('SKILL-DIRECTOR@')) {
    return `董事方法 ${skillVersionId.slice('SKILL-DIRECTOR@'.length)}`
  }
  if (skillVersionId.startsWith('SKILL-MEETING@')) {
    return `会议方法 ${skillVersionId.slice('SKILL-MEETING@'.length)}`
  }
  return skillVersionId
}

function shareNote(state: SkillShare['state']): string {
  switch (state) {
    case 'accepted':
      return '接受 v1 与接受 v2 是两次独立接受；共享不会自动升级版本。'
    case 'declined':
      return '已拒绝，未产生可用共享。'
    case 'revoked':
      return '撤销只阻止新的调用；旧会话仍受源权限约束，不扩大权限。'
    default:
      return '等待被共享方回应。'
  }
}

function buildSharing(): SharingSectionView {
  const data = createShareScenarioData()
  return {
    libraries: data.libraries.map((library) => ({
      libraryId: library.libraryId,
      name: library.name,
      ownerRoleLabel: USER_ROLE_LABELS[library.ownerUserId] ?? '其他身份',
      delegatedCount: library.delegatedUserIds.length,
      isolationNote:
        library.delegatedUserIds.length === 0
          ? '未委托他人；其他合伙人无法从共享包读取本库正文。'
          : `仅委托 ${library.delegatedUserIds.length} 个身份；共享包不携带本库正文。`,
    })),
    events: data.shares.map((share) => ({
      shareId: share.shareId,
      fromLabel: USER_ROLE_LABELS[share.fromUserId] ?? '其他身份',
      toLabel: USER_ROLE_LABELS[share.toUserId] ?? '其他身份',
      skillLabel: skillLabel(share.skillVersionId),
      state: share.state,
      stateLabel: SHARE_STATE_LABELS[share.state],
      note: shareNote(share.state),
    })),
    acceptanceRule: '接受 v1 不会自动接受 v2；每个版本都需要独立的接受动作。',
    fewShotBlocked: {
      expectedErrorLabel: data.fewShotBlocked.expectedError,
      note: '共享包中含无权访问的私库 few-shot 时，整个调用被阻断，不降级泄露。',
    },
    revoke: {
      note: data.revoke.oldSessionNote,
    },
    exportBoundary: {
      allowed: '授权脱敏摘要',
      closed: '音频、人才结论与逐字稿导出',
      note: '导出只走脱敏摘要；音频、人才与逐字稿导出本期关闭。',
    },
    notes: data.notes,
  }
}

function buildSearchHit(candidate: S03Overview['candidates'][number], href: string): GovernanceSearchHitView {
  return {
    eventId: candidate.eventId,
    summary: candidate.summary,
    summaryMode: candidate.summaryMode,
    reviewStatusLabel: candidate.reviewStatusLabel,
    hasProjection: candidate.projectionAvailable,
    linkHref: href,
  }
}

function emptySearch(
  keyword: string,
  sourceGap: EvidenceGapView,
  note: string,
): GovernanceSearchView {
  return {
    keyword,
    scannedCount: 0,
    totalMatched: 0,
    hits: [],
    sourceGap,
    note,
  }
}

function buildSearch(overview: S03Overview, keyword: string, href: string): GovernanceSearchView {
  const normalized = keyword.trim().toLowerCase()
  const matched =
    normalized === ''
      ? overview.candidates
      : overview.candidates.filter((candidate) => {
          if (candidate.eventId.toLowerCase().includes(normalized)) return true
          if (candidate.summary?.toLowerCase().includes(normalized) === true) return true
          return candidate.reviewStatusLabel.toLowerCase().includes(normalized)
        })
  return {
    keyword,
    scannedCount: overview.candidates.length,
    totalMatched: matched.length,
    hits: matched.slice(0, 6).map((candidate) => buildSearchHit(candidate, href)),
    sourceGap: null,
    note:
      normalized === ''
        ? '未输入关键词：展示 S03 当前主候选前 6 条；输入事件号或摘要关键词可缩小范围。'
        : '检索只在当前授权门店 S03、业务日 2026-12-03 的当前主候选内进行；历史转述与 OA 背景单独保留。',
  }
}

function hasSplitSegments(observation: LoungeObservation, segmentCount: number): boolean {
  const segmentTotal =
    observation.positiveCount +
    observation.neutralCount +
    observation.negativeCount +
    observation.unknownCount
  return segmentTotal > segmentCount
}

function buildLoungeThresholdChecks(
  observation: LoungeObservation,
  segmentCount: number,
  businessDayCount: number,
  deidentificationPassed: boolean,
): LoungeThresholdCheckView[] {
  const splitNote = hasSplitSegments(observation, segmentCount)
    ? LOUNGE_THRESHOLD.splitSegmentNote
    : ''
  return [
    {
      key: 'segments',
      label: '独立片段',
      required: LOUNGE_THRESHOLD.segmentsLabel,
      actual: `${segmentCount} 个独立录音`,
      passed: segmentCount >= LOUNGE_MIN_INDEPENDENT_SEGMENTS,
      note: splitNote,
    },
    {
      key: 'business_days',
      label: '业务日覆盖',
      required: LOUNGE_THRESHOLD.businessDaysLabel,
      actual: `${businessDayCount} 个业务日`,
      passed: businessDayCount >= LOUNGE_MIN_BUSINESS_DAYS,
      note: '同一业务日内的多条片段只覆盖 1 个业务日。',
    },
    {
      key: 'deidentification',
      label: '去识别审核',
      required: LOUNGE_THRESHOLD.deidentificationLabel,
      actual: deidentificationPassed ? '已通过（群体投影已审）' : '尚无已审投影',
      passed: deidentificationPassed,
      note: '审核对象是聚合投影，不是个人录音。',
    },
  ]
}

function loungeInsufficientReason(
  segmentCount: number,
  businessDayCount: number,
): string {
  if (segmentCount < LOUNGE_MIN_INDEPENDENT_SEGMENTS && businessDayCount < LOUNGE_MIN_BUSINESS_DAYS) {
    return '独立片段未达 3 个，且只覆盖 1 个业务日；样本不足，不展示百分比。'
  }
  if (segmentCount < LOUNGE_MIN_INDEPENDENT_SEGMENTS) {
    return '独立片段未达 3 个门槛；样本不足，不展示百分比。'
  }
  if (businessDayCount < LOUNGE_MIN_BUSINESS_DAYS) {
    return '独立片段达到 3 个，但只覆盖 1 个业务日；样本不足，不展示百分比。'
  }
  return '去识别审核尚未通过；样本不足，不展示百分比。'
}

function buildLoungeObservation(observation: LoungeObservation): LoungeObservationCardView {
  const segmentCount = observation.independentRecordingIds.length
  const businessDayCount = observation.businessDates.length
  const classifiedCount =
    observation.positiveCount + observation.neutralCount + observation.negativeCount
  const deidentificationPassed = observation.reviewedProjectionId !== null
  const thresholdChecks = buildLoungeThresholdChecks(
    observation,
    segmentCount,
    businessDayCount,
    deidentificationPassed,
  )
  const sufficient = observation.sufficient && thresholdChecks.every((check) => check.passed)
  const share: LoungeShareView | null =
    sufficient && classifiedCount > 0
      ? {
          numerator: observation.negativeCount,
          denominator: classifiedCount,
          fractionLabel: `负向 ${observation.negativeCount} / 已分类 ${classifiedCount}`,
          percentageLabel: `${((observation.negativeCount / classifiedCount) * 100).toFixed(1)}%`,
        }
      : null
  return {
    observationId: observation.observationId,
    storeId: observation.storeId,
    storeLabel: storeLabel(observation.storeId),
    topicLabel: observation.topicLabel,
    windowLabel: `${observation.windowStart} 至 ${observation.windowEnd}`,
    segmentCount,
    businessDayCount,
    classifiedCount,
    unknownCount: observation.unknownCount,
    breakdown: {
      positive: observation.positiveCount,
      neutral: observation.neutralCount,
      negative: observation.negativeCount,
    },
    share,
    sufficient,
    statusLabel: sufficient ? '达到门槛' : '样本不足',
    reason: sufficient
      ? '满足 ≥3 独立片段、覆盖 2 个业务日且通过去识别审核；展示比例、分子分母与未知量。'
      : loungeInsufficientReason(segmentCount, businessDayCount),
    sampleNote: hasSplitSegments(observation, segmentCount)
      ? LOUNGE_THRESHOLD.splitSegmentNote
      : null,
    thresholdChecks,
    projectionLabel: deidentificationPassed
      ? '群体投影已通过去识别审核'
      : '尚无已审群体投影',
    privacy: {
      containsNames: false,
      containsStableAnonymousIds: false,
      containsRanking: false,
    },
  }
}

function loungeNotes(observations: readonly LoungeObservationCardView[]): string[] {
  const notes = ['同一录音切三段不增加独立样本；群体观察无个人字段。']
  for (const observation of observations) {
    notes.push(
      `${observation.storeLabel}：${observation.sufficient ? '达到门槛' : '样本不足'}，${observation.segmentCount} 个独立录音，覆盖 ${observation.businessDayCount} 个业务日。`,
    )
  }
  return notes
}

function loungeGaps(): EvidenceGapView[] {
  return [
    {
      missing: '休息室原始录音与个人声纹',
      reason: LOUNGE_HARD_BOUNDARY,
      reasonKind: 'no_permission',
      owner: '产品与合规（硬边界，不由门店补录）',
      workaround: '查看满足阈值后的聚合群体议题卡。',
    },
    {
      missing: '稳定匿名编号与个人／门店排名',
      reason: '去识别要求不生成可跨议题串联的编号，也不做排名；只保留聚合议题。',
      reasonKind: 'synthetic_unavailable',
      owner: '产品与数据治理',
      workaround: '使用议题聚合卡与三项阈值检查理解样本是否足够。',
    },
  ]
}

export function buildEvidenceChainHref(
  storeId: Id = EVIDENCE_CHAIN_STORE_ID,
  businessDate: BusinessDate = EVIDENCE_CHAIN_BUSINESS_DATE,
): string {
  const params = new URLSearchParams()
  params.set('scenario', 'SCN-S03')
  params.set('storeId', storeId)
  params.set('businessDate', businessDate)
  return `/events?${params.toString()}`
}

export async function loadEvidenceGovernance(
  ctx: RequestContext,
  input: { keyword?: string } = {},
): Promise<ServiceResult<EvidenceGovernanceView>> {
  const resolved = demoAppService.session.resolve(ctx)
  if (!resolved.ok) return resolved
  const session = resolved.data
  const route = findShellRoute('/evidence')
  if (route === undefined) {
    return failure('DEPENDENCY_MISSING', '证据治理路由尚未注册', ctx.requestId)
  }
  const access = evaluateRouteAccess(session, route)
  if (!access.allowed) return denialFailure(ctx, access.code)

  const visible = session.storeIds.includes(EVIDENCE_CHAIN_STORE_ID)
  const canListen = session.capabilities.includes('evidence.listen')
  const keyword = input.keyword?.trim() ?? ''
  const eventsHref = buildEvidenceChainHref()
  let search: GovernanceSearchView

  if (!visible) {
    search = emptySearch(
      keyword,
      {
        missing: '当前门店范围内的 S03 记录',
        reason: '当前身份门店范围不包含 S03；不返回该门店的名称、条数或摘要。',
        reasonKind: 'no_permission',
        owner: '区域经营或总部专项',
        workaround: '切换到含 S03 范围的身份，或使用 SCN-S03 演示场景。',
      },
      '检索未执行：当前身份不在 S03 门店范围。',
    )
  } else {
    const overviewResult = await loadS03Overview(ctx, {
      storeId: EVIDENCE_CHAIN_STORE_ID,
      businessDate: EVIDENCE_CHAIN_BUSINESS_DATE,
    })
    if (!overviewResult.ok) {
      if (overviewResult.error === 'NOT_FOUND' || overviewResult.error === 'FORBIDDEN') {
        search = emptySearch(
          keyword,
          {
            missing: 'S03 当前主候选',
            reason: '记录不存在或当前不可查看；为保证不泄露他人数据，不存在与无权查看使用同一提示。',
            reasonKind: 'no_permission',
            owner: '总部专项复核人',
            workaround: '切换到 SCN-S03 演示场景，或使用有 S03 范围的身份。',
          },
          '检索未执行：S03 记录当前不可查看。',
        )
      } else {
        return overviewResult
      }
    } else if (overviewResult.data.availability !== 'available') {
      search = emptySearch(
        keyword,
        {
          missing: 'S03 与业务日 2026-12-03 的对应记录',
          reason: '请求的门店或业务日与当前 S03 数据不匹配，无法检索。',
          reasonKind: 'synthetic_unavailable',
          owner: '演示数据维护人',
          workaround: '使用默认的 S03、2026-12-03 组合重新进入。',
        },
        '检索未执行：门店或业务日不匹配。',
      )
    } else {
      search = buildSearch(overviewResult.data, keyword, eventsHref)
    }
  }

  const gaps = visible
    ? [...GOVERNANCE_GAPS]
    : [
        {
          missing: 'S03 的证据、隐私与撤回样例',
          reason: '当前身份门店范围不含 S03；不返回该门店的名称、条数、录音或请求状态。',
          reasonKind: 'no_permission' as const,
          owner: '区域经营或总部专项',
          workaround: '切换到有 S03 范围的身份；通用留存与分享规则仍可查看。',
        },
        ...GOVERNANCE_GAPS,
      ]

  return success(
    {
      clock: ctx.now,
      roleLabels: roleLabelsOf(session),
      storeScopeLabel: scopeLabel(session),
      storeDataVisible: visible,
      canListenEvidence: canListen,
      search,
      retention: buildRetention(ctx.now, canListen, visible),
      withdrawal: buildWithdrawal(visible, eventsHref),
      privacy: buildPrivacy(ctx.now, canListen, visible),
      sharing: buildSharing(),
      gaps,
      boundaryNotes: GOVERNANCE_BOUNDARY_NOTES,
      exits: {
        homeHref: '/',
        eventsHref,
        loungeHref: '/lounge',
      },
    },
    ctx.requestId,
  )
}

export async function loadLoungeOverview(
  ctx: RequestContext,
): Promise<ServiceResult<LoungeOverviewView>> {
  const resolved = demoAppService.session.resolve(ctx)
  if (!resolved.ok) return resolved
  const session = resolved.data
  const route = findShellRoute('/lounge')
  if (route === undefined) {
    return failure('DEPENDENCY_MISSING', '门店群体议题路由尚未注册', ctx.requestId)
  }
  const access = evaluateRouteAccess(session, route)
  if (!access.allowed) return denialFailure(ctx, access.code)

  const data = createLoungeScenarioData()
  const visible = data.observations.filter((observation) =>
    session.storeIds.includes(observation.storeId),
  )
  const observations = visible
    .map((observation) => buildLoungeObservation(observation))
    .sort((left, right) => left.storeId.localeCompare(right.storeId))

  const gaps = loungeGaps()
  if (observations.length === 0) {
    gaps.unshift({
      missing: '授权门店内的群体议题',
      reason:
        '当前身份门店范围内没有可展示的群体议题；不返回范围外门店的名称、条数或议题内容。',
      reasonKind: 'uncollected',
      owner: '门店运营与知识运营',
      workaround: '切换到有范围的身份（如总部专项）查看合成门店样例。',
    })
  }

  return success(
    {
      clock: ctx.now,
      roleLabels: roleLabelsOf(session),
      storeScopeLabel: scopeLabel(session),
      canReview: session.capabilities.includes('review'),
      hardBoundary: LOUNGE_HARD_BOUNDARY,
      threshold: LOUNGE_THRESHOLD,
      observations,
      orderingNote: '按门店编号展示，不按负向数量或其他严重程度排名。',
      privacyStatements: LOUNGE_PRIVACY_STATEMENTS,
      notes: loungeNotes(observations),
      gaps,
      exits: {
        homeHref: '/',
        eventsHref: buildEvidenceChainHref(),
        evidenceHref: '/evidence',
      },
    },
    ctx.requestId,
  )
}
