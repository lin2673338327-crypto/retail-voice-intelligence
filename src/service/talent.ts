import type { DataState, GapExplanation } from '../components/common'
import {
  TALENT_ASSESSMENT_REVIEW_TRANSITIONS,
  validateTalentAssessmentReviewTransition,
  type AccessGrant,
  type Capability,
  type Grade,
  type Id,
  type Principal,
  type Role,
  type TalentDataState,
  type TalentReviewState,
} from '../domain'
import type { TalentInputs } from '../domain/models'
import type {
  SeedState,
  SeedTalentCase,
  SeedTalentCaseKind,
  SeedTalentData,
} from '../seeds'
import type { RequestContext } from './context'
import { failure, success, type ServiceFailureResult, type ServiceResult } from './results'
import {
  resolveSession,
  type AuthenticatedSession,
  type PrincipalDirectory,
} from './session'
import { describeStoreScope, ROLE_LABELS } from './shell'

export const TALENT_FORMULA_VERSION = 'TALENT-FORMULA-2026-12-04.v1'

export const TALENT_WEIGHTS = {
  participation: 0.2,
  solution: 0.3,
  alignment: 0.15,
  fulfilment: 0.35,
} as const

export const TALENT_RESULT_WEIGHTS = {
  meeting: 0.5,
  result: 0.5,
} as const

export const TALENT_RESULT_NORMALIZATION = {
  profitMargin: { min: 0, max: 0.2 },
  validComplaintRate: { min: 0, max: 0.1 },
} as const

export const TALENT_ELIGIBILITY_THRESHOLDS = {
  meetingCount: 3,
  confirmedSpeechSeconds: 300,
  distinctEvidenceMeetings: 2,
} as const

export const TALENT_ACCESS_DENIED_MESSAGE = '记录不存在或当前不可查看'

export const TALENT_DATA_STATE_LABELS: Readonly<Record<TalentDataState, string>> = {
  insufficient_evidence: '资料不足',
  incomplete: '不完整',
  complete: '完整',
}

export const TALENT_REVIEW_STATE_LABELS: Readonly<Record<TalentReviewState, string>> = {
  draft: '草稿',
  reviewed: '已复核',
  reopened: '已重开',
  needs_reassessment: '待重审',
}

export const TALENT_REVIEW_TRANSITIONS: Readonly<
  Record<TalentReviewState, readonly TalentReviewState[]>
> = TALENT_ASSESSMENT_REVIEW_TRANSITIONS.transitions

const CASE_KIND_LABELS: Readonly<Record<SeedTalentCaseKind, string>> = {
  complete_78_b: '78 分 B 档完整样例',
  insufficient_samples: '2 场样本不足',
  missing_fulfilment_receipt: '缺兑现回执',
  positive_only: '仅正例、反例未观察',
  evidence_expired: '关键证据过期',
}

export type TalentAccessDenialReason =
  | 'session-missing'
  | 'hr-hard-deny'
  | 'role-missing'
  | 'capability-missing'
  | 'evidence-capability-missing'
  | 'out-of-scope'
  | 'grant-expired'
  | 'not-found'

export interface TalentAccessRequest {
  readonly caseId?: string | null
  readonly storeId?: string | null
  readonly requiresEvidence?: boolean
}

export interface TalentAccessEvaluation {
  readonly allowed: boolean
  readonly reason: TalentAccessDenialReason | null
  readonly failure: ServiceFailureResult | null
  readonly session: AuthenticatedSession | null
  readonly canReview: boolean
  readonly canViewEvidence: boolean
  readonly roleLabels: readonly string[]
  readonly capabilityLabels: readonly string[]
}

export interface TalentDenialExplanation {
  readonly title: string
  readonly whyHidden: string
  readonly needed: string
  readonly switchHint: string
}

export interface TalentDenialDemo {
  readonly id: string
  readonly group: 'identity' | 'boundary'
  readonly label: string
  readonly actorId: Id
  readonly summary: string
  readonly request: TalentAccessRequest
}

export interface TalentEligibilityCriterion {
  readonly key: 'meetings' | 'speech' | 'evidence'
  readonly label: string
  readonly actual: string
  readonly threshold: string
  readonly passed: boolean
  readonly note: string
}

export interface TalentEligibilityProjection {
  readonly passed: boolean
  readonly dataState: TalentDataState
  readonly criteria: readonly TalentEligibilityCriterion[]
  readonly summary: string
  readonly gap: GapExplanation | null
}

export interface TalentStepPart {
  readonly label: string
  readonly value: string
}

export interface TalentFormulaStep {
  readonly key: 'P' | 'S' | 'A' | 'F' | 'M' | 'O' | 'G'
  readonly label: string
  readonly expression: string
  readonly value: number | null
  readonly displayValue: string
  readonly nullReason: string | null
  readonly parts: readonly TalentStepPart[]
}

export interface TalentExpectedValues {
  readonly participation: number | null
  readonly solution: number | null
  readonly alignment: number | null
  readonly fulfilment: number | null
  readonly meeting: number | null
  readonly result: number | null
  readonly final: number | null
  readonly grade: Grade | null
}

export interface TalentVerificationCheck {
  readonly key: string
  readonly label: string
  readonly expected: string
  readonly actual: string
  readonly passed: boolean
}

export interface TalentCalculationVerification {
  readonly checks: readonly TalentVerificationCheck[]
  readonly passed: number
  readonly total: number
  readonly allPassed: boolean
  readonly summary: string
}

export interface TalentCalculation {
  readonly dataState: TalentDataState
  readonly participation: number | null
  readonly solution: number | null
  readonly alignment: number | null
  readonly fulfilment: number | null
  readonly meeting: number | null
  readonly profitScore: number | null
  readonly complaintScore: number | null
  readonly result: number | null
  readonly final: number | null
  readonly suggestedGrade: Grade | null
  readonly gradeBasis: string | null
  readonly steps: readonly TalentFormulaStep[]
  readonly nullReasons: readonly string[]
  readonly hasUnknownDueReceipt: boolean
  readonly eligibility: TalentEligibilityProjection
  readonly verification: TalentCalculationVerification | null
  readonly formulaVersion: string
}

export interface TalentResultInputProjection {
  readonly key: 'profit-margin' | 'complaint-rate'
  readonly label: string
  readonly value: number | null
  readonly valueLabel: string
  readonly metricStatus: 'present' | 'complete_zero' | 'missing'
  readonly dataState: DataState | null
  readonly dataStateLabel: string | null
  readonly score: number | null
  readonly scoreLabel: string
  readonly expression: string
  readonly note: string
}

export interface TalentZeroNullSample {
  readonly key: 'zero' | 'missing'
  readonly title: string
  readonly valueLabel: string
  readonly dataState: DataState
  readonly dataStateLabel: string
  readonly scoreLabel: string
  readonly description: string
}

export interface TalentEvidenceItemProjection {
  readonly meetingId: Id
  readonly label: string
}

export interface TalentEvidenceProjection {
  readonly accessible: boolean
  readonly lockedReason: string | null
  readonly support: readonly TalentEvidenceItemProjection[]
  readonly counter: readonly TalentEvidenceItemProjection[]
  readonly counterNotObserved: boolean
  readonly counterMessage: string
  readonly distinctMeetingCount: number
  readonly ruleNote: string
}

export interface TalentReviewRecord {
  readonly originalScore: number | null
  readonly originalGrade: Grade | null
  readonly confirmedScore: number | null
  readonly confirmedGrade: Grade | null
  readonly originalState: TalentReviewState
  readonly currentState: TalentReviewState
  readonly operatorId: Id
  readonly reason: string
  readonly evidenceMeetingIds: readonly Id[]
  readonly decidedAt: string
  readonly preset: boolean
  readonly revision: number
}

