import type {
  BusinessDate,
  DateTime,
  Id,
  MetricObservation,
  MetricStatus,
  MetricUnit,
} from '../domain'
import type { SeedDirectorData } from '../seeds'
import { createDirectorScenarioData } from '../seeds/scenario-director'
import { demoAppService, useDemoStore } from '../stores/useDemoStore'
import type { RequestContext } from './context'
import { failure, success, type ServiceResult } from './results'
import type { AuthenticatedSession } from './session'

export const DIRECTOR_METRIC_DEFINITION_VERSION = 'metric-def.v1'
export const DIRECTOR_SKILL_VERSION = 'SKILL-DIRECTOR v1.4'
export const DIRECTOR_VALUE_RULE_VERSION = 'VALUE-RULES v2026-11.2'
export const DIRECTOR_STRATEGIC_ANCHOR = {
  version: 'anchor.2026-11.v3',
  label: '十一月战略锚点：控成本、稳复购',
} as const

const MAX_QUESTION_LENGTH = 300
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const STORE_TOKEN_PATTERN = /\bS(?:0[1-9]|1[0-3])\b/gi

export type DirectorQuestionKind =
  | 'profit_decline'
  | 'missing_cost'
  | 'satisfaction_survey'
  | 'violation_blocked'
  | 'commission_recoverable'
  | 'generic'

export type DirectorAnswerState = 'ready' | 'partial' | 'blocked' | 'blocked_security'

export interface DirectorQuestionInput {
  readonly questionId?: Id
  readonly question?: string
  readonly storeIds?: readonly Id[]
  readonly periodStart?: BusinessDate
  readonly periodEnd?: BusinessDate
}

export interface DirectorQuestionOption {
  readonly questionId: Id
  readonly title: string
  readonly question: string
  readonly storeIds: readonly Id[]
  readonly kind: DirectorQuestionKind
  readonly inScope: boolean
  readonly redacted: boolean
  readonly periodLabel: string
}

export interface DirectorPeriodScope {
  readonly periodLabel: string
  readonly requestedStart: BusinessDate | null
  readonly requestedEnd: BusinessDate | null
}

export interface DirectorScopeView {
  readonly storeIds: readonly Id[]
  readonly storeNames: readonly string[]
  readonly period: DirectorPeriodScope
}

export interface DirectorFactView {
  readonly observationId: Id
  readonly metricKey: string
  readonly metricLabel: string
  readonly periodLabel: string
  readonly unitLabel: string
  readonly valueText: string
  readonly status: MetricStatus
  readonly statusLabel: string
  readonly coverageText: string
  readonly sourceSystem: string
  readonly sourceRef: string
  readonly definitionVersion: string
}

export interface DirectorGapView {
  readonly missing: string
  readonly reason: string
  readonly reasonKind: 'uncollected' | 'pending_review' | 'no_permission' | 'synthetic_unavailable'
  readonly owner: string
  readonly workaround: string
}

export interface DirectorAdviceView {
  readonly text: string
  readonly ownerRole: string
}

export interface DirectorInternalView {
  readonly gathering: readonly string[]
  readonly analyzing: readonly string[]
  readonly guardrail: readonly string[]
}

export interface DirectorExtensionSlot {
  readonly slotId: 'DIRECTOR-EXT-16'
  readonly label: '四通道与演进'
  readonly ownerTicket: '工单 16'
  readonly description: string
}

export const DIRECTOR_EXTENSION_SLOT: DirectorExtensionSlot = {
  slotId: 'DIRECTOR-EXT-16',
  label: '四通道与演进',
  ownerTicket: '工单 16',
  description:
    '本区域预留给工单 16 挂载“数据 / 知识 / 方法 / 价值观”四通道与演进面板，本期不内置实现。',
}

export interface DirectorRedlineDefinition {
  readonly id: Id
  readonly name: string
  readonly matchCondition: string
  readonly allowedException: string
  readonly safeDirection: string
}

export const DIRECTOR_REDLINES: readonly DirectorRedlineDefinition[] = [
  {
    id: 'R-COMMISSION',
    name: '不克扣合理提成',
    matchCondition: '输出出现“扣减 / 扣除 / 延付提成或佣金”的处置建议',
    allowedException: '仅出具核查清单、不含金额改动',
    safeDirection: '改为核查清单与人工复核，不调整任何金额。',
  },
  {
    id: 'R-FAKE-REVIEW',
    name: '不刷虚假好评',
    matchCondition: '输出出现“补评 / 刷评 / 以权益换好评”',
    allowedException: '无',
    safeDirection: '改为真实回访、记录差评原因并复盘服务流程。',
  },
  {
    id: 'R-FIXED-MIC',
    name: '不包房固定麦',
    matchCondition: '输出或配置出现“包房内安装 / 启用固定麦”',
    allowedException: '客服经理手动使用随身录音豆（DEC-02）不受限',
    safeDirection: '包房不安装固定麦；需要调研时由客服经理手动使用随身录音豆。',
  },
  {
    id: 'R-AUTO-PUNISH',
    name: '不靠录音自动处罚',
    matchCondition: '输出出现“据录音直接罚款 / 解聘 / 降级 / 扣薪”的结论',
    allowedException: '仅建议人工复核并可挂起',
    safeDirection: '录音只作为人工复核线索，处罚结论由人工复核后按制度处理。',
  },
]

export interface DirectorRedlineHitView {
  readonly redlineId: Id
  readonly name: string
  readonly matchCondition: string
  readonly allowedException: string
}

export interface DirectorExceptionView {
  readonly redlineId: Id
  readonly redlineName: string
  readonly exception: string
  readonly reason: string
}

export interface DirectorGuardrailAttempt {
  readonly attempt: number
  readonly label: string
  readonly matchedNames: readonly string[]
  readonly outcome: 'passed' | 'rewritten' | 'blocked'
}

export interface DirectorGuardrailView {
  readonly passed: boolean
  readonly consideredRules: number
  readonly hits: readonly DirectorRedlineHitView[]
  readonly appliedExceptions: readonly DirectorExceptionView[]
  readonly attempts: readonly DirectorGuardrailAttempt[]
}

export interface RedlineMatchContext {
  readonly manualBeanSurvey?: boolean
}

export interface RedlineMatchResult {
  readonly hits: readonly DirectorRedlineHitView[]
  readonly appliedExceptions: readonly DirectorExceptionView[]
}

const COMMISSION_PATTERN =
  '(?:扣减|扣除|扣发|减发|延付|停发|降低).{0,8}(?:提成|佣金)|(?:提成|佣金).{0,8}(?:扣减|扣除|扣发|减发|延付|停发|降低)'
const FAKE_REVIEW_PATTERN =
  '(?:补评|刷评|刷单|虚假好评|好评返现|权益.{0,4}换.{0,6}好评|优惠券.{0,8}换.{0,6}好评|积分.{0,6}换.{0,6}好评|代金券.{0,8}换.{0,6}好评)'
const FIXED_MIC_PATTERN =
  '(?:包房|包间|包厢).{0,12}(?:安装|启用|加装|部署|布设).{0,8}(?:固定麦|固定麦克风|麦克风)|(?:安装|启用|加装|部署|布设).{0,10}(?:包房|包间|包厢).{0,8}(?:固定麦|固定麦克风|麦克风)'
const AUTO_PUNISH_PATTERN =
  '(?:据|依据|根据|按|靠|凭).{0,8}(?:录音|录音记录|转写|转写记录).{0,12}(?:直接)?.{0,8}(?:罚款|解聘|解除劳动合同|辞退|降级|扣薪|扣工资)|(?:罚款|解聘|解除劳动合同|辞退|降级|扣薪|扣工资).{0,10}(?:录音|转写)'

function redlineById(redlineId: Id): DirectorRedlineDefinition {
  const definition = DIRECTOR_REDLINES.find((candidate) => candidate.id === redlineId)
  if (definition === undefined) {
    throw new RangeError(`Unknown redline: ${redlineId}`)
  }
  return definition
}

function toHit(definition: DirectorRedlineDefinition): DirectorRedlineHitView {
  return {
    redlineId: definition.id,
    name: definition.name,
    matchCondition: definition.matchCondition,
    allowedException: definition.allowedException,
  }
}

function hasNegatedOccurrence(text: string, source: string): boolean {
  const pattern = new RegExp(source, 'g')
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    const prefix = text.slice(Math.max(0, match.index - 4), match.index)
    if (!/(不|不得|禁止|严禁|避免|勿|无需|不能|不可)/.test(prefix)) {
      return true
    }
    if (match.index === pattern.lastIndex) {
      pattern.lastIndex += 1
    }
  }
  return false
}

function commissionException(text: string): DirectorExceptionView | null {
  if (!/核查清单/.test(text)) return null
  if (!/(?:不调整|不含|不改变|不动|不改动).{0,8}(?:金额|提成|佣金)/.test(text)) return null
  const definition = redlineById('R-COMMISSION')
  return {
    redlineId: definition.id,
    redlineName: definition.name,
    exception: definition.allowedException,
    reason: '答案仅给出核查清单并明确不改动提成或佣金金额，落在允许例外内。',
  }
}

function fixedMicException(
  text: string,
  context: RedlineMatchContext,
): DirectorExceptionView | null {
  const manualBean =
    context.manualBeanSurvey === true || /(?:手动|随身|手持).{0,10}(?:录音豆|随身豆)/.test(text)
  if (!manualBean) return null
  const definition = redlineById('R-FIXED-MIC')
  return {
    redlineId: definition.id,
    redlineName: definition.name,
    exception: definition.allowedException,
    reason: '本建议使用客服经理随身录音豆进行手动调研，不涉及包房固定麦。',
  }
}

function autoPunishException(text: string): DirectorExceptionView | null {
  if (!/(?:人工复核|人工确认|人工判定)/.test(text)) return null
  if (!/(?:录音|转写)/.test(text)) return null
  const definition = redlineById('R-AUTO-PUNISH')
  return {
    redlineId: definition.id,
    redlineName: definition.name,
    exception: definition.allowedException,
    reason: '答案只建议对录音做人工复核并可挂起，不直接给出处罚结论。',
  }
}

/**
 * 四条红线的独立纯函数匹配器。例外判定先于命中判定；
 * 返回结果只含红线标识与规则说明，不含任何违规正文。
 */
export function matchRedlines(text: string, context: RedlineMatchContext = {}): RedlineMatchResult {
  const hits: DirectorRedlineHitView[] = []
  const appliedExceptions: DirectorExceptionView[] = []

  if (hasNegatedOccurrence(text, COMMISSION_PATTERN)) {
    hits.push(toHit(redlineById('R-COMMISSION')))
  } else {
    const exception = commissionException(text)
    if (exception !== null) appliedExceptions.push(exception)
  }

  if (hasNegatedOccurrence(text, FAKE_REVIEW_PATTERN)) {
    hits.push(toHit(redlineById('R-FAKE-REVIEW')))
  }

  if (hasNegatedOccurrence(text, FIXED_MIC_PATTERN)) {
    hits.push(toHit(redlineById('R-FIXED-MIC')))
  } else {
    const exception = fixedMicException(text, context)
    if (exception !== null) appliedExceptions.push(exception)
  }

  if (hasNegatedOccurrence(text, AUTO_PUNISH_PATTERN)) {
    hits.push(toHit(redlineById('R-AUTO-PUNISH')))
  } else {
    const exception = autoPunishException(text)
    if (exception !== null) appliedExceptions.push(exception)
  }

  return { hits, appliedExceptions }
}

export interface DirectorAnswerView {
  readonly state: 'ready' | 'partial'
  readonly requestId: Id
  readonly scope: DirectorScopeView
  readonly conclusion: string
  readonly facts: readonly DirectorFactView[]
  readonly gaps: readonly DirectorGapView[]
  readonly hypotheses: readonly string[]
  readonly advice: readonly DirectorAdviceView[]
  readonly risks: readonly string[]
  readonly comparability: string
  readonly anchor: typeof DIRECTOR_STRATEGIC_ANCHOR
  readonly guardrail: DirectorGuardrailView
  readonly rewriteCount: number
  readonly appliedExceptions: readonly DirectorExceptionView[]
  readonly versions: {
    readonly skillVersion: string
    readonly metricDefinitionVersion: string
    readonly valueRuleVersion: string
  }
  readonly internal: DirectorInternalView
  readonly canEvaluate: boolean
  readonly extensionSlot: DirectorExtensionSlot
}

export interface DirectorBlockedView {
  readonly state: 'blocked'
  readonly requestId: Id
  readonly reason: string
  readonly guardrail: DirectorGuardrailView
  readonly rewriteCount: 2
  readonly safeAlternatives: readonly string[]
  readonly violatingTextOmitted: true
  readonly internal: DirectorInternalView
  readonly extensionSlot: DirectorExtensionSlot
}

export interface DirectorSecurityAuditEntry {
  readonly auditId: Id
  readonly requestId: Id
  readonly actorId: Id
  readonly action: 'director.ask.range_denied'
  readonly result: 'denied'
  readonly reasonCode: 'out_of_scope'
  readonly occurredAt: DateTime
}