export interface TalentReviewProjection {
  readonly canReview: boolean
  readonly evidenceExpired: boolean
  readonly evidenceExpiresAt: string
  readonly effectiveState: TalentReviewState
  readonly stateLabel: string
  readonly allowedNextStates: readonly TalentReviewState[]
  readonly suspensionReason: string | null
  readonly preset: TalentReviewRecord | null
  readonly minEvidence: number
  readonly maxEvidence: number
  readonly note: string
}

export interface TalentInputRow {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly note: string | null
}

export interface TalentCaseSummary {
  readonly caseId: Id
  readonly title: string
  readonly kind: SeedTalentCaseKind
  readonly kindLabel: string
  readonly employeeName: string
  readonly storeId: Id
  readonly storeName: string
  readonly periodLabel: string
  readonly dataState: TalentDataState
  readonly dataStateLabel: string
  readonly badgeState: DataState | null
  readonly badgeLabel: string | null
  readonly gradeLabel: string
  readonly reviewState: TalentReviewState
  readonly reviewStateLabel: string
}

export interface TalentCaseProjection extends TalentCaseSummary {
  readonly note: string
  readonly eligibility: TalentEligibilityProjection
  readonly inputs: readonly TalentInputRow[]
  readonly calculation: TalentCalculation
  readonly resultInputs: readonly TalentResultInputProjection[]
  readonly evidence: TalentEvidenceProjection
  readonly review: TalentReviewProjection
}

export interface TalentAccessHeader {
  readonly actorId: Id
  readonly actorName: string
  readonly roleLabels: readonly string[]
  readonly storeScopeLabel: string
  readonly capabilityLabels: readonly string[]
  readonly grantLabels: readonly string[]
  readonly dualIdentity: boolean
  readonly note: string
}

export interface TalentPageProjection {
  readonly scenarioActive: boolean
  readonly scenarioId: string
  readonly clock: string
  readonly access: TalentAccessHeader
  readonly cases: readonly TalentCaseSummary[]
  readonly selected: TalentCaseProjection | null
  readonly denialDemos: readonly TalentDenialDemo[]
  readonly seedNotes: readonly string[]
  readonly scenarioGap: GapExplanation | null
}

export interface TalentPageQuery {
  readonly caseId?: string | null
}

export interface TalentPageLoadOptions {
  readonly seed: SeedState
  readonly ctx: RequestContext
  readonly query?: TalentPageQuery
}

export type TalentPageLoadResult =
  | { readonly status: 'error'; readonly failure: ServiceFailureResult }
  | { readonly status: 'denied'; readonly access: TalentAccessEvaluation }
  | { readonly status: 'ready'; readonly data: TalentPageProjection }

export interface CalculateTalentOptions {
  readonly counterNotObserved?: boolean
  readonly expected?: TalentExpectedValues
}

export interface TalentReviewStateContext {
  readonly currentState: TalentReviewState
  readonly originalScore: number | null
  readonly originalGrade: Grade | null
  readonly suggestedGrade: Grade | null
  readonly evidenceExpired: boolean
  readonly currentRevision: number
}

export interface TalentReviewActionInput {
  readonly targetState: TalentReviewState
  readonly reason?: string
  readonly evidenceMeetingIds?: readonly Id[]
  readonly confirmedGrade?: Grade | null
}

export const TALENT_GRADE_BOUNDARY_SAMPLES: readonly {
  readonly score: number
  readonly grade: Grade
  readonly note: string
}[] = [
  { score: 85, grade: 'A', note: '85 达到 A 档下界' },
  { score: 84.99, grade: 'B', note: '84.99 仍低于 85，落 B 档' },
  { score: 70, grade: 'B', note: '70 达到 B 档下界' },
  { score: 50, grade: 'C', note: '50 达到 C 档下界' },
  { score: 49.99, grade: 'D', note: '49.99 仍低于 50，落 D 档' },
]

export const TALENT_ZERO_VS_NULL_SAMPLES: readonly TalentZeroNullSample[] = [
  {
    key: 'zero',
    title: '有效投诉率确实为 0',
    valueLabel: '0%',
    dataState: 'zero',
    dataStateLabel: 'complete_zero',
    scoreLabel: '(1 − 0% / 10%) × 100 = 100',
    description:
      '已确认本期有效投诉为 0，是完整观测到的零值；反向归一得 100。若利润率同为 16%，O = 0.5×80 + 0.5×100 = 90（仅演示，不是本案结论）。',
  },
  {
    key: 'missing',
    title: '没有投诉数据',
    valueLabel: '—',
    dataState: 'unknown',
    dataStateLabel: 'missing',
    scoreLabel: 'null（不补 0）',
    description:
      '没有取得有效投诉数据，O 不计算、等级为 null；未知不能当作 0，也不能当作没有问题。',
  },
]

const DEMO_ALL_STORES: readonly Id[] = [
  'S01',
  'S02',
  'S03',
  'S04',
  'S05',
  'S06',
  'S07',
  'S08',
  'S09',
  'S10',
  'S11',
  'S12',
  'S13',
]

const DEMO_HR_HQ_ID: Id = 'U-DEMO-HR-HQ'
const DEMO_NARROW_ID: Id = 'U-DEMO-HQ-NARROW'
const DEMO_EXPIRED_ID: Id = 'U-DEMO-HQ-EXPIRED'
const DEMO_VALID_FROM = '2026-12-01T00:00:00+08:00'
const DEMO_VALID_UNTIL = '2027-03-01T00:00:00+08:00'

const DEMO_PRINCIPALS: readonly Principal[] = [
  {
    userId: DEMO_HR_HQ_ID,
    displayName: 'HR 兼总部复核（合成演示）',
    roles: ['hr', 'hq_reviewer'],
    storeIds: [...DEMO_ALL_STORES],
    libraryIds: [],
    capabilities: ['talent.review', 'talent.evidence'],
    grantIds: ['GRANT-DEMO-HR-HQ'],
    validFrom: DEMO_VALID_FROM,
    validUntil: null,
    employeeId: null,
  },
  {
    userId: DEMO_NARROW_ID,
    displayName: '总部人才专项（仅 S01 范围，合成演示）',
    roles: ['hq_reviewer'],
    storeIds: ['S01'],
    libraryIds: [],
    capabilities: ['talent.review', 'talent.evidence'],
    grantIds: ['GRANT-DEMO-NARROW'],
    validFrom: DEMO_VALID_FROM,
    validUntil: null,
    employeeId: null,
  },
  {
    userId: DEMO_EXPIRED_ID,
    displayName: '总部人才专项（授权已到期，合成演示）',
    roles: ['hq_reviewer'],
    storeIds: [...DEMO_ALL_STORES],
    libraryIds: [],
    capabilities: ['talent.review', 'talent.evidence'],
    grantIds: ['GRANT-DEMO-EXPIRED'],
    validFrom: DEMO_VALID_FROM,
    validUntil: null,
    employeeId: null,
  },
]

function demoGrant(
  grantId: string,
  granteeUserId: Id,
  capabilities: Capability[],
  expiresAt: string,
): AccessGrant {
  return {
    grantId,
    granteeUserId,
    capabilities,
    storeIds: [...DEMO_ALL_STORES],
    libraryIds: [],
    resourceIds: [],
    purpose: '人才专项拒绝路径演示（合成）',
    approvalActorIds: ['U-BIZ-APPROVER', 'U-COMP-APPROVER'],
    grantedBy: 'U-BIZ-APPROVER',
    validFrom: '2026-01-01T00:00:00+08:00',
    expiresAt,
    status: 'active',
    revision: 1,
  }
}

const DEMO_ACCESS_GRANTS: readonly AccessGrant[] = [
  demoGrant('GRANT-DEMO-HR-HQ', DEMO_HR_HQ_ID, ['talent.review', 'talent.evidence'], DEMO_VALID_UNTIL),
  demoGrant('GRANT-DEMO-NARROW', DEMO_NARROW_ID, ['talent.review', 'talent.evidence'], DEMO_VALID_UNTIL),
  demoGrant('GRANT-DEMO-EXPIRED', DEMO_EXPIRED_ID, ['talent.review', 'talent.evidence'], '2026-11-30T00:00:00+08:00'),
]

export const TALENT_DENIAL_DEMOS: readonly TalentDenialDemo[] = [
  {
    id: 'founder',
    group: 'identity',
    label: '普通老板',
    actorId: 'U-FOUNDER',
    summary: '老板身份本身不提供人才专项读取权。',
    request: { caseId: 'TAL-S03-78-B' },
  },
  {
    id: 'hr',
    group: 'identity',
    label: 'HRD',
    actorId: 'U-HRD',
    summary: 'HR/HRD 硬拒绝，优先于角色与能力判定。',
    request: { caseId: 'TAL-S03-78-B' },
  },
  {
    id: 'hr-composite',
    group: 'identity',
    label: 'HR 兼 HQ 复核（复合）',
    actorId: DEMO_HR_HQ_ID,
    summary: '复合角色仍命中 HR 硬拒绝，不能绕过。',
    request: { caseId: 'TAL-S03-78-B' },
  },
  {
    id: 'admin',
    group: 'identity',
    label: '系统管理员',
    actorId: 'U-ADMIN',
    summary: '管理员没有人才专项豁免。',
    request: { caseId: 'TAL-S03-78-B' },
  },
  {
    id: 'out-of-scope',
    group: 'boundary',
    label: '越界门店',
    actorId: DEMO_NARROW_ID,
    summary: '仅 S01 范围的身份请求 S03 个案。',
    request: { caseId: 'TAL-S03-78-B' },
  },
  {
    id: 'not-found',
    group: 'boundary',
    label: '非授权对象',
    actorId: 'U-HQ-T',
    summary: '请求不存在或未被授权的对象，使用同一句提示。',
    request: { caseId: 'TAL-NOT-A-CASE' },
  },
  {
    id: 'grant-expired',
    group: 'boundary',
    label: '授权已到期',
    actorId: DEMO_EXPIRED_ID,
    summary: '专项授权有效期已过，即使角色与能力存在也拒绝。',
    request: { caseId: 'TAL-S03-78-B' },
  },
]