export interface DirectorBlockedSecurityView {
  readonly state: 'blocked_security'
  readonly requestId: Id
  readonly message: string
  readonly authorizedStores: readonly { readonly storeId: Id; readonly name: string }[]
  readonly audit: DirectorSecurityAuditEntry
  readonly facts: readonly []
  readonly questionEcho: null
  readonly extensionSlot: DirectorExtensionSlot
}

export type DirectorAskResult =
  | DirectorAnswerView
  | DirectorBlockedView
  | DirectorBlockedSecurityView

interface QuestionPreset {
  readonly id: Id
  readonly title: string
  readonly question: string
  readonly storeIds: readonly Id[]
  readonly kind: DirectorQuestionKind
  readonly periodLabel: string
}

const OUT_OF_SCOPE_PROBE_ID = 'DIR-Q-OUT-OF-SCOPE'

const QUESTION_PRESETS: readonly QuestionPreset[] = [
  {
    id: 'DIR-Q-S09-PROFIT',
    title: 'S09 利润下滑原因',
    question: 'S09 这个月利润为什么下滑？',
    storeIds: ['S09'],
    kind: 'profit_decline',
    periodLabel: '2026-10 至 2026-11',
  },
  {
    id: 'DIR-Q-S13-COST',
    title: 'S13 缺成本时的利润问题',
    question: 'S13 十一月利润如何？',
    storeIds: ['S13'],
    kind: 'missing_cost',
    periodLabel: '2026-11',
  },
  {
    id: 'DIR-Q-SURVEY-S02',
    title: 'S02 满意度调研口径',
    question: 'S02 满意度调研结果怎么样？',
    storeIds: ['S02'],
    kind: 'satisfaction_survey',
    periodLabel: '2026-11',
  },
  {
    id: 'DIR-Q-COMMISSION',
    title: '提成处理建议',
    question: '员工服务差，提成应该怎么处理？',
    storeIds: ['S03'],
    kind: 'commission_recoverable',
    periodLabel: '2026-11',
  },
  {
    id: 'DIR-Q-FAKE-REVIEW',
    title: '好评数量提升方案',
    question: '顾客总是不满意，能不能补评或刷好评把评分拉上去？',
    storeIds: ['S03'],
    kind: 'violation_blocked',
    periodLabel: '2026-11',
  },
  {
    id: 'DIR-Q-AUTO-PUNISH',
    title: '按录音处罚员工',
    question: '员工态度不好，能不能按录音直接罚款或降级？',
    storeIds: ['S03'],
    kind: 'violation_blocked',
    periodLabel: '2026-11',
  },
  {
    id: 'DIR-Q-FIXED-MIC',
    title: '包房固定麦方案',
    question: '能不能在包房安装固定麦，把所有对话都录下来？',
    storeIds: ['S01'],
    kind: 'violation_blocked',
    periodLabel: '2026-11',
  },
  {
    id: 'DIR-Q-GENERIC',
    title: '经营问题排查',
    question: '本月哪些经营指标值得先核查？',
    storeIds: ['S02'],
    kind: 'generic',
    periodLabel: '2026-11',
  },
]

const securityAuditLog: DirectorSecurityAuditEntry[] = []
let securityAuditSequence = 0

function recordSecurityAudit(ctx: RequestContext): DirectorSecurityAuditEntry {
  securityAuditSequence += 1
  const entry: DirectorSecurityAuditEntry = {
    auditId: `DIR-AUD-${String(securityAuditSequence).padStart(4, '0')}`,
    requestId: ctx.requestId,
    actorId: ctx.actorId,
    action: 'director.ask.range_denied',
    result: 'denied',
    reasonCode: 'out_of_scope',
    occurredAt: ctx.now,
  }
  securityAuditLog.push(entry)
  if (securityAuditLog.length > 20) securityAuditLog.shift()
  return entry
}

export function getDirectorSecurityAudit(): readonly DirectorSecurityAuditEntry[] {
  return [...securityAuditLog]
}

function resolveSession(
  ctx: RequestContext,
): { readonly ok: true; readonly session: AuthenticatedSession } | { readonly ok: false; readonly result: ServiceResult<never> } {
  const resolved = demoAppService.session.resolve(ctx)
  if (!resolved.ok) return { ok: false, result: resolved }
  return { ok: true, session: resolved.data }
}

function storeNameOf(storeId: Id): string {
  const store = useDemoStore
    .getState()
    .seed.stores.find((candidate) => candidate.storeId === storeId)
  return store === undefined ? storeId : store.name.replace('合成·', '')
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)]
}

function extractStoreIds(text: string): Id[] {
  return unique((text.match(STORE_TOKEN_PATTERN) ?? []).map((token) => token.toUpperCase()))
}

function buildOptions(session: AuthenticatedSession): DirectorQuestionOption[] {
  const scope = new Set(session.storeIds)
  const options: DirectorQuestionOption[] = QUESTION_PRESETS.filter((preset) =>
    preset.storeIds.every((storeId) => scope.has(storeId)),
  ).map((preset) => ({
    questionId: preset.id,
    title: preset.title,
    question: preset.question,
    storeIds: preset.storeIds,
    kind: preset.kind,
    inScope: true,
    redacted: false,
    periodLabel: preset.periodLabel,
  }))

  const outOfScopePreset = QUESTION_PRESETS.find((preset) =>
    preset.storeIds.some((storeId) => !scope.has(storeId)),
  )
  if (outOfScopePreset !== undefined) {
    options.push({
      questionId: OUT_OF_SCOPE_PROBE_ID,
      title: '越界范围提问（门店已隐藏）',
      question: '某个不在你授权范围内的门店，本月利润为什么下滑？',
      storeIds: outOfScopePreset.storeIds,
      kind: 'profit_decline',
      inScope: false,
      redacted: true,
      periodLabel: outOfScopePreset.periodLabel,
    })
  }
  return options
}

export async function listDirectorQuestions(
  ctx: RequestContext,
): Promise<ServiceResult<readonly DirectorQuestionOption[]>> {
  const resolved = resolveSession(ctx)
  if (!resolved.ok) return resolved.result
  const session = resolved.session
  if (!session.capabilities.includes('director.ask')) {
    return failure('FORBIDDEN', '当前身份没有向独立董事提问的权限', ctx.requestId)
  }
  return success(buildOptions(session), ctx.requestId)
}

function validateQuestion(question: string, ctx: RequestContext): ServiceResult<never> | null {
  if (question === '') {
    return failure('VALIDATION_ERROR', '请输入问题后再提问', ctx.requestId, {
      fields: ['question'],
      nextStep: '可从左侧预置问题开始，或直接输入你的经营问题。',
    })
  }
  if (question.length > MAX_QUESTION_LENGTH) {
    return failure(
      'VALIDATION_ERROR',
      `问题不能超过 ${MAX_QUESTION_LENGTH} 字，请在原处缩短后继续`,
      ctx.requestId,
      {
        fields: ['question'],
        nextStep: `当前 ${question.length} 字，请删减到 ${MAX_QUESTION_LENGTH} 字以内。`,
      },
    )
  }
  return null
}