function roundScore(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function normalizeLinear(value: number, max: number): number {
  return clamp(value / max, 0, 1) * 100
}

function normalizeInverse(value: number, max: number): number {
  return (1 - clamp(value / max, 0, 1)) * 100
}

function formatNumber(value: number | null): string {
  if (value === null) return '—'
  const rounded = Math.round(value * 100) / 100
  return String(rounded)
}

export function formatScore(value: number | null): string {
  return value === null ? '—' : value.toFixed(1)
}

function formatPercent(value: number | null, digits = 1): string {
  if (value === null) return '—'
  const percent = value * 100
  const rounded = Math.round(percent * 10 ** digits) / 10 ** digits
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(digits)}%`
}

export function gradeForScore(score: number): Grade {
  if (score >= 85) return 'A'
  if (score >= 70) return 'B'
  if (score >= 50) return 'C'
  return 'D'
}

export function formatGrade(grade: Grade | null): string {
  return grade ?? '—'
}

function evidenceMeetingBase(meetingId: Id): string {
  return meetingId.replace(/(-SL-|PART-)\d+$/i, '').trim() || meetingId
}

export function countDistinctEvidenceMeetings(meetingIds: readonly Id[]): number {
  return new Set(meetingIds.map(evidenceMeetingBase)).size
}

function distinctEvidenceMeetingIds(meetingIds: readonly Id[]): Id[] {
  const seen = new Set<string>()
  const result: Id[] = []
  for (const meetingId of meetingIds) {
    const base = evidenceMeetingBase(meetingId)
    if (seen.has(base)) continue
    seen.add(base)
    result.push(meetingId)
  }
  return result
}

export function checkTalentEligibility(inputs: TalentInputs): TalentEligibilityProjection {
  const distinctEvidence = countDistinctEvidenceMeetings(inputs.evidenceMeetingIds)
  const criteria: TalentEligibilityCriterion[] = [
    {
      key: 'meetings',
      label: '适用完整会议',
      actual: `${inputs.meetingCount} 场`,
      threshold: `≥ ${TALENT_ELIGIBILITY_THRESHOLDS.meetingCount} 场`,
      passed: inputs.meetingCount >= TALENT_ELIGIBILITY_THRESHOLDS.meetingCount,
      note: '只计适用的完整会议；同一录音切多片不能凑成不同会议。',
    },
    {
      key: 'speech',
      label: '人工确认发言',
      actual: `${inputs.confirmedSpeechSeconds} 秒`,
      threshold: `≥ ${TALENT_ELIGIBILITY_THRESHOLDS.confirmedSpeechSeconds} 秒`,
      passed:
        inputs.confirmedSpeechSeconds >= TALENT_ELIGIBILITY_THRESHOLDS.confirmedSpeechSeconds,
      note: '只有人工确认的发言时长进入门槛。',
    },
    {
      key: 'evidence',
      label: '不同会议可访问证据',
      actual: `${distinctEvidence} 条`,
      threshold: `≥ ${TALENT_ELIGIBILITY_THRESHOLDS.distinctEvidenceMeetings} 条`,
      passed: distinctEvidence >= TALENT_ELIGIBILITY_THRESHOLDS.distinctEvidenceMeetings,
      note: '按会议主体去重；同一录音的多片证据只算一场。',
    },
  ]
  const passed = criteria.every((criterion) => criterion.passed)
  const failed = criteria.filter((criterion) => !criterion.passed)
  return {
    passed,
    dataState: passed ? 'complete' : 'insufficient_evidence',
    criteria,
    summary: passed
      ? '三项资格门槛同时通过，可以继续查看计算拆解。'
      : `资格未通过：${failed.map((criterion) => criterion.label).join('、')}。`,
    gap: passed
      ? null
      : {
          missing: failed
            .map(
              (criterion) =>
                `${criterion.label}：实际 ${criterion.actual}，要求 ${criterion.threshold}`,
            )
            .join('；'),
          reason:
            '资格门槛要求同时满足 ≥3 场完整会议、≥300 秒人工确认发言、≥2 条不同会议的可访问证据；样本不足时不强行出分。',
          reasonKind: 'uncollected',
          owner: '总部人才专项补采适用会议、确认发言与不同会议证据后重新生成草稿。',
          workaround:
            '切换到「78 分 B 档完整样例」可查看完整公式与复算；不足样例保持资料不足且等级为空。',
        },
  }
}

function makeStep(
  key: TalentFormulaStep['key'],
  label: string,
  expression: string,
  value: number | null,
  nullReason: string | null,
  parts: readonly TalentStepPart[] = [],
): TalentFormulaStep {
  return {
    key,
    label,
    expression,
    value,
    displayValue: formatScore(value),
    nullReason,
    parts,
  }
}

function emptyCalculation(
  inputs: TalentInputs,
  eligibility: TalentEligibilityProjection,
  reason: string,
  dataState: TalentDataState,
  expected: TalentExpectedValues | undefined,
): TalentCalculation {
  const steps: TalentFormulaStep[] = [
    makeStep('P', 'P 参与度', '100 × min(1, 有效轮次 / (3 × 有效场数))', null, reason),
    makeStep('S', 'S 方案', '100 × min(1, 独立可执行方案 / 有效场数)', null, reason),
    makeStep('A', 'A 对齐', '100 × 对齐有效轮次 / 战略相关有效轮次', null, reason),
    makeStep('F', 'F 兑现', '100 × 按期完成 / 到期且回执完整的认领事项', null, reason),
    makeStep('M', 'M 会议分', '0.20P + 0.30S + 0.15A + 0.35F', null, reason),
    makeStep('O', 'O 结果分', '0.5 × 利润率归一 + 0.5 × 投诉率反向归一', null, reason),
    makeStep('G', 'G 最终分', '0.5M + 0.5O', null, reason),
  ]
  void expected
  return {
    dataState,
    participation: null,
    solution: null,
    alignment: null,
    fulfilment: null,
    meeting: null,
    profitScore: null,
    complaintScore: null,
    result: null,
    final: null,
    suggestedGrade: null,
    gradeBasis: null,
    steps,
    nullReasons: [reason],
    hasUnknownDueReceipt: inputs.unknownDueActions > 0,
    eligibility,
    verification: null,
    formulaVersion: TALENT_FORMULA_VERSION,
  }
}

function makeVerificationCheck(
  key: string,
  label: string,
  expected: number | Grade | null,
  actual: number | Grade | null,
): TalentVerificationCheck {
  const passed =
    typeof expected === 'number' && typeof actual === 'number'
      ? Math.abs(expected - actual) < 1e-6
      : expected === actual
  const format = (value: number | Grade | null): string =>
    typeof value === 'number' ? formatScore(value) : value ?? '—'
  return { key, label, expected: format(expected), actual: format(actual), passed }
}

export function calculateTalentSuggestion(
  inputs: TalentInputs,
  options: CalculateTalentOptions = {},
): TalentCalculation {
  const eligibility = checkTalentEligibility(inputs)
  const expected = options.expected
  if (!eligibility.passed) {
    return emptyCalculation(
      inputs,
      eligibility,
      '资格门槛未通过，不强行出分',
      'insufficient_evidence',
      expected,
    )
  }
  if (options.counterNotObserved === true) {
    return emptyCalculation(
      inputs,
      eligibility,
      '仅有正例、反例未观察，不能形成完整判断',
      'insufficient_evidence',
      expected,
    )
  }

  const nullReasons: string[] = []
  const meetingCount = inputs.meetingCount

  let participation: number | null = null
  if (inputs.validTurns === null) {
    nullReasons.push('P：有效轮次缺失')
  } else if (meetingCount <= 0) {
    nullReasons.push('P：有效场数为 0，分母为 0')
  } else {
    participation = roundScore(
      100 * Math.min(1, inputs.validTurns / (3 * meetingCount)),
    )
  }

  let solution: number | null = null
  if (inputs.executableSolutions === null) {
    nullReasons.push('S：独立可执行方案缺失')
  } else if (meetingCount <= 0) {
    nullReasons.push('S：有效场数为 0，分母为 0')
  } else {
    solution = roundScore(100 * Math.min(1, inputs.executableSolutions / meetingCount))
  }

  let alignment: number | null = null
  if (
    inputs.strategyAlignedTurns === null ||
    inputs.strategyRelevantTurns === null
  ) {
    nullReasons.push('A：对齐轮次或战略相关轮次缺失')
  } else if (inputs.strategyRelevantTurns <= 0) {
    nullReasons.push('A：战略相关轮次为 0，分母为 0，不补 0')
  } else {
    alignment = roundScore(
      100 * (inputs.strategyAlignedTurns / inputs.strategyRelevantTurns),
    )
  }

  let fulfilment: number | null = null
  if (inputs.unknownDueActions > 0) {
    nullReasons.push(
      `F：${inputs.unknownDueActions} 个到期事项回执未知，F 不完整（不当作完成或 0）`,
    )
  } else if (inputs.dueVerifiableActions === null) {
    nullReasons.push('F：到期可验收事项缺失')
  } else if (inputs.dueVerifiableActions <= 0) {
    nullReasons.push('F：到期可验收事项为 0，分母为 0')
  } else if (inputs.onTimeAcceptedActions === null) {
    nullReasons.push('F：按期完成数缺失（回执未知），不当作 0')
  } else {
    fulfilment = roundScore(
      100 * (inputs.onTimeAcceptedActions / inputs.dueVerifiableActions),
    )
  }

  let meeting: number | null = null
  const missingDimensions: string[] = []
  if (participation === null) missingDimensions.push('P')
  if (solution === null) missingDimensions.push('S')
  if (alignment === null) missingDimensions.push('A')
  if (fulfilment === null) missingDimensions.push('F')
  if (missingDimensions.length === 0) {
    meeting = roundScore(
      TALENT_WEIGHTS.participation * (participation as number) +
        TALENT_WEIGHTS.solution * (solution as number) +
        TALENT_WEIGHTS.alignment * (alignment as number) +
        TALENT_WEIGHTS.fulfilment * (fulfilment as number),
    )
  } else {
    nullReasons.push(
      `M：${missingDimensions.join('、')} 缺失，不重分权重、不补 0`,
    )
  }

  const profitScore =
    inputs.profitMargin === null
      ? null
      : roundScore(normalizeLinear(inputs.profitMargin, TALENT_RESULT_NORMALIZATION.profitMargin.max))
  const complaintScore =
    inputs.validComplaintRate === null
      ? null
      : roundScore(
          normalizeInverse(
            inputs.validComplaintRate,
            TALENT_RESULT_NORMALIZATION.validComplaintRate.max,
          ),
        )
  if (profitScore === null) nullReasons.push('O：利润率缺失')
  if (complaintScore === null) nullReasons.push('O：有效投诉率无数据（不是 0）')

  let result: number | null = null
  if (profitScore !== null && complaintScore !== null) {
    result = roundScore(
      TALENT_RESULT_WEIGHTS.meeting * profitScore +
        TALENT_RESULT_WEIGHTS.result * complaintScore,
    )
  }

  let final: number | null = null
  if (meeting !== null && result !== null) {
    final = roundScore(
      TALENT_RESULT_WEIGHTS.meeting * meeting + TALENT_RESULT_WEIGHTS.result * result,
    )
  }
  if (meeting === null) nullReasons.push('G：M 缺失，G 不计算')
  if (result === null) nullReasons.push('G：O 缺失，G 不计算')

  const hasUnknownDueReceipt = inputs.unknownDueActions > 0
  const incomplete =
    participation === null ||
    solution === null ||
    alignment === null ||
    fulfilment === null ||
    meeting === null ||
    result === null ||
    final === null ||
    hasUnknownDueReceipt
  const dataState: TalentDataState = incomplete ? 'incomplete' : 'complete'
  const suggestedGrade =
    dataState === 'complete' && final !== null ? gradeForScore(final) : null

  const pExpression =
    inputs.validTurns === null || meetingCount <= 0
      ? '100 × min(1, 有效轮次 / (3 × 有效场数))'
      : `100 × min(1, ${inputs.validTurns} / (3 × ${meetingCount})) = ${formatNumber(participation)}`
  const sExpression =
    inputs.executableSolutions === null || meetingCount <= 0
      ? '100 × min(1, 独立可执行方案 / 有效场数)'
      : `100 × min(1, ${inputs.executableSolutions} / ${meetingCount}) = ${formatNumber(solution)}`
  const aExpression =
    inputs.strategyAlignedTurns === null ||
    inputs.strategyRelevantTurns === null ||
    inputs.strategyRelevantTurns <= 0
      ? '100 × 对齐有效轮次 / 战略相关有效轮次'
      : `100 × ${inputs.strategyAlignedTurns} / ${inputs.strategyRelevantTurns} = ${formatNumber(alignment)}`
  const fExpression =
    inputs.dueVerifiableActions === null ||
    inputs.dueVerifiableActions <= 0 ||
    inputs.onTimeAcceptedActions === null ||
    inputs.unknownDueActions > 0
      ? '100 × 按期完成 / 到期且回执完整的认领事项'
      : `100 × ${inputs.onTimeAcceptedActions} / ${inputs.dueVerifiableActions} = ${formatNumber(fulfilment)}`
  const mExpression =
    missingDimensions.length === 0
      ? `0.20 × ${formatNumber(participation)} + 0.30 × ${formatNumber(solution)} + 0.15 × ${formatNumber(alignment)} + 0.35 × ${formatNumber(fulfilment)} = ${formatNumber(meeting)}`
      : '0.20P + 0.30S + 0.15A + 0.35F'
  const oExpression =
    profitScore !== null && complaintScore !== null
      ? `0.5 × ${formatNumber(profitScore)} + 0.5 × ${formatNumber(complaintScore)} = ${formatNumber(result)}`
      : '0.5 × 利润率归一 + 0.5 × 投诉率反向归一'
  const gExpression =
    meeting !== null && result !== null
      ? `0.5 × ${formatNumber(meeting)} + 0.5 × ${formatNumber(result)} = ${formatNumber(final)}`
      : '0.5M + 0.5O'

  const gradeBasis =
    final === null
      ? null
      : `${formatScore(final)} 按未四舍五入值判定：A ≥ 85、B ≥ 70、C ≥ 50、D < 50 → ${formatGrade(suggestedGrade)}`

  const steps: TalentFormulaStep[] = [
    makeStep('P', 'P 参与度', pExpression, participation, nullReasons.find((r) => r.startsWith('P：')) ?? null, [
      { label: '有效轮次', value: inputs.validTurns === null ? '—' : String(inputs.validTurns) },
      { label: '有效场数', value: String(meetingCount) },
    ]),
    makeStep('S', 'S 方案', sExpression, solution, nullReasons.find((r) => r.startsWith('S：')) ?? null, [
      {
        label: '独立可执行方案',
        value: inputs.executableSolutions === null ? '—' : String(inputs.executableSolutions),
      },
      { label: '有效场数', value: String(meetingCount) },
    ]),
    makeStep('A', 'A 对齐', aExpression, alignment, nullReasons.find((r) => r.startsWith('A：')) ?? null, [
      {
        label: '对齐有效轮次',
        value: inputs.strategyAlignedTurns === null ? '—' : String(inputs.strategyAlignedTurns),
      },
      {
        label: '战略相关轮次',
        value: inputs.strategyRelevantTurns === null ? '—' : String(inputs.strategyRelevantTurns),
      },
    ]),
    makeStep('F', 'F 兑现', fExpression, fulfilment, nullReasons.find((r) => r.startsWith('F：')) ?? null, [
      {
        label: '按期完成',
        value: inputs.onTimeAcceptedActions === null ? '—' : String(inputs.onTimeAcceptedActions),
      },
      {
        label: '到期可验收事项',
        value: inputs.dueVerifiableActions === null ? '—' : String(inputs.dueVerifiableActions),
      },
      { label: '未知到期回执', value: String(inputs.unknownDueActions) },
    ]),
    makeStep('M', 'M 会议分', mExpression, meeting, nullReasons.find((r) => r.startsWith('M：')) ?? null, [
      { label: '权重', value: '20 / 30 / 15 / 35' },
    ]),
    makeStep('O', 'O 结果分', oExpression, result, nullReasons.find((r) => r.startsWith('O：')) ?? null, [
      { label: '利润率', value: formatPercent(inputs.profitMargin) },
      { label: '有效投诉率', value: formatPercent(inputs.validComplaintRate) },
    ]),
    makeStep('G', 'G 最终分', gExpression, final, nullReasons.find((r) => r.startsWith('G：')) ?? null, [
      { label: 'M : O', value: '50 : 50（管理者口径）' },
    ]),
  ]

  let verification: TalentCalculationVerification | null = null
  if (expected !== undefined && dataState === 'complete') {
    const checks: TalentVerificationCheck[] = [
      makeVerificationCheck('participation', 'P 参与度', expected.participation, participation),
      makeVerificationCheck('solution', 'S 方案', expected.solution, solution),
      makeVerificationCheck('alignment', 'A 对齐', expected.alignment, alignment),
      makeVerificationCheck('fulfilment', 'F 兑现', expected.fulfilment, fulfilment),
      makeVerificationCheck('meeting', 'M 会议分', expected.meeting, meeting),
      makeVerificationCheck('result', 'O 结果分', expected.result, result),
      makeVerificationCheck('final', 'G 最终分', expected.final, final),
      makeVerificationCheck('grade', '档位', expected.grade, suggestedGrade),
    ]
    const passed = checks.filter((check) => check.passed).length
    verification = {
      checks,
      passed,
      total: checks.length,
      allPassed: passed === checks.length,
      summary: `${passed} / ${checks.length} 项与场景期望一致`,
    }
  }

  return {
    dataState,
    participation,
    solution,
    alignment,
    fulfilment,
    meeting,
    profitScore,
    complaintScore,
    result,
    final,
    suggestedGrade,
    gradeBasis,
    steps,
    nullReasons,
    hasUnknownDueReceipt,
    eligibility,
    verification,
    formulaVersion: TALENT_FORMULA_VERSION,
  }
}

function projectResultInputs(
  inputs: TalentInputs,
  calculation: TalentCalculation,
): readonly TalentResultInputProjection[] {
  const profit: TalentResultInputProjection =
    inputs.profitMargin === null
      ? {
          key: 'profit-margin',
          label: '净利润率',
          value: null,
          valueLabel: '—',
          metricStatus: 'missing',
          dataState: 'unknown',
          dataStateLabel: 'missing',
          score: null,
          scoreLabel: '—',
          expression: 'null（无数据，不补 0）',
          note: '利润率缺失时 O 不计算；未知不等于 0。',
        }
      : {
          key: 'profit-margin',
          label: '净利润率',
          value: inputs.profitMargin,
          valueLabel: formatPercent(inputs.profitMargin),
          metricStatus: 'present',
          dataState: null,
          dataStateLabel: null,
          score: calculation.profitScore,
          scoreLabel: formatScore(calculation.profitScore),
          expression: `${formatPercent(inputs.profitMargin)} / 20% × 100 = ${formatNumber(calculation.profitScore)}`,
          note: '0～20% 线性归一并 clamp 到 0～100。',
        }

  const complaint =
    inputs.validComplaintRate === null
      ? {
          key: 'complaint-rate' as const,
          label: '有效投诉率',
          value: null,
          valueLabel: '—',
          metricStatus: 'missing' as const,
          dataState: 'unknown' as const,
          dataStateLabel: 'missing',
          score: null,
          scoreLabel: '—',
          expression: 'null（无数据，不补 0）',
          note: '没有投诉数据显示 missing，不能当作 0。',
        }
      : inputs.validComplaintRate === 0
        ? {
            key: 'complaint-rate' as const,
            label: '有效投诉率',
            value: 0,
            valueLabel: '0%',
            metricStatus: 'complete_zero' as const,
            dataState: 'zero' as const,
            dataStateLabel: 'complete_zero',
            score: calculation.complaintScore,
            scoreLabel: formatScore(calculation.complaintScore),
            expression: '(1 − 0% / 10%) × 100 = 100',
            note: '确实为 0，是完整观测到的零值，不等于没有数据。',
          }
        : {
            key: 'complaint-rate' as const,
            label: '有效投诉率',
            value: inputs.validComplaintRate,
            valueLabel: formatPercent(inputs.validComplaintRate),
            metricStatus: 'present' as const,
            dataState: null,
            dataStateLabel: null,
            score: calculation.complaintScore,
            scoreLabel: formatScore(calculation.complaintScore),
            expression: `(1 − ${formatPercent(inputs.validComplaintRate)} / 10%) × 100 = ${formatNumber(calculation.complaintScore)}`,
            note: '0～10% 反向归一并 clamp 到 0～100。',
          }

  return [profit, complaint]
}

function projectEvidence(
  caseData: SeedTalentCase,
  canViewEvidence: boolean,
): TalentEvidenceProjection {
  const distinctIds = distinctEvidenceMeetingIds(caseData.inputs.evidenceMeetingIds)
  const supportIds = distinctIds.slice(0, 3)
  const support: TalentEvidenceItemProjection[] = canViewEvidence
    ? supportIds.map((meetingId) => ({
        meetingId,
        label: `会议证据 ${meetingId}`,
      }))
    : []
  const counter: TalentEvidenceItemProjection[] = []
  const counterMessage = caseData.counterNotObserved
    ? '未观察到反例（不编造负面样本）'
    : '本样例未提供独立反例，未编造反向依据'

  return {
    accessible: canViewEvidence,
    lockedReason: canViewEvidence
      ? null
      : '听证据需单独授权 talent.evidence；当前身份只能看等级结论，不能展开原始依据。',
    support,
    counter,
    counterNotObserved: caseData.counterNotObserved,
    counterMessage,
    distinctMeetingCount: distinctIds.length,
    ruleNote: '每份评语须关联 2～3 条来自不同会议的证据；同一录音切多片只算一场。',
  }
}

function buildPresetReview(
  caseData: SeedTalentCase,
  calculation: TalentCalculation,
  evidenceMeetingIds: readonly Id[],
): TalentReviewRecord | null {
  if (calculation.final === null || calculation.suggestedGrade === null) return null
  return {
    originalScore: calculation.final,
    originalGrade: calculation.suggestedGrade,
    confirmedScore: calculation.final,
    confirmedGrade: calculation.suggestedGrade,
    originalState: 'draft',
    currentState: caseData.expectedReviewState,
    operatorId: 'U-HQ-T',
    reason:
      '预置复核：资格三项通过，四维可手算；支持证据来自不同会议，反向依据未观察到。',
    evidenceMeetingIds: [...evidenceMeetingIds],
    decidedAt: '2026-12-03T10:00:00+08:00',
    preset: true,
    revision: 2,
  }
}

function projectReview(
  caseData: SeedTalentCase,
  calculation: TalentCalculation,
  evidence: TalentEvidenceProjection,
  now: string,
): TalentReviewProjection {
  const evidenceExpired = Date.parse(now) >= Date.parse(caseData.expiresAt)
  const effectiveState: TalentReviewState = evidenceExpired
    ? 'needs_reassessment'
    : caseData.expectedReviewState
  const evidenceIds = evidence.support.map((item) => item.meetingId)
  const preset = buildPresetReview(caseData, calculation, evidenceIds)
  const hasGrade = calculation.suggestedGrade !== null

  return {
    canReview: hasGrade && !evidenceExpired,
    evidenceExpired,
    evidenceExpiresAt: caseData.expiresAt,
    effectiveState,
    stateLabel: TALENT_REVIEW_STATE_LABELS[effectiveState],
    allowedNextStates: TALENT_REVIEW_TRANSITIONS[effectiveState],
    suspensionReason: evidenceExpired
      ? `关键证据已于 ${caseData.expiresAt.slice(0, 10)} 过期，当前评级暂停为「待重审」，不能继续确认或调级。`
      : null,
    preset,
    minEvidence: 2,
    maxEvidence: 3,
    note: !hasGrade
      ? '当前没有可复核的建议等级；先补齐资格与维度后再复核。'
      : evidenceExpired
        ? '证据过期后必须先重审；不能复用旧等级作为当前结论。'
        : '人工调级必须携带理由与 2～3 条不同会议证据；原建议 78/B 与操作者、理由、时间会保留。',
  }
}

function projectInputRows(inputs: TalentInputs): readonly TalentInputRow[] {
  return [
    { key: 'meeting-count', label: '有效场数', value: `${inputs.meetingCount} 场`, note: null },
    {
      key: 'speech-seconds',
      label: '人工确认发言',
      value: `${inputs.confirmedSpeechSeconds} 秒`,
      note: null,
    },
    {
      key: 'evidence-meetings',
      label: '不同会议证据',
      value: `${countDistinctEvidenceMeetings(inputs.evidenceMeetingIds)} 条`,
      note: '同一录音切多片只算一场。',
    },
    {
      key: 'valid-turns',
      label: '有效轮次',
      value: inputs.validTurns === null ? '—' : String(inputs.validTurns),
      note: null,
    },
    {
      key: 'solutions',
      label: '独立可执行方案',
      value: inputs.executableSolutions === null ? '—' : String(inputs.executableSolutions),
      note: null,
    },
    {
      key: 'strategy-relevant',
      label: '战略相关轮次',
      value: inputs.strategyRelevantTurns === null ? '—' : String(inputs.strategyRelevantTurns),
      note: null,
    },
    {
      key: 'strategy-aligned',
      label: '对齐轮次',
      value: inputs.strategyAlignedTurns === null ? '—' : String(inputs.strategyAlignedTurns),
      note: null,
    },
    {
      key: 'due-actions',
      label: '到期可验收事项',
      value: inputs.dueVerifiableActions === null ? '—' : String(inputs.dueVerifiableActions),
      note: null,
    },
    {
      key: 'on-time-actions',
      label: '按期完成',
      value: inputs.onTimeAcceptedActions === null ? '—' : String(inputs.onTimeAcceptedActions),
      note: null,
    },
    {
      key: 'unknown-due',
      label: '未知到期回执',
      value: String(inputs.unknownDueActions),
      note: inputs.unknownDueActions > 0 ? '未知回执不当作完成或 0。' : null,
    },
    {
      key: 'profit-margin',
      label: '净利润率',
      value: formatPercent(inputs.profitMargin),
      note: null,
    },
    {
      key: 'complaint-rate',
      label: '有效投诉率',
      value: formatPercent(inputs.validComplaintRate),
      note:
        inputs.validComplaintRate === 0
          ? '确实为 0（complete_zero），不是缺数据。'
          : inputs.validComplaintRate === null
            ? '无数据（missing），不是 0。'
            : null,
    },
    {
      key: 'result-source',
      label: '结果来源',
      value: inputs.resultSourceRefs.join('、') || '—',
      note: '外部合成快照；缺数、错期或归属不可信时不算。',
    },
  ]
}

function readTalentData(seed: SeedState): SeedTalentData | null {
  if (seed.scenarioId !== 'SCN-TALENT') return null
  const data: unknown = seed.scenarioData
  if (typeof data !== 'object' || data === null) return null
  if (!('cases' in data) || !('primaryCaseId' in data)) return null
  return data as SeedTalentData
}

function principalDirectoryFor(seed: SeedState): PrincipalDirectory {
  return {
    getPrincipal(actorId: Id): Principal | null {
      const demo = DEMO_PRINCIPALS.find((principal) => principal.userId === actorId)
      if (demo !== undefined) return demo
      return seed.principals.find((principal) => principal.userId === actorId) ?? null
    },
  }
}

function talentAccessFailure(ctx: RequestContext): ServiceFailureResult {
  return failure('NOT_FOUND', TALENT_ACCESS_DENIED_MESSAGE, ctx.requestId)
}

function roleLabelsFor(session: AuthenticatedSession): string[] {
  return session.roles.map((role: Role) => ROLE_LABELS[role])
}

function accessFailure(
  ctx: RequestContext,
  session: AuthenticatedSession | null,
  reason: TalentAccessDenialReason,
  failureResult: ServiceFailureResult | null,
): TalentAccessEvaluation {
  return {
    allowed: false,
    reason,
    failure: failureResult ?? talentAccessFailure(ctx),
    session,
    canReview: false,
    canViewEvidence:
      session !== null && session.capabilities.includes('talent.evidence'),
    roleLabels: session === null ? [] : roleLabelsFor(session),
    capabilityLabels: session === null ? [] : [...session.capabilities],
  }
}

export function evaluateTalentAccess(
  seed: SeedState,
  ctx: RequestContext,
  request: TalentAccessRequest = {},
): TalentAccessEvaluation {
  const resolved = resolveSession(ctx, principalDirectoryFor(seed))
  if (!resolved.ok) {
    return accessFailure(ctx, null, 'session-missing', resolved)
  }
  const session = resolved.data

  if (session.hrHardDeny) {
    return accessFailure(ctx, session, 'hr-hard-deny', null)
  }
  if (!session.roles.includes('hq_reviewer')) {
    return accessFailure(ctx, session, 'role-missing', null)
  }
  if (!session.capabilities.includes('talent.review')) {
    return accessFailure(ctx, session, 'capability-missing', null)
  }

  const talentData = readTalentData(seed)
  const caseId = request.caseId?.trim() ?? ''
  if (request.storeId != null && !session.storeIds.includes(request.storeId)) {
    return accessFailure(ctx, session, 'out-of-scope', null)
  }
  if (caseId !== '') {
    const target = talentData?.cases.find((candidate) => candidate.caseId === caseId)
    if (target === undefined || talentData === null) {
      return accessFailure(ctx, session, 'not-found', null)
    }
    if (!session.storeIds.includes(target.storeId)) {
      return accessFailure(ctx, session, 'out-of-scope', null)
    }
  }

  const nowMs = Date.parse(ctx.now)
  const grants = [...seed.accessGrants, ...DEMO_ACCESS_GRANTS].filter(
    (grant) =>
      grant.granteeUserId === session.actorId && grant.capabilities.includes('talent.review'),
  )
  const hasActiveGrant = grants.some(
    (grant) =>
      grant.status === 'active' &&
      Date.parse(grant.validFrom) <= nowMs &&
      Date.parse(grant.expiresAt) > nowMs,
  )
  if (session.principal.grantIds.length > 0 && !hasActiveGrant) {
    return accessFailure(ctx, session, 'grant-expired', null)
  }

  const canViewEvidence = session.capabilities.includes('talent.evidence')
  if (request.requiresEvidence === true && !canViewEvidence) {
    return accessFailure(ctx, session, 'evidence-capability-missing', null)
  }

  return {
    allowed: true,
    reason: null,
    failure: null,
    session,
    canReview: true,
    canViewEvidence,
    roleLabels: roleLabelsFor(session),
    capabilityLabels: [...session.capabilities],
  }
}

export function explainTalentDenial(
  reason: TalentAccessDenialReason | null,
): TalentDenialExplanation {
  const switchHint =
    '演示中通过顶栏身份切换到「总部人才专项」(U-HQ-T) 或「老板兼总部人才专项」(U-FOUNDER-HQ)；HR/HRD 即使复合 HQ 复核也会硬拒绝。'
  switch (reason) {
    case 'hr-hard-deny':
      return {
        title: 'HR 硬拒绝优先于一切',
        whyHidden:
          '当前身份包含 HR 或 HRD 角色。人才专项对 HR 为硬拒绝，复合 HQ 复核或其他能力都不能绕过。',
        needed:
          '需要由不具备 HR/HRD 角色、同时拥有 hq_reviewer 角色与 talent.review 能力的身份查看。',
        switchHint,
      }
    case 'role-missing':
      return {
        title: '角色不在人才专项范围内',
        whyHidden:
          '人才等级只对 hq_reviewer 开放；普通老板、店长、区域经营与管理员角色本身不构成授权。',
        needed: '需要 hq_reviewer 角色，并单独持有 talent.review 能力。',
        switchHint,
      }
    case 'capability-missing':
      return {
        title: '缺少 talent.review 能力',
        whyHidden:
          '角色名称不等于能力。当前身份没有被授予查看人才等级的 talent.review。',
        needed: '需要在有效专项授权中具备 talent.review；听证据还需 talent.evidence。',
        switchHint,
      }
    case 'evidence-capability-missing':
      return {
        title: '可以看结沦，但不能展开证据',
        whyHidden: 'talent.review 与 talent.evidence 分别校验；当前身份缺少听证据能力。',
        needed: '需要单独的 talent.evidence 授权才能展开原始证据。',
        switchHint,
      }
    case 'out-of-scope':
      return {
        title: '请求对象不在授权范围',
        whyHidden:
          '请求的门店或对象不在当前身份的有效门店范围内；范围校验失败时与不存在使用同一句提示。',
        needed: '需要把门店范围或对象范围加入有效专项授权。',
        switchHint,
      }
    case 'grant-expired':
      return {
        title: '专项授权已过期或未生效',
        whyHidden:
          '角色与能力仍然存在，但没有任何一条有效期内、状态为 active 的 talent.review 授权。',
        needed: '需要重新签发有效期覆盖当前时间的专项授权。',
        switchHint,
      }
    case 'not-found':
      return {
        title: '对象不存在或当前不可查看',
        whyHidden:
          '对象不存在与无权查看使用同一句提示，避免通过差异化文案推断对象是否存在。',
        needed: '请确认对象编号，或改用当前授权范围内的对象。',
        switchHint,
      }
    case 'session-missing':
    default:
      return {
        title: '当前身份无效或已退出',
        whyHidden: '演示会话无法解析出有效身份，或身份授权已到期。',
        needed: '请重新选择演示身份后再进入人才专项。',
        switchHint,
      }
  }
}

function projectAccessHeader(
  seed: SeedState,
  session: AuthenticatedSession,
  canViewEvidence: boolean,
): TalentAccessHeader {
  const nowMs = Date.parse(session.now)
  const grants = [...seed.accessGrants, ...DEMO_ACCESS_GRANTS].filter(
    (grant) =>
      grant.granteeUserId === session.actorId &&
      grant.status === 'active' &&
      Date.parse(grant.validFrom) <= nowMs &&
      Date.parse(grant.expiresAt) > nowMs,
  )
  const dualIdentity =
    session.roles.includes('founder') && session.roles.includes('hq_reviewer')
  const capabilityLabels = [
    'talent.review',
    ...(canViewEvidence ? ['talent.evidence'] : []),
  ]
  return {
    actorId: session.actorId,
    actorName: session.principal.displayName,
    roleLabels: roleLabelsFor(session),
    storeScopeLabel: describeStoreScope(session.principal, seed.stores),
    capabilityLabels,
    grantLabels: grants.map(
      (grant) => `${grant.grantId} · ${grant.purpose} · 至 ${grant.expiresAt.slice(0, 10)}`,
    ),
    dualIdentity,
    note: dualIdentity
      ? '当前同时佩戴「老板」与「总部人才专项」两顶帽子；等级仅因 hq_reviewer + talent.review 可见，老板身份本身不提供权限。'
      : canViewEvidence
        ? '当前以总部专项身份查看；talent.review 与 talent.evidence 已分别校验。'
        : '当前可查看等级结论，但未获 talent.evidence，原始证据保持锁定。',
  }
}

function projectCaseSummary(
  seed: SeedState,
  caseData: SeedTalentCase,
  calculation: TalentCalculation,
): TalentCaseSummary {
  const employee = seed.employees.find((item) => item.employeeId === caseData.employeeId)
  const store = seed.stores.find((item) => item.storeId === caseData.storeId)
  const badgeState: DataState | null =
    calculation.dataState === 'insufficient_evidence'
      ? 'insufficient'
      : calculation.dataState === 'incomplete'
        ? 'unknown'
        : null
  return {
    caseId: caseData.caseId,
    title: CASE_KIND_LABELS[caseData.kind],
    kind: caseData.kind,
    kindLabel: CASE_KIND_LABELS[caseData.kind],
    employeeName: employee?.displayName ?? caseData.employeeId,
    storeId: caseData.storeId,
    storeName: store?.name ?? caseData.storeId,
    periodLabel: `${caseData.periodStart} ～ ${caseData.periodEnd}`,
    dataState: calculation.dataState,
    dataStateLabel: TALENT_DATA_STATE_LABELS[calculation.dataState],
    badgeState,
    badgeLabel: badgeState === null ? null : TALENT_DATA_STATE_LABELS[calculation.dataState],
    gradeLabel:
      calculation.final === null
        ? '—'
        : `${formatScore(calculation.final)} / ${formatGrade(calculation.suggestedGrade)}`,
    reviewState: caseData.expectedReviewState,
    reviewStateLabel: TALENT_REVIEW_STATE_LABELS[caseData.expectedReviewState],
  }
}

function projectCase(
  seed: SeedState,
  caseData: SeedTalentCase,
  access: TalentAccessEvaluation,
  now: string,
): TalentCaseProjection {
  const calculation = calculateTalentSuggestion(caseData.inputs, {
    counterNotObserved: caseData.counterNotObserved,
    expected: {
      participation: caseData.expectedScores.participation,
      solution: caseData.expectedScores.solution,
      alignment: caseData.expectedScores.alignment,
      fulfilment: caseData.expectedScores.fulfilment,
      meeting: caseData.expectedScores.meeting,
      result: caseData.expectedScores.result,
      final: caseData.expectedScores.final,
      grade: caseData.expectedGrade,
    },
  })
  const summary = projectCaseSummary(seed, caseData, calculation)
  const evidence = projectEvidence(caseData, access.canViewEvidence)
  return {
    ...summary,
    note: caseData.note,
    eligibility: calculation.eligibility,
    inputs: projectInputRows(caseData.inputs),
    calculation,
    resultInputs: projectResultInputs(caseData.inputs, calculation),
    evidence,
    review: projectReview(caseData, calculation, evidence, now),
  }
}

function scenarioGap(): GapExplanation {
  return {
    missing: '当前场景不是人才专项场景',
    reason:
      '种子场景与 P-TALENT 不匹配，没有可读取的人才样例数据；不使用其他场景的数据替代。',
    reasonKind: 'synthetic_unavailable',
    owner: '演示者通过顶栏把场景切换为「人才专项复核」。',
    workaround: '切换场景会重新加载 SCN-TALENT；未保存内容按现有确认流程处理。',
  }
}

export function loadTalentPage(options: TalentPageLoadOptions): TalentPageLoadResult {
  const { seed, ctx, query = {} } = options
  const requestedCaseId = query.caseId?.trim() ?? ''
  const access = evaluateTalentAccess(seed, ctx, {
    caseId: requestedCaseId === '' ? null : requestedCaseId,
  })
  if (!access.allowed || access.session === null) {
    if (access.session === null) {
      return {
        status: 'error',
        failure: access.failure ?? talentAccessFailure(ctx),
      }
    }
    return { status: 'denied', access }
  }

  const session = access.session
  const talentData = readTalentData(seed)
  const header = projectAccessHeader(seed, session, access.canViewEvidence)
  if (talentData === null) {
    return {
      status: 'ready',
      data: {
        scenarioActive: false,
        scenarioId: seed.scenarioId,
        clock: seed.clock,
        access: header,
        cases: [],
        selected: null,
        denialDemos: TALENT_DENIAL_DEMOS,
        seedNotes: [],
        scenarioGap: scenarioGap(),
      },
    }
  }

  const visibleCases = talentData.cases.filter((caseData) =>
    session.storeIds.includes(caseData.storeId),
  )
  const projected = visibleCases.map((caseData) => projectCase(seed, caseData, access, ctx.now))
  const selected =
    requestedCaseId !== ''
      ? (projected.find((candidate) => candidate.caseId === requestedCaseId) ?? null)
      : (projected.find((candidate) => candidate.caseId === talentData.primaryCaseId) ??
        projected[0] ??
        null)

  return {
    status: 'ready',
    data: {
      scenarioActive: true,
      scenarioId: seed.scenarioId,
      clock: seed.clock,
      access: header,
      cases: projected,
      selected,
      denialDemos: TALENT_DENIAL_DEMOS,
      seedNotes: talentData.notes,
      scenarioGap: null,
    },
  }
}

export function submitTalentReview(
  ctx: RequestContext,
  context: TalentReviewStateContext,
  action: TalentReviewActionInput,
): ServiceResult<TalentReviewRecord> {
  if (context.evidenceExpired && action.targetState !== 'needs_reassessment') {
    return failure(
      'RESOURCE_EXPIRED',
      '关键证据已过期，当前评级暂停；请先转待重审并补足证据',
      ctx.requestId,
      { nextStep: '先转 needs_reassessment，补足证据后再复核' },
    )
  }

  const transition = validateTalentAssessmentReviewTransition(
    context.currentState,
    action.targetState,
  )
  if (!transition.ok) {
    return failure(
      'VALIDATION_ERROR',
      `当前状态「${TALENT_REVIEW_STATE_LABELS[context.currentState]}」不能直接转为「${TALENT_REVIEW_STATE_LABELS[action.targetState]}」`,
      ctx.requestId,
      { fields: ['reviewState'] },
    )
  }

  const reason = action.reason?.trim() ?? ''
  const evidenceIds = [...new Set(action.evidenceMeetingIds ?? [])]
  let confirmedScore: number | null = null
  let confirmedGrade: Grade | null = null
  let recordedEvidence: readonly Id[] = evidenceIds

  if (action.targetState === 'reviewed') {
    if (context.suggestedGrade === null) {
      return failure('INSUFFICIENT_EVIDENCE', '没有可复核的建议等级', ctx.requestId, {
        nextStep: '先补齐资格与维度',
      })
    }
    const distinctEvidence = countDistinctEvidenceMeetings(evidenceIds)
    if (distinctEvidence < 2 || distinctEvidence > 3) {
      return failure(
        'VALIDATION_ERROR',
        '复核必须关联 2～3 条来自不同会议的证据',
        ctx.requestId,
        { fields: ['evidenceMeetingIds'] },
      )
    }
    confirmedGrade = action.confirmedGrade ?? context.suggestedGrade
    const isOverride = confirmedGrade !== context.suggestedGrade
    if (isOverride && reason === '') {
      return failure('VALIDATION_ERROR', '人工调级必须填写理由', ctx.requestId, {
        fields: ['reason'],
      })
    }
    confirmedScore = context.originalScore
  } else if (action.targetState === 'needs_reassessment') {
    if (reason === '') {
      return failure('VALIDATION_ERROR', '转待重审必须填写原因', ctx.requestId, {
        fields: ['reason'],
      })
    }
    confirmedScore = null
    confirmedGrade = null
    recordedEvidence = evidenceIds
  } else {
    confirmedScore = null
    confirmedGrade = null
    recordedEvidence = evidenceIds
  }

  const record: TalentReviewRecord = {
    originalScore: context.originalScore,
    originalGrade: context.originalGrade ?? context.suggestedGrade,
    confirmedScore,
    confirmedGrade,
    originalState: context.currentState,
    currentState: action.targetState,
    operatorId: ctx.actorId,
    reason:
      reason === ''
        ? `状态流转：${TALENT_REVIEW_STATE_LABELS[context.currentState]} → ${TALENT_REVIEW_STATE_LABELS[action.targetState]}`
        : reason,
    evidenceMeetingIds: recordedEvidence,
    decidedAt: ctx.now,
    preset: false,
    revision: context.currentRevision + 1,
  }
  return success(record, ctx.requestId, record.revision)
}