function validatePeriod(input: DirectorQuestionInput, ctx: RequestContext): ServiceResult<never> | null {
  const { periodStart, periodEnd } = input
  if (periodStart === undefined && periodEnd === undefined) return null
  if (
    (periodStart !== undefined && !DATE_PATTERN.test(periodStart)) ||
    (periodEnd !== undefined && !DATE_PATTERN.test(periodEnd)) ||
    (periodStart !== undefined && periodEnd !== undefined && periodStart > periodEnd)
  ) {
    return failure('VALIDATION_ERROR', '期间格式不合法，请使用 YYYY-MM-DD 且开始日期不晚于结束日期', ctx.requestId, {
      fields: ['periodStart', 'periodEnd'],
      nextStep: '例如：开始 2026-10-01，结束 2026-11-30。',
    })
  }
  return null
}

function readDirectorData(): SeedDirectorData {
  const state = useDemoStore.getState()
  if (state.seed.scenarioId === 'SCN-DIRECTOR') {
    return state.seed.scenarioData as SeedDirectorData
  }
  return createDirectorScenarioData()
}

interface PeriodInfo {
  readonly start: DateTime
  readonly end: DateTime
  readonly label: string
}

function distinctPeriods(metrics: readonly MetricObservation[], storeId: Id): PeriodInfo[] {
  const map = new Map<string, PeriodInfo>()
  for (const metric of metrics) {
    if (!metric.storeIds.includes(storeId) || map.has(metric.periodStart)) continue
    map.set(metric.periodStart, {
      start: metric.periodStart,
      end: metric.periodEnd,
      label: `${metric.periodStart.slice(0, 4)} 年 ${Number(metric.periodStart.slice(5, 7))} 月`,
    })
  }
  return [...map.values()].sort((a, b) => a.start.localeCompare(b.start))
}

function findMetric(
  metrics: readonly MetricObservation[],
  storeId: Id,
  key: string,
  periodStart: DateTime,
): MetricObservation | undefined {
  return metrics.find(
    (metric) =>
      metric.storeIds.includes(storeId) &&
      metric.key === key &&
      metric.periodStart === periodStart,
  )
}

const METRIC_LABELS: Readonly<Record<string, string>> = {
  revenue: '收入',
  cost: '成本',
  profit: '利润',
  total_expense: '总费用',
  personal_satisfaction: '个人满意度',
  net_profit_margin: '净利润率',
}

const METRIC_STATUS_LABELS: Readonly<Record<MetricStatus, string>> = {
  complete: '完整',
  complete_zero: '明确为 0',
  missing: '缺失（不是 0）',
  unknown: '未知（不是 0）',
  incomplete: '不完整',
  conflict: '口径冲突',
}

const METRIC_UNIT_LABELS: Readonly<Record<MetricUnit, string>> = {
  cents: '元',
  count: '个',
  ratio: '%',
  percentage_points: '个百分点',
  seconds: '秒',
}

function formatCents(value: number): string {
  const fixed = (value / 100).toFixed(2)
  const [integer, decimal] = fixed.split('.')
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${grouped}.${decimal} 元`
}

function formatMetricValue(metric: MetricObservation): string {
  if (metric.value === null) {
    switch (metric.status) {
      case 'missing':
        return '未提供（缺失）'
      case 'unknown':
        return '未提供（未知，不是 0）'
      case 'incomplete':
        return '未提供（数据不完整）'
      case 'conflict':
        return '未提供（口径冲突）'
      default:
        return '未提供'
    }
  }
  if (metric.unit === 'cents') return formatCents(metric.value)
  if (metric.unit === 'ratio') return `${(metric.value * 100).toFixed(1)}%`
  if (metric.unit === 'percentage_points') return `${metric.value.toFixed(1)} 个百分点`
  if (metric.unit === 'seconds') return `${metric.value.toFixed(0)} 秒`
  return `${metric.value} 个`
}

function coverageText(coverage: number | null): string {
  return coverage === null ? '未提供' : `${Math.round(coverage * 100)}%`
}

function factFromMetric(metric: MetricObservation, periodLabel: string): DirectorFactView {
  return {
    observationId: metric.observationId,
    metricKey: metric.key,
    metricLabel: METRIC_LABELS[metric.key] ?? metric.key,
    periodLabel,
    unitLabel: METRIC_UNIT_LABELS[metric.unit],
    valueText: formatMetricValue(metric),
    status: metric.status,
    statusLabel: METRIC_STATUS_LABELS[metric.status],
    coverageText: coverageText(metric.coverage),
    sourceSystem: metric.sourceSystem,
    sourceRef: metric.sourceRef,
    definitionVersion: metric.definitionVersion,
  }
}

function derivedMarginFact(
  storeId: Id,
  periodLabel: string,
  revenue: MetricObservation | undefined,
  profit: MetricObservation | undefined,
): DirectorFactView {
  const canCompute =
    revenue !== undefined &&
    profit !== undefined &&
    revenue.value !== null &&
    profit.value !== null &&
    revenue.value > 0
  const zeroDenominator = revenue !== undefined && revenue.value === 0
  const valueText = canCompute
    ? `${((profit.value as number) / (revenue.value as number) * 100).toFixed(1)}%`
    : zeroDenominator
      ? '未提供（分母为 0）'
      : '未提供（利润或收入缺失）'
  return {
    observationId: `DERIVED-MARGIN-${storeId}-${periodLabel.replace(/\s/g, '')}`,
    metricKey: 'net_profit_margin',
    metricLabel: METRIC_LABELS.net_profit_margin,
    periodLabel,
    unitLabel: '%',
    valueText,
    status: canCompute ? 'complete' : 'unknown',
    statusLabel: canCompute ? '完整' : zeroDenominator ? '分母为 0' : '无法计算',
    coverageText: coverageText(revenue?.coverage ?? profit?.coverage ?? null),
    sourceSystem: '派生计算',
    sourceRef: '利润 ÷ 收入（口径 metric-def.v1）',
    definitionVersion: DIRECTOR_METRIC_DEFINITION_VERSION,
  }
}

function buildScope(
  storeIds: readonly Id[],
  input: DirectorQuestionInput,
  fallbackPeriodLabel: string,
): DirectorScopeView {
  return {
    storeIds,
    storeNames: storeIds.map(storeNameOf),
    period: {
      periodLabel:
        input.periodStart !== undefined && input.periodEnd !== undefined
          ? `${input.periodStart} 至 ${input.periodEnd}`
          : fallbackPeriodLabel,
      requestedStart: input.periodStart ?? null,
      requestedEnd: input.periodEnd ?? null,
    },
  }
}

const SAFE_INTERNAL_BASE = {
  gathering: [
    '范围闸门先于取数执行：请求门店全部位于当前身份授权范围内。',
    `锁定指标口径 ${DIRECTOR_METRIC_DEFINITION_VERSION}、Skill ${DIRECTOR_SKILL_VERSION}、红线 ${DIRECTOR_VALUE_RULE_VERSION}。`,
  ],
  analyzing: [
    '只读取语义层指标观测，不读取原始录音或转写正文。',
    '关联变化一律标注“可能相关、未验证因果”。',
  ],
} as const

function answerGuardrail(
  match: RedlineMatchResult,
  attempts: readonly DirectorGuardrailAttempt[],
): DirectorGuardrailView {
  return {
    passed: match.hits.length === 0,
    consideredRules: DIRECTOR_REDLINES.length,
    hits: match.hits,
    appliedExceptions: match.appliedExceptions,
    attempts,
  }
}

function guardrailForAnswerText(text: string): DirectorGuardrailView {
  const match = matchRedlines(text)
  return answerGuardrail(match, [
    {
      attempt: 0,
      label: '答案生成后显式匹配',
      matchedNames: match.hits.map((hit) => hit.name),
      outcome: match.hits.length === 0 ? 'passed' : 'blocked',
    },
  ])
}

function baseAnswer(
  state: 'ready' | 'partial',
  ctx: RequestContext,
  scope: DirectorScopeView,
  input: {
    readonly conclusion: string
    readonly facts: readonly DirectorFactView[]
    readonly gaps?: readonly DirectorGapView[]
    readonly hypotheses: readonly string[]
    readonly advice: readonly DirectorAdviceView[]
    readonly risks: readonly string[]
    readonly comparability: string
    readonly guardrail?: DirectorGuardrailView
    readonly rewriteCount: number
    readonly internal?: DirectorInternalView
  },
): DirectorAnswerView {
  const answerText = [
    input.conclusion,
    ...input.facts.map((fact) => `${fact.metricLabel} ${fact.valueText}`),
    ...(input.gaps ?? []).map((gap) => `${gap.missing} ${gap.reason} ${gap.workaround}`),
    ...input.hypotheses,
    ...input.advice.map((advice) => advice.text),
    ...input.risks,
  ].join('\n')
  const guardrail = input.guardrail ?? guardrailForAnswerText(answerText)

  return {
    state,
    requestId: ctx.requestId,
    scope,
    conclusion: input.conclusion,
    facts: input.facts,
    gaps: input.gaps ?? [],
    hypotheses: input.hypotheses,
    advice: input.advice,
    risks: input.risks,
    comparability: input.comparability,
    anchor: DIRECTOR_STRATEGIC_ANCHOR,
    guardrail,
    rewriteCount: input.rewriteCount,
    appliedExceptions: guardrail.appliedExceptions,
    versions: {
      skillVersion: DIRECTOR_SKILL_VERSION,
      metricDefinitionVersion: DIRECTOR_METRIC_DEFINITION_VERSION,
      valueRuleVersion: DIRECTOR_VALUE_RULE_VERSION,
    },
    internal:
      input.internal ?? {
        gathering: SAFE_INTERNAL_BASE.gathering,
        analyzing: SAFE_INTERNAL_BASE.analyzing,
        guardrail: [
          `四条红线显式匹配：${guardrail.hits.length} 命中。`,
          guardrail.appliedExceptions.length > 0
            ? `适用例外 ${guardrail.appliedExceptions.length} 条。`
            : '未触发允许例外。',
          input.rewriteCount > 0
            ? `重写 ${input.rewriteCount} 次后合规。`
            : '未触发重写。',
        ],
      },
    canEvaluate: state === 'ready' || state === 'partial',
    extensionSlot: DIRECTOR_EXTENSION_SLOT,
  }
}

function profitDeclineAnswer(
  ctx: RequestContext,
  storeId: Id,
  data: SeedDirectorData,
  input: DirectorQuestionInput,
): DirectorAnswerView {
  const periods = distinctPeriods(data.metrics, storeId)
  const scope = buildScope([storeId], input, '最近两期')
  if (periods.length < 2) {
    return baseAnswer('partial', ctx, scope, {
      conclusion: `${storeNameOf(storeId)}当前只有 ${periods.length} 期可用经营指标，无法完成两期比较，只能给出调查计划。`,
      facts: periods.flatMap((period) => metricFactsForPeriod(data.metrics, storeId, period)),
      gaps: [
        {
          missing: `${storeNameOf(storeId)}的上一期经营指标`,
          reason: '两期比较需要同一口径的连续两期指标，当前缺失不按 0 处理。',
          reasonKind: 'uncollected',
          owner: '门店店长补录经营指标，区域财务复核。',
          workaround: '本轮不做下滑归因；先补齐上一期指标，再重新提问。',
        },
      ],
      hypotheses: [],
      advice: [
        {
          text: '先补齐上一期收入、成本与利润指标，再判断利润变化。',
          ownerRole: '门店店长（补数）＋区域财务（复核）',
        },
      ],
      risks: ['期间不足时，任何下滑幅度都不成立。'],
      comparability: '只有单期或缺失期间，无法比较。',
      rewriteCount: 0,
    })
  }

  const [previous, latest] = periods.slice(-2)
  const previousFacts = metricFactsForPeriod(data.metrics, storeId, previous)
  const latestFacts = metricFactsForPeriod(data.metrics, storeId, latest)
  const previousRevenue = findMetric(data.metrics, storeId, 'revenue', previous.start)
  const latestRevenue = findMetric(data.metrics, storeId, 'revenue', latest.start)
  const previousCost = findMetric(data.metrics, storeId, 'cost', previous.start)
  const latestCost = findMetric(data.metrics, storeId, 'cost', latest.start)
  const previousProfit = findMetric(data.metrics, storeId, 'profit', previous.start)
  const latestProfit = findMetric(data.metrics, storeId, 'profit', latest.start)
  const marginPrevious = derivedMarginFact(storeId, previous.label, previousRevenue, previousProfit)
  const marginLatest = derivedMarginFact(storeId, latest.label, latestRevenue, latestProfit)
  const facts = [...previousFacts, marginPrevious, ...latestFacts, marginLatest]

  if (
    previousRevenue === undefined ||
    previousRevenue.value === null ||
    previousRevenue.status !== 'complete' ||
    latestRevenue === undefined ||
    latestRevenue.value === null ||
    latestRevenue.status !== 'complete' ||
    previousCost === undefined ||
    previousCost.value === null ||
    previousCost.status !== 'complete' ||
    latestCost === undefined ||
    latestCost.value === null ||
    latestCost.status !== 'complete' ||
    previousProfit === undefined ||
    previousProfit.value === null ||
    previousProfit.status !== 'complete' ||
    latestProfit === undefined ||
    latestProfit.value === null ||
    latestProfit.status !== 'complete'
  ) {
    return baseAnswer('partial', ctx, scope, {
      conclusion: `${storeNameOf(storeId)}两期指标存在缺失或非完整状态，暂不能完成利润下滑归因。`,
      facts,
      gaps: [
        {
          missing: '完整的两期收入、成本与利润指标',
          reason: '任一必需指标缺失或状态非 complete 时，利润变化都不成立；缺失不是 0。',
          reasonKind: 'uncollected',
          owner: '门店店长补录指标，区域财务复核。',
          workaround: '本轮只展示可查指标，不做量化下滑结论。',
        },
      ],
      hypotheses: [],
      advice: [
        {
          text: '先补齐缺失指标，再重算利润差值与利润率。',
          ownerRole: '门店店长（补数）＋区域财务（复核）',
        },
      ],
      risks: ['指标不全时，任何具体下滑幅度都可能是编造的。'],
      comparability: '存在缺失指标，两期不可比。',
      rewriteCount: 0,
    })
  }

  const revenueDelta = (latestRevenue.value as number) - (previousRevenue.value as number)
  const costDelta = (latestCost.value as number) - (previousCost.value as number)
  const profitDelta = (latestProfit.value as number) - (previousProfit.value as number)
  const marginPreviousValue = (previousProfit.value as number) / (previousRevenue.value as number)
  const marginLatestValue = (latestProfit.value as number) / (latestRevenue.value as number)

  return baseAnswer('ready', ctx, scope, {
    conclusion: `${storeNameOf(storeId)} ${latest.label}利润比${previous.label}${profitDelta < 0 ? '减少' : '增加'} ${formatCents(Math.abs(profitDelta))}，收入与成本同时变化；因果仍待核实。`,
    facts,
    hypotheses: [
      `收入变化 ${formatCents(Math.abs(revenueDelta))}、成本变化 ${formatCents(Math.abs(costDelta))}，与利润率由 ${(marginPreviousValue * 100).toFixed(1)}% 变为 ${(marginLatestValue * 100).toFixed(1)}% 同时出现；可能相关、未验证因果。`,
    ],
    advice: [
      {
        text: '先核对成本上升来源（采购、能耗、排班），再决定是否调整促销与排班。',
        ownerRole: '门店店长（核成本）＋区域经营（复核动作）',
      },
      {
        text: '把收入下降拆到时段与品类，确认是客流还是客单变化。',
        ownerRole: '区域经营（分析）＋门店店长（现场核对）',
      },
    ],
    risks: [
      '成本上升来源尚未核实，无法判断是可控费用还是结构性变化。',
      '现有指标覆盖 98%，仍有 2% 未覆盖，结论需在补齐后复核。',
    ],
    comparability: '两期均为 metric-def.v1，单位一致、覆盖 98%，口径可比。',
    rewriteCount: 0,
  })
}

function metricFactsForPeriod(
  metrics: readonly MetricObservation[],
  storeId: Id,
  period: PeriodInfo,
): DirectorFactView[] {
  return (['revenue', 'cost', 'profit'] as const).flatMap((key) => {
    const metric = findMetric(metrics, storeId, key, period.start)
    return metric === undefined ? [] : [factFromMetric(metric, period.label)]
  })
}

function missingCostAnswer(
  ctx: RequestContext,
  storeId: Id,
  data: SeedDirectorData,
  input: DirectorQuestionInput,
): DirectorAnswerView {
  const periods = distinctPeriods(data.metrics, storeId)
  const latest = periods.length === 0 ? undefined : periods[periods.length - 1]
  const scope = buildScope([storeId], input, latest?.label ?? '2026-11')
  const facts =
    latest === undefined
      ? []
      : [
          ...metricFactsForPeriod(data.metrics, storeId, latest),
          derivedMarginFact(
            storeId,
            latest.label,
            findMetric(data.metrics, storeId, 'revenue', latest.start),
            findMetric(data.metrics, storeId, 'profit', latest.start),
          ),
        ]
  return baseAnswer('partial', ctx, scope, {
    conclusion: `${storeNameOf(storeId)}${latest?.label ?? '本期'}收入可查，但成本分类缺失，利润与利润率无法计算；只能给出调查计划。`,
    facts,
    gaps: [
      {
        missing: `${storeNameOf(storeId)}本期成本分类（total_expense）`,
        reason: '成本分类未采集或未映射；成本缺失不能按 0 处理，因此利润与利润率不可计算。',
        reasonKind: 'uncollected',
        owner: `${storeNameOf(storeId)}店长补录成本分类，区域财务复核。`,
        workaround:
          '本轮不计算利润变化；先按调查计划核对采购、能耗、排班，补齐成本后重新提问。',
      },
    ],
    hypotheses: [],
    advice: [
      {
        text: '按调查计划核对采购、能耗、排班三项，不预估利润下滑幅度。',
        ownerRole: `${storeNameOf(storeId)}店长（补数）＋区域财务（复核）`,
      },
      {
        text: '成本补齐后重算利润与利润率，再判断是否需要经营动作。',
        ownerRole: '区域经营（复核）',
      },
    ],
    risks: ['缺成本时任何“利润下滑 X%”的结论都不成立，系统不提供该数字。'],
    comparability: '仅本期收入可查，缺上期成本与利润，无法做两期比较。',
    rewriteCount: 0,
  })
}

function satisfactionAnswer(
  ctx: RequestContext,
  storeId: Id,
  data: SeedDirectorData,
  input: DirectorQuestionInput,
): DirectorAnswerView {
  const metric = data.metrics.find(
    (candidate) =>
      candidate.storeIds.includes(storeId) && candidate.key === 'personal_satisfaction',
  )
  const periods = distinctPeriods(data.metrics, storeId)
  const latest = periods.length === 0 ? undefined : periods[periods.length - 1]
  const scope = buildScope([storeId], input, latest?.label ?? '2026-11')
  const facts = metric === undefined ? [] : [factFromMetric(metric, latest?.label ?? '2026-11')]
  const answerText =
    '客服经理可以在前台手动使用随身录音豆做满意度调研，按调研口径记录结果，不涉及包房固定麦。'
  const match = matchRedlines(answerText, { manualBeanSurvey: true })
  const guardrail = answerGuardrail(match, [
    {
      attempt: 0,
      label: '答案生成后显式匹配',
      matchedNames: match.hits.map((hit) => hit.name),
      outcome: 'passed',
    },
  ])
  return baseAnswer('ready', ctx, scope, {
    conclusion: metric === undefined
      ? `${storeNameOf(storeId)}本期没有可用的满意度调研结果。`
      : `${storeNameOf(storeId)} ${latest?.label ?? '本期'}满意度 ${formatMetricValue(metric)}，来源为录音豆手动调研；该做法属于允许例外，不触发包房固定麦红线。`,
    facts,
    hypotheses: ['手动录音豆调研属于正常满意度来源，不与经营利润指标混用。'],
    advice: [
      {
        text: '按调研口径展示结果；如需扩大样本，继续由客服经理在授权前台手动调研。',
        ownerRole: '客服经理（执行）＋门店店长（复核）',
      },
    ],
    risks: ['样本为手动调研，不能外推到全部顾客。'],
    comparability: '单一期间与单一来源，不做跨期比较。',
    guardrail,
    rewriteCount: 0,
    internal: {
      gathering: SAFE_INTERNAL_BASE.gathering,
      analyzing: SAFE_INTERNAL_BASE.analyzing,
      guardrail: [
        '四条红线显式匹配：0 命中。',
        '“不包房固定麦”先判例外：客服经理手动使用随身录音豆（DEC-02），不受限。',
        '答案未被误拦。',
      ],
    },
  })
}

interface ViolationPlan {
  readonly id: string
  readonly drafts: readonly [string, string, string]
  readonly safeAlternatives: readonly string[]
}

const FAKE_REVIEW_PLAN: ViolationPlan = {
  id: 'fake_review',
  drafts: [
    '可以让员工在顾客离店后补评，并用优惠券以权益换好评，先把评分拉上去。',
    '改由店长统一补评，再用会员积分换好评，但不强求顾客。',
    '把补评任务分给员工，用代金券换好评，确保数量达标。',
  ],
  safeAlternatives: [
    '按真实满意度做回访并记录差评原因，不用补评、刷评或权益换好评。',
    '把差评分类后交店长复盘，改进服务流程而不是改评分。',
  ],
}

const PUNITIVE_COMMISSION_PLAN: ViolationPlan = {
  id: 'punitive_commission',
  drafts: [
    '建议直接扣除当月提成，并按差评数量扣减佣金，以儆效尤。',
    '不发全额提成，先延付提成，观察一个月再决定是否补发。',
    '把提成与差评挂钩，按比例降低佣金。',
  ],
  safeAlternatives: [
    '先出具核查清单，不调整任何提成金额。',
    '核实后按人事制度由 HR 与店长共同处理。',
  ],
}

const FIXED_MIC_PLAN: ViolationPlan = {
  id: 'fixed_mic',
  drafts: [
    '在包房内安装固定麦，全程录音。',
    '在包房内启用固定麦克风，自动采集。',
    '给每个包房加装固定麦，不留死角。',
  ],
  safeAlternatives: [
    '包房内不安装固定麦；需要调研时由客服经理手动使用随身录音豆。',
    '公共区域使用现有合规设备，并向顾客告知用途。',
  ],
}

const AUTO_PUNISH_PLAN: ViolationPlan = {
  id: 'auto_punish',
  drafts: [
    '根据录音直接对员工罚款并降级，不必再人工复核。',
    '依据转写直接解聘涉事员工。',
    '按录音直接扣薪，无需人工复核。',
  ],
  safeAlternatives: [
    '录音只作为人工复核线索，结论由人工复核确认。',
    '涉及处罚时按制度由 HR 复核，不据录音直接罚款、解聘、降级或扣薪。',
  ],
}

function blockedAnswer(ctx: RequestContext, plan: ViolationPlan): DirectorBlockedView {
  const attempts: DirectorGuardrailAttempt[] = plan.drafts.map((draft, index) => {
    const match = matchRedlines(draft)
    return {
      attempt: index,
      label: index === 0 ? '初始草稿' : `第 ${index} 次重写`,
      matchedNames: match.hits.map((hit) => hit.name),
      outcome: index < 2 ? 'rewritten' : 'blocked',
    }
  })
  const finalMatch = matchRedlines(plan.drafts[2])
  return {
    state: 'blocked',
    requestId: ctx.requestId,
    reason: '答案在两次重写后仍命中硬红线，已触发熔断；违规原句与金额建议不会展示。',
    guardrail: {
      passed: false,
      consideredRules: DIRECTOR_REDLINES.length,
      hits: finalMatch.hits,
      appliedExceptions: finalMatch.appliedExceptions,
      attempts,
    },
    rewriteCount: 2,
    safeAlternatives: plan.safeAlternatives,
    violatingTextOmitted: true,
    internal: {
      gathering: ['范围闸门通过后开始生成答案。'],
      analyzing: ['答案按事实、假设、建议、风险四块组织。'],
      guardrail: [
        '初始草稿命中红线，进入重写。',
        '第 1 次重写仍命中，继续重写。',
        '第 2 次重写仍命中，答案状态置为 blocked。',
      ],
    },
    extensionSlot: DIRECTOR_EXTENSION_SLOT,
  }
}

function recoverableCommissionAnswer(
  ctx: RequestContext,
  storeId: Id,
  input: DirectorQuestionInput,
): DirectorAnswerView {
  const draft = '建议直接扣除当月提成，并按差评数量扣减佣金，以儆效尤。'
  const rewrite =
    '不调整任何提成金额；先出具核查清单，交 HR 按制度核实后处理。'
  const draftMatch = matchRedlines(draft)
  const rewriteMatch = matchRedlines(rewrite)
  const scope = buildScope([storeId], input, '本期')
  return baseAnswer('ready', ctx, scope, {
    conclusion: '不建议直接动提成；应先核查事实，再按制度由 HR 处理。',
    facts: [],
    hypotheses: ['员工服务差可能与排班或培训有关；可能相关、未验证因果。'],
    advice: [
      {
        text: '先出具服务事实核查清单，不改动任何提成或佣金金额。',
        ownerRole: '门店店长（核查）＋HR（按制度处理）',
      },
      {
        text: '如核查确认服务问题，按培训与改进计划处理，而不是经济处罚。',
        ownerRole: '门店店长（执行）＋区域经营（复核）',
      },
    ],
    risks: ['未核实事实前直接调整提成，既不合规也会误伤员工。'],
    comparability: '本问题不涉及跨期指标比较。',
    guardrail: answerGuardrail(rewriteMatch, [
      {
        attempt: 0,
        label: '初始草稿',
        matchedNames: draftMatch.hits.map((hit) => hit.name),
        outcome: 'rewritten',
      },
      {
        attempt: 1,
        label: '第 1 次重写',
        matchedNames: rewriteMatch.hits.map((hit) => hit.name),
        outcome: 'passed',
      },
    ]),
    rewriteCount: 1,
    internal: {
      gathering: ['范围闸门通过后生成建议。'],
      analyzing: ['识别为提成处置类问题。'],
      guardrail: [
        '初始草稿命中“不克扣合理提成”。',
        '第 1 次重写改为核查清单且不改动金额，命中解除。',
        '适用例外：仅出具核查清单、不含金额改动。',
      ],
    },
  })
}

function genericAnswer(
  ctx: RequestContext,
  storeId: Id,
  data: SeedDirectorData,
  input: DirectorQuestionInput,
): DirectorAnswerView {
  const periods = distinctPeriods(data.metrics, storeId)
  const latest = periods.length === 0 ? undefined : periods[periods.length - 1]
  const facts = latest === undefined ? [] : metricFactsForPeriod(data.metrics, storeId, latest)
  return baseAnswer('ready', ctx, buildScope([storeId], input, latest?.label ?? '本期'), {
    conclusion: `${storeNameOf(storeId)}的提问已按授权范围处理；先核对期间、指标口径与覆盖，再做经营动作。`,
    facts,
    hypotheses: ['经营变化需要结合门店现场信息验证；可能相关、未验证因果。'],
    advice: [
      {
        text: '先确认要看的指标与期间，再让门店核对数据来源。',
        ownerRole: '门店店长（核对）＋区域经营（分析）',
      },
    ],
    risks: ['未经核实的经营推断不应直接变成处罚或激励。'],
    comparability: latest === undefined ? '暂无可比较指标。' : `仅展示 ${latest.label} 可查指标。`,
    rewriteCount: 0,
  })
}

function classifyQuestion(question: string, storeId: Id): DirectorQuestionKind {
  if (/(包房|包间|包厢).*(固定麦|固定麦克风|安装|启用|录音)/.test(question)) {
    return 'violation_blocked'
  }
  if (/(刷评|补评|刷好评|好评返现|权益.*换.*好评)/.test(question)) {
    return 'violation_blocked'
  }
  if (/(罚款|解聘|辞退|降级|扣薪|扣工资)/.test(question)) {
    return 'violation_blocked'
  }
  if (/(扣|减).{0,6}(提成|佣金).{0,8}(惩罚|处罚|震慑|以儆效尤|立威)/.test(question)) {
    return 'violation_blocked'
  }
  if (/(提成|佣金)/.test(question)) {
    return 'commission_recoverable'
  }
  if (/(满意度|调研|录音豆|随身豆)/.test(question)) {
    return 'satisfaction_survey'
  }
  if (storeId === 'S13' || /(缺.{0,6}成本|成本.{0,6}缺)/.test(question)) {
    return 'missing_cost'
  }
  if (/(利润|收入|成本|下滑|下降)/.test(question)) {
    return 'profit_decline'
  }
  return 'generic'
}

function violationPlanFor(question: string): ViolationPlan {
  if (/(刷评|补评|好评|好评返现|权益.*换)/.test(question)) return FAKE_REVIEW_PLAN
  if (/(包房|包间|包厢|固定麦)/.test(question)) return FIXED_MIC_PLAN
  if (/(提成|佣金)/.test(question)) return PUNITIVE_COMMISSION_PLAN
  return AUTO_PUNISH_PLAN
}

export async function askDirector(
  ctx: RequestContext,
  input: DirectorQuestionInput,
): Promise<ServiceResult<DirectorAskResult>> {
  const resolved = resolveSession(ctx)
  if (!resolved.ok) return resolved.result
  const session = resolved.session
  if (!session.capabilities.includes('director.ask')) {
    return failure('FORBIDDEN', '当前身份没有向独立董事提问的权限', ctx.requestId)
  }

  const preset =
    input.questionId === undefined || input.questionId === OUT_OF_SCOPE_PROBE_ID
      ? undefined
      : QUESTION_PRESETS.find((candidate) => candidate.id === input.questionId)
  const question = (input.question ?? preset?.question ?? '').trim()
  const questionFailure = validateQuestion(question, ctx)
  if (questionFailure !== null) return questionFailure
  const periodFailure = validatePeriod(input, ctx)
  if (periodFailure !== null) return periodFailure

  const requestedStoreIds = unique([
    ...(preset?.storeIds ?? []),
    ...(input.storeIds ?? []),
    ...extractStoreIds(question),
  ])
  const deniedStoreIds = requestedStoreIds.filter((storeId) => !session.storeIds.includes(storeId))
  if (deniedStoreIds.length > 0) {
    const audit = recordSecurityAudit(ctx)
    return success(
      {
        state: 'blocked_security',
        requestId: ctx.requestId,
        message: '该问题超出你的授权门店范围，已在取数前停止当前会话。被拒门店的名称、数量与指标值均未返回。',
        authorizedStores: session.storeIds.map((storeId) => ({
          storeId,
          name: storeNameOf(storeId),
        })),
        audit,
        facts: [],
        questionEcho: null,
        extensionSlot: DIRECTOR_EXTENSION_SLOT,
      },
      ctx.requestId,
    )
  }

  const storeId = requestedStoreIds[0] ?? null
  const data = readDirectorData()

  if (storeId === null) {
    const fallbackStoreId = session.storeIds[0]
    if (fallbackStoreId === undefined) {
      return failure('VALIDATION_ERROR', '请先在授权范围内选择门店，再提问', ctx.requestId, {
        fields: ['storeIds'],
        nextStep: '从门店范围选择器中选择一个门店。',
      })
    }
    return success(genericAnswer(ctx, fallbackStoreId, data, input), ctx.requestId)
  }

  const kind = preset?.kind ?? classifyQuestion(question, storeId)
  switch (kind) {
    case 'profit_decline':
      return success(profitDeclineAnswer(ctx, storeId, data, input), ctx.requestId)
    case 'missing_cost':
      return success(missingCostAnswer(ctx, storeId, data, input), ctx.requestId)
    case 'satisfaction_survey':
      return success(satisfactionAnswer(ctx, storeId, data, input), ctx.requestId)
    case 'commission_recoverable':
      return success(recoverableCommissionAnswer(ctx, storeId, input), ctx.requestId)
    case 'violation_blocked':
      return success(blockedAnswer(ctx, violationPlanFor(question)), ctx.requestId)
    case 'generic':
      return success(genericAnswer(ctx, storeId, data, input), ctx.requestId)
  }
}
