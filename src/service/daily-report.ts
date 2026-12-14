import type {
  Capability,
  ConfirmationSnapshot,
  DailyReport,
  Id,
  ReportField,
  ReportSection,
  ReportState,
  ReportSubmission,
  ServiceErrorCode,
  SubmissionResult,
  ValueSource,
} from '../domain'
import { DAILY_REPORT_TRANSITIONS, validateDailyReportTransition } from '../domain'
import { failure, success, type ServiceFailureResult, type ServiceResult } from './results'
import type { AuthenticatedSession } from './session'

export const DAILY_REPORT_TEMPLATE_VERSION = 'daily-template.v1'
export const REPORT_MAX_SECTION_LENGTH = 2000
export const REPORT_TAKEOVER_WINDOW_DAYS = 180

export const REPORT_SECTION_ORDER: readonly ReportSection[] = [
  'overview',
  'business',
  'hygiene',
  'staff_overall',
  'customer_feedback',
  'actions_taken',
  'pending_items',
]

export const REQUIRED_REPORT_SECTIONS: readonly ReportSection[] = [
  'overview',
  'actions_taken',
  'pending_items',
]

export const REPORT_SECTION_LABELS: Readonly<Record<ReportSection, string>> = {
  overview: '概况',
  business: '经营',
  hygiene: '卫生',
  staff_overall: '员工整体',
  customer_feedback: '顾客反馈',
  actions_taken: '已采取动作',
  pending_items: '待处理事项',
}

export const SOURCE_LABELS: Readonly<Record<ValueSource, string>> = {
  evidence_projection: '证据投影',
  metric_snapshot: '指标快照',
  manual: '人工补记',
}

export const REPORT_STATE_LABELS: Readonly<Record<ReportState, string>> = {
  draft: '草稿',
  awaiting_confirmation: '待确认',
  ready: '已确认待提交',
  submitting: '提交中',
  submitted: '已提交',
  failed: '提交失败',
  submission_unknown: '提交结果未知',
}

// 状态卡只讲“你现在能做什么”，不要求店长记住状态名。
export const REPORT_STATE_GUIDANCE: Readonly<Record<ReportState, string>> = {
  draft: '继续补全七段内容；点“检查”会定位缺项，检查通过才进入待确认。',
  awaiting_confirmation: '先打开“预览确认”核对门店、业务日、模板与七段全文；确认需要你手动点击。',
  ready: '这一版已锁定，可以提交到 OA；提交前内容只读。',
  submitting: '正在发送，页面只读，等待 Mock OA 返回结果。',
  submitted: '已送达 OA，审批仍在 OA 中“待审批”；本系统不接管审批。',
  failed: '明确失败：原因与已填内容都保留；修改后要重新检查、预览、确认再提交。',
  submission_unknown: '结果未知：只能先“查回执”，没有“重新发送”；查清前不要重发。',
}

export function allowedNextReportStates(state: ReportState): readonly ReportState[] {
  return DAILY_REPORT_TRANSITIONS.transitions[state]
}

export function reportRecordKey(storeId: Id, businessDate: string): string {
  return `${storeId}|${businessDate}|daily`
}

export function reportIdempotencyKey(report: DailyReport): string {
  return `${report.reportId}::rev${report.revision}`
}

export function getReportField(report: DailyReport, section: ReportSection): ReportField | null {
  return report.fields.find((field) => field.section === section) ?? null
}

export function getReportFieldText(report: DailyReport, section: ReportSection): string | null {
  return getReportField(report, section)?.text ?? null
}

function hasText(text: string | null): boolean {
  return text !== null && text.trim() !== ''
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)]
}

function collectSourceIds(fields: readonly ReportField[]): Id[] {
  return unique(fields.flatMap((field) => field.sourceIds))
}

function collectSourceVersions(fields: readonly ReportField[]): string[] {
  return unique(fields.flatMap((field) => field.sourceVersions))
}

function computePayloadHash(
  report: DailyReport,
  sourceIds: readonly Id[],
  sourceVersions: readonly string[],
): string {
  const canonical = JSON.stringify({
    reportId: report.reportId,
    revision: report.revision,
    storeId: report.storeId,
    businessDate: report.businessDate,
    templateVersion: report.templateVersion,
    gapNote: report.gapNote,
    limitedScopeConfirmed: report.limitedScopeConfirmed,
    fields: REPORT_SECTION_ORDER.map((section) => {
      const field = report.fields.find((candidate) => candidate.section === section)
      return {
        section,
        text: field?.text ?? null,
        source: field?.source ?? 'manual',
      }
    }),
    sourceIds,
    sourceVersions,
  })
  let hash = 2166136261
  for (let index = 0; index < canonical.length; index += 1) {
    hash ^= canonical.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return `ph_${(hash >>> 0).toString(16).padStart(8, '0')}`
}

function dayDifference(fromBusinessDate: string, toBusinessDate: string): number {
  const fromMs = Date.parse(`${fromBusinessDate}T00:00:00Z`)
  const toMs = Date.parse(`${toBusinessDate}T00:00:00Z`)
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return Number.NaN
  return Math.floor((toMs - fromMs) / 86_400_000)
}

export interface ReportGapSummary {
  readonly missingSections: readonly ReportSection[]
  readonly missingRequiredSections: readonly ReportSection[]
  readonly collectedFieldCount: number
  readonly needsGapNote: boolean
  readonly needsLimitedScope: boolean
}

export function summarizeReportGaps(report: DailyReport): ReportGapSummary {
  const missingSections = report.fields
    .filter((field) => !hasText(field.text))
    .map((field) => field.section)
  const missingRequiredSections = REQUIRED_REPORT_SECTIONS.filter(
    (section) => !hasText(getReportFieldText(report, section)),
  )
  const collectedFieldCount = report.fields.filter(
    (field) => field.source !== 'manual' && hasText(field.text),
  ).length
  return {
    missingSections,
    missingRequiredSections,
    collectedFieldCount,
    needsGapNote: collectedFieldCount === 0,
    needsLimitedScope: collectedFieldCount === 0,
  }
}

export type ReportOutcomeBranchKey =
  | 'accepted'
  | 'rejected'
  | 'template' | 'identity' | 'transient'
  | 'unknown_then_accepted'
  | 'unknown_then_not_received'
  | 'still_unknown'
  | 'returned_then_correction'
  | 'source_withdrawn'
  | 'takeover'
  | 'future_day_denied'
  | 'cross_store_denied'

export interface ReportBranchDenial {
  readonly code: 'VALIDATION_ERROR' | 'NOT_FOUND'
  readonly message: string
  readonly fields?: readonly string[]
}

export interface ReportOutcomeFixture {
  readonly key: ReportOutcomeBranchKey
  readonly title: string
  readonly whatHappened: string
  readonly stateBecomes: string
  readonly pageHint: string
  readonly nextStep: string
  readonly expectedSubmissionResult: SubmissionResult | null
  readonly requiresIdempotencyKey: boolean
  readonly denial: ReportBranchDenial | null
}

// 预置分支与 PRD 结果样例一一对应；每张卡固定四行讲解口径。
export const REPORT_OUTCOME_FIXTURES: readonly ReportOutcomeFixture[] = [
  {
    key: 'accepted',
    title: '正常提交并接收',
    whatHappened: '确认的快照原样提交，Mock OA 接收并返回 accepted。',
    stateBecomes: 'submitted（OA 审批仍为 pending）',
    pageHint: '显示 OA 单号与“审批：待审批”，不显示“审批通过”。',
    nextStep: '无需重发；等待 OA 审批结果。',
    expectedSubmissionResult: 'accepted',
    requiresIdempotencyKey: true,
    denial: null,
  },
  {
    key: 'rejected',
    title: '明确拒绝',
    whatHappened: 'HTTP 成功但 OA 业务明确拒绝（内容不符合模板）。',
    stateBecomes: 'failed（保留旧尝试，不覆盖历史）',
    pageHint: '按模板／身份映射／内容／暂态分类说明失败原因，已填内容保留。',
    nextStep: '修改内容 → 重新检查 → 重新预览确认 → 再提交。',
    expectedSubmissionResult: 'rejected',
    requiresIdempotencyKey: false,
    denial: null,
  },
  {
    key: 'template', title: '模板版本不匹配', whatHappened: 'OA 已更新模板，当前版本被明确拒绝。',
    stateBecomes: 'failed', pageHint: '保留内容，核对模板。', nextStep: '同步模板后重新检查和确认。',
    expectedSubmissionResult: 'rejected', requiresIdempotencyKey: false, denial: null,
  },
  {
    key: 'identity', title: '作者映射失败', whatHappened: 'OA 未找到确认人的人员映射。',
    stateBecomes: 'failed', pageHint: '需要管理员核对人员映射。', nextStep: '修复映射后重新检查确认。',
    expectedSubmissionResult: 'rejected', requiresIdempotencyKey: false, denial: null,
  },
  {
    key: 'transient', title: '临时限流，明确未接收', whatHappened: 'OA 明确返回未接收，没有生成业务单。',
    stateBecomes: 'failed', pageHint: '允许同键重试。', nextStep: '内容不变时按原确认重试。',
    expectedSubmissionResult: 'not_received', requiresIdempotencyKey: true, denial: null,
  },
  {
    key: 'unknown_then_accepted',
    title: '超时未知后查到已接收',
    whatHappened: '提交后网络超时，无法确定是否送达；随后查回执得到 accepted。',
    stateBecomes: 'submission_unknown → submitted',
    pageHint: '未知阶段只有“查回执”，没有“重新发送”。',
    nextStep: '点击“查回执”；确认 accepted 后补成已提交。',
    expectedSubmissionResult: 'accepted',
    requiresIdempotencyKey: true,
    denial: null,
  },
  {
    key: 'unknown_then_not_received',
    title: '回执查询为未收到',
    whatHappened: '提交结果未知；回执查询明确返回 not_received。',
    stateBecomes: 'submission_unknown → failed',
    pageHint: '只有“明确未收到”才解锁同键重试，不提供盲重发。',
    nextStep: '用同一幂等键重试（内容未改动），或修改后重新确认。',
    expectedSubmissionResult: 'not_received',
    requiresIdempotencyKey: true,
    denial: null,
  },
  {
    key: 'still_unknown',
    title: '仍未知，先查回执',
    whatHappened: '多次查回执仍无明确结果。',
    stateBecomes: 'submission_unknown（保持）',
    pageHint: '保持未知并给人工核查指引；不随时间自动变成“未接收”。',
    nextStep: '按幂等键联系 OA 管理员人工核查，不要重发。',
    expectedSubmissionResult: 'unknown',
    requiresIdempotencyKey: true,
    denial: null,
  },
  {
    key: 'returned_then_correction',
    title: 'OA 退回与更正',
    whatHappened: 'OA 审批退回，旧提交与旧确认保留只读。',
    stateBecomes: 'submitted（审批 returned）→ 更正稿 revision +1 回到 draft',
    pageHint: '更正稿复用同一 reportId，旧快照与旧作者不变。',
    nextStep: '创建更正稿 → 修改 → 重新确认 → 再提交。',
    expectedSubmissionResult: null,
    requiresIdempotencyKey: false,
    denial: null,
  },
  {
    key: 'source_withdrawn',
    title: '来源撤回',
    whatHappened: '来源依据被撤回，草稿引用的版本失效。',
    stateBecomes: 'ready / awaiting_confirmation → draft（确认失效）',
    pageHint: '提示补齐来源；不把已撤回内容继续发送。',
    nextStep: '补齐来源或改写为人工补记并说明范围有限，再重新确认。',
    expectedSubmissionResult: null,
    requiresIdempotencyKey: false,
    denial: null,
  },
  {
    key: 'takeover',
    title: '接任与历史补填',
    whatHappened: '现任店长接手本店 180 天内的历史未提交草稿。',
    stateBecomes: 'draft（旧确认清除，revision +1）',
    pageHint: '记录接任原因；旧提交不改写。确认与 OA 作者映射为当前确认者。',
    nextStep: '填写接任原因 → 接手 → 重新确认后再提交。',
    expectedSubmissionResult: null,
    requiresIdempotencyKey: false,
    denial: null,
  },
  {
    key: 'future_day_denied',
    title: '未来日期拒绝',
    whatHappened: '请求为未来业务日生成日报。',
    stateBecomes: '无（不新建、不变更）',
    pageHint: 'VALIDATION_ERROR，定位到业务日字段。',
    nextStep: '选择当前业务日或更早日期。',
    expectedSubmissionResult: null,
    requiresIdempotencyKey: false,
    denial: {
      code: 'VALIDATION_ERROR',
      message: '不能为未来业务日填写日报。',
      fields: ['businessDate'],
    },
  },
  {
    key: 'cross_store_denied',
    title: '跨店访问拒绝',
    whatHappened: '店长读取其他门店的日报。',
    stateBecomes: '无（不泄露存在性）',
    pageHint: '统一 NOT_FOUND，与“不存在”使用同一提示。',
    nextStep: '返回本店日报；跨店需求走授权流程。',
    expectedSubmissionResult: null,
    requiresIdempotencyKey: false,
    denial: {
      code: 'NOT_FOUND',
      message: '记录不存在或当前不可查看。',
    },
  },
]

interface ReportRecord {
  report: DailyReport
  confirmations: ConfirmationSnapshot[]
  submissions: ReportSubmission[]
}

type AdapterOutcome = 'accepted' | 'rejected' | 'unknown'
type ReceiptOutcome = 'accepted' | 'not_received' | 'unknown'
type RejectionKind = 'template' | 'identity' | 'content' | 'transient'

const FIXTURE_SECTION_TEXT: Readonly<Record<ReportSection, string | null>> = {
  overview: '预置示例：已核对当班现场情况。',
  business: '预置示例：当日客流与客单已按合成指标核对。',
  hygiene: '预置示例：前厅与后厨卫生巡检通过。',
  staff_overall: '预置示例：当班人员状态正常。',
  customer_feedback: '预置示例：顾客反馈已逐条核实。',
  actions_taken: '预置示例：已安排复查。',
  pending_items: '预置示例：等待设备恢复验证。',
}

const FIXTURE_GAP_NOTE =
  '预置示例：当日没有可用的已复核采集投影与合成指标，填写范围有限。'

export interface DailyReportEditResult {
  readonly report: DailyReport
  readonly confirmationInvalidated: boolean
}

export interface DailyReportSubmitResult {
  readonly report: DailyReport
  readonly submission: ReportSubmission
  readonly reused: boolean
}

export interface DailyReportReceiptResult {
  readonly report: DailyReport
  readonly submission: ReportSubmission
  readonly outcome: ReceiptOutcome
  readonly manualCheckGuidance: string | null
}

export interface DailyReportCorrectionResult {
  readonly report: DailyReport
  readonly previousSubmission: ReportSubmission | null
}

export interface OpenDailyReportInput {
  readonly storeId: Id
  readonly businessDate: string
  readonly currentBusinessDate: string
}

export interface TakeOverReportInput {
  readonly reason: string
  readonly currentBusinessDate: string
}

export interface CreateDailyReportEngineInput {
  readonly seedReport: DailyReport
}

function createEmptyReport(storeId: Id, businessDate: string, actorId: Id): DailyReport {
  const fields: ReportField[] = REPORT_SECTION_ORDER.map((section): ReportField => ({
    section,
    text: null,
    source: 'manual',
    sourceIds: [],
    sourceVersions: [],
    manualNote: null,
  }))
  return {
    reportId: `DAY-${storeId}-${businessDate.replaceAll('-', '')}`,
    storeId,
    businessDate,
    reportType: 'daily',
    templateVersion: DAILY_REPORT_TEMPLATE_VERSION,
    fields,
    gapNote: null,
    limitedScopeConfirmed: false,
    state: 'draft',
    createdBy: actorId,
    lastEditedBy: actorId,
    takeoverReason: null,
    correctionOfSubmissionId: null,
    confirmationId: null,
    currentSubmissionId: null,
    oaApproval: 'unknown',
    revision: 1,
  }
}

export class DailyReportEngine {
  private readonly baseDraft: DailyReport
  private readonly records = new Map<string, ReportRecord>()
  private activeKey: string
  private adapterOutcome: AdapterOutcome = 'accepted'
  private receiptOutcome: ReceiptOutcome = 'accepted'
  private rejectionKind: RejectionKind = 'content'
  private notice: string | null = null
  private lastFailure: ServiceFailureResult | null = null
  private lastBranchKey: ReportOutcomeBranchKey | null = null
  private confirmationSequence = 0

  constructor(input: CreateDailyReportEngineInput) {
    this.baseDraft = clone(input.seedReport)
    const key = reportRecordKey(this.baseDraft.storeId, this.baseDraft.businessDate)
    this.records.set(key, {
      report: clone(this.baseDraft),
      confirmations: [],
      submissions: [],
    })
    this.activeKey = key
  }

  // 本地原型：只保存已写入引擎的内容和模拟回执，不存音频。
  private storageKey = ''
  private storageVersion: string | null = null

  restoreLocal(actorId: string): void {
    this.storageKey = 'fde.daily.v1.' + JSON.stringify([actorId,this.activeKey,this.baseDraft.templateVersion])
    try {
      this.storageVersion = localStorage.getItem(this.storageKey)
      if (!this.storageVersion) return
      const data = JSON.parse(this.storageVersion)
      const record: ReportRecord = data.record
      if (record.report.reportId !== this.baseDraft.reportId ||
          record.report.storeId !== this.baseDraft.storeId ||
          record.report.businessDate !== this.baseDraft.businessDate ||
          record.report.templateVersion !== this.baseDraft.templateVersion ||
          !Array.isArray(record.report.fields) || !Array.isArray(record.confirmations) ||
          !Array.isArray(record.submissions)) throw Error()
      this.records.set(this.activeKey,record)
      this.confirmationSequence = data.sequence
      this.receiptOutcome = data.receipt
      this.rejectionKind = data.rejection
      this.lastBranchKey = data.branch
      this.notice = '已恢复本机保存的日报与模拟回执。' + (data.notice || '')
      this.lastFailure = data.failure
    } catch { this.notice = '本机日报不可读取，请检查浏览器存储。' }
  }

  localIsCurrent(): boolean {
    try { return localStorage.getItem(this.storageKey) === this.storageVersion }
    catch { return true }
  }

  saveLocal(): boolean {
    if (!this.storageKey || !this.localIsCurrent()) return false
    try {
      const value = JSON.stringify({record:this.activeRecord(),sequence:this.confirmationSequence,
        receipt:this.receiptOutcome,rejection:this.rejectionKind,branch:this.lastBranchKey,
        notice:this.notice?.replace(/^已恢复本机保存的日报与模拟回执。/,''),failure:this.lastFailure})
      localStorage.setItem(this.storageKey,value)
      this.storageVersion = value
      return true
    } catch { return false }
  }

  getReport(): DailyReport {
    return this.activeRecord().report
  }

  getConfirmations(): readonly ConfirmationSnapshot[] {
    return this.activeRecord().confirmations
  }

  getSubmissions(): readonly ReportSubmission[] {
    return this.activeRecord().submissions
  }

  getCurrentSubmission(): ReportSubmission | null {
    return this.currentSubmission(this.activeRecord())
  }

  getCurrentConfirmation(): ConfirmationSnapshot | null {
    return this.validConfirmation(this.activeRecord())
  }

  getNotice(): string | null {
    return this.notice
  }

  getLastFailure(): ServiceFailureResult | null {
    return this.lastFailure
  }

  getLastBranchKey(): ReportOutcomeBranchKey | null {
    return this.lastBranchKey
  }

  canRetryCurrent(): boolean {
    const record = this.activeRecord()
    if (record.report.state !== 'failed') return false
    const submission = this.currentSubmission(record)
    if (submission === null) return false
    if (submission.result !== 'not_received') return false
    return this.validConfirmation(record) !== null
  }

  openDailyReport(
    session: AuthenticatedSession,
    input: OpenDailyReportInput,
  ): ServiceResult<DailyReport> {
    const denial = this.denial(session, 'report.edit', input.storeId)
    if (denial !== null) return this.fail(denial)
    if (input.businessDate > input.currentBusinessDate) {
      return this.fail(
        failure('VALIDATION_ERROR', '不能为未来业务日填写日报。', session.requestId, {
          fields: ['businessDate'],
          nextStep: `请选择 ${input.currentBusinessDate} 或更早的业务日。`,
        }),
      )
    }
    const key = reportRecordKey(input.storeId, input.businessDate)
    let record = this.records.get(key)
    if (record === undefined) {
      record = {
        report: createEmptyReport(input.storeId, input.businessDate, session.actorId),
        confirmations: [],
        submissions: [],
      }
      this.records.set(key, record)
    }
    if (key !== this.activeKey || (!this.storageVersion && this.notice === null)) {
      this.lastFailure = null
      this.notice = '同店同日只有一份逻辑日报；多次进入是同一 reportId 的多个 revision。'
    }
    this.activeKey = key
    return success(record.report, session.requestId, record.report.revision)
  }

  editReportDraft(
    session: AuthenticatedSession,
    input: { readonly section: ReportSection; readonly text: string },
  ): ServiceResult<DailyReportEditResult> {
    return this.applyContentChange(session, (report) => {
      if (input.text.length > REPORT_MAX_SECTION_LENGTH) {
        return failure('VALIDATION_ERROR', '单段内容超过字数上限。', session.requestId, {
          fields: [input.section],
          nextStep: `每段最多 ${REPORT_MAX_SECTION_LENGTH} 字，请删减后再保存。`,
        })
      }
      const fields: ReportField[] = report.fields.map((field): ReportField => {
        if (field.section !== input.section) return field
        return {
          ...field,
          text: input.text.trim() === '' ? null : input.text,
          source: 'manual',
        }
      })
      return { fields }
    })
  }

  editReportGapNote(
    session: AuthenticatedSession,
    input: { readonly text: string },
  ): ServiceResult<DailyReportEditResult> {
    return this.applyContentChange(session, () => ({
      gapNote: input.text.trim() === '' ? null : input.text,
    }))
  }

  setLimitedScopeConfirmed(
    session: AuthenticatedSession,
    input: { readonly confirmed: boolean },
  ): ServiceResult<DailyReportEditResult> {
    return this.applyContentChange(session, () => ({
      limitedScopeConfirmed: input.confirmed,
    }))
  }

  validateReportDraft(session: AuthenticatedSession): ServiceResult<DailyReport> {
    const record = this.activeRecord()
    const denial = this.denial(session, 'report.edit', record.report.storeId)
    if (denial !== null) return this.fail(denial)
    const state = record.report.state
    if (state !== 'draft' && state !== 'awaiting_confirmation') {
      return this.fail(
        failure('VALIDATION_ERROR', '当前状态不需要重复检查。', session.requestId, {
          fields: ['state'],
          nextStep:
            state === 'ready'
              ? '已确认的版本需先修改内容回到草稿，再重新检查。'
              : '请先完成当前状态的动作。',
        }),
      )
    }

    const missingRequired = REQUIRED_REPORT_SECTIONS.filter(
      (section) => !hasText(getReportFieldText(record.report, section)),
    )
    if (missingRequired.length > 0) {
      return this.fail(
        failure('VALIDATION_ERROR', '必填段落仍未填写，不能进入待确认。', session.requestId, {
          fields: [...missingRequired],
          missing: missingRequired.map((section) => REPORT_SECTION_LABELS[section]),
          nextStep: '请补齐“概况 / 已采取动作 / 待处理事项”；系统不会自动填“无”。',
        }),
      )
    }

    const gaps = summarizeReportGaps(record.report)
    if (gaps.needsGapNote && !hasText(record.report.gapNote)) {
      return this.fail(
        failure('VALIDATION_ERROR', '当前没有采集数据，必须说明“范围有限”。', session.requestId, {
          fields: ['gapNote'],
          nextStep: '请填写范围有限的说明；缺口不能隐藏。',
        }),
      )
    }
    if (gaps.needsLimitedScope && !record.report.limitedScopeConfirmed) {
      return this.fail(
        failure('VALIDATION_ERROR', '当前没有采集数据，需要勾选“确认范围有限”。', session.requestId, {
          fields: ['limitedScopeConfirmed'],
          nextStep: '请确认本次填写基于有限范围。',
        }),
      )
    }

    if (state === 'draft') {
      const transition = validateDailyReportTransition(state, 'awaiting_confirmation')
      if (!transition.ok) {
        return this.fail(failure('VALIDATION_ERROR', transition.message, session.requestId))
      }
    }
    record.report = { ...record.report, state: 'awaiting_confirmation' }
    this.lastFailure = null
    this.notice = '校验通过：已进入待确认；确认需要你手动点击，系统不会自动确认。'
    return success(record.report, session.requestId, record.report.revision)
  }

  confirmReportSnapshot(session: AuthenticatedSession): ServiceResult<ConfirmationSnapshot> {
    const record = this.activeRecord()
    const denial = this.denial(session, 'report.confirm', record.report.storeId)
    if (denial !== null) return this.fail(denial)
    if (!session.roles.includes('store_manager')) {
      return this.fail(
        failure('FORBIDDEN', '只有本店店长可以确认日报。', session.requestId),
      )
    }
    if (record.report.state !== 'awaiting_confirmation') {
      return this.fail(
        failure('VALIDATION_ERROR', '当前状态不能确认。', session.requestId, {
          fields: ['state'],
          nextStep: '请先完成检查并进入待确认，再打开预览确认。',
        }),
      )
    }
    const transition = validateDailyReportTransition(record.report.state, 'ready')
    if (!transition.ok) {
      return this.fail(failure('VALIDATION_ERROR', transition.message, session.requestId))
    }

    record.confirmations = record.confirmations.map((confirmation) =>
      confirmation.reportId === record.report.reportId &&
      confirmation.revision === record.report.revision
        ? { ...confirmation, valid: false }
        : confirmation,
    )
    const snapshot = this.buildConfirmation(record.report, session)
    record.confirmations.push(snapshot)
    record.report = {
      ...record.report,
      state: 'ready',
      confirmationId: snapshot.confirmationId,
    }
    this.lastFailure = null
    this.notice =
      '已确认这一版：payloadHash 与来源版本已固定；只要再改一个字，确认立即失效。'
    return success(snapshot, session.requestId, record.report.revision)
  }

  submitConfirmedReport(
    session: AuthenticatedSession,
  ): ServiceResult<DailyReportSubmitResult> {
    const record = this.activeRecord()
    const denial = this.denial(session, 'report.submit', record.report.storeId)
    if (denial !== null) return this.fail(denial)

    const key = reportIdempotencyKey(record.report)
    const existing = record.submissions.find(
      (submission) => submission.idempotencyKey === key,
    )
    if (existing !== undefined) {
      if (existing.result === 'accepted') {
        if (record.report.state !== 'submitted') {
          record.report = {
            ...record.report,
            state: 'submitted',
            currentSubmissionId: existing.submissionId,
            oaApproval: 'pending',
          }
        }
        this.lastFailure = null
        this.notice = '幂等命中：同一 reportId + revision 已有接收记录，未新建 OA 记录。'
        return success(
          { report: record.report, submission: existing, reused: true },
          session.requestId,
          record.report.revision,
        )
      }
      if (existing.result === 'unknown') {
        this.notice = '幂等命中：该版本已有“结果未知”的提交，只能查回执。'
        return this.fail(this.unknownFailure(session))
      }
      if (existing.result === 'rejected') {
        this.notice = '幂等命中：该版本已被明确拒绝，未再次调用 OA。'
        return this.fail(this.rejectionFailure(session))
      }
      // not_received：只有明确未收到才允许同键重试，继续走下方提交流程。
    }

    const confirmation = this.validConfirmation(record)
    if (confirmation === null) {
      return this.fail(
        failure('VALIDATION_ERROR', '缺少当前版本的有效确认，不能提交。', session.requestId, {
          fields: ['confirmationId'],
          nextStep: '请先预览并确认这一版。',
        }),
      )
    }

    const fromState = record.report.state
    if (existing === undefined) {
      if (fromState !== 'ready') {
        return this.fail(this.submitStateFailure(fromState, session))
      }
    } else if (fromState !== 'failed' && fromState !== 'ready') {
      return this.fail(this.submitStateFailure(fromState, session))
    }
    const transition = validateDailyReportTransition(fromState, 'submitting')
    if (!transition.ok) {
      return this.fail(failure('VALIDATION_ERROR', transition.message, session.requestId))
    }
    record.report = { ...record.report, state: 'submitting' }

    const outcome = this.adapterOutcome
    const attempt = (existing?.attempt ?? 0) + 1
    const submission: ReportSubmission = {
      submissionId: `SUB-${record.report.reportId}-r${record.report.revision}`,
      reportId: record.report.reportId,
      revision: record.report.revision,
      confirmationId: confirmation.confirmationId,
      idempotencyKey: key,
      payloadHash: confirmation.payloadHash,
      submittedBy: session.actorId,
      oaAuthorUserId: session.actorId,
      result: outcome,
      oaRecordId: outcome === 'accepted' ? this.oaRecordId(record.report) : null,
      acceptedAt: outcome === 'accepted' ? session.now : null,
      lastQueriedAt: null,
      errorCode: outcome === 'rejected' ? this.rejectionKind : null,
      attempt,
    }
    this.upsertSubmission(record, submission)

    if (outcome === 'accepted') {
      const acceptTransition = validateDailyReportTransition('submitting', 'submitted')
      if (!acceptTransition.ok) {
        return this.fail(
          failure('VALIDATION_ERROR', acceptTransition.message, session.requestId),
        )
      }
      record.report = {
        ...record.report,
        state: 'submitted',
        currentSubmissionId: submission.submissionId,
        oaApproval: 'pending',
      }
      this.lastFailure = null
      this.notice = `Mock OA 已接收：OA 单号 ${submission.oaRecordId ?? '—'}，审批状态为“待审批”。`
      return success(
        { report: record.report, submission, reused: false },
        session.requestId,
        record.report.revision,
      )
    }

    if (outcome === 'rejected') {
      const failTransition = validateDailyReportTransition('submitting', 'failed')
      if (!failTransition.ok) {
        return this.fail(failure('VALIDATION_ERROR', failTransition.message, session.requestId))
      }
      record.report = {
        ...record.report,
        state: 'failed',
        currentSubmissionId: submission.submissionId,
        oaApproval: 'unknown',
      }
      this.notice = 'OA 明确拒绝：已填内容与旧尝试均保留；修改后需重新预览确认。'
      return this.fail(this.rejectionFailure(session))
    }

    const unknownTransition = validateDailyReportTransition(
      'submitting',
      'submission_unknown',
    )
    if (!unknownTransition.ok) {
      return this.fail(
        failure('VALIDATION_ERROR', unknownTransition.message, session.requestId),
      )
    }
    record.report = {
      ...record.report,
      state: 'submission_unknown',
      currentSubmissionId: submission.submissionId,
      oaApproval: 'unknown',
    }
    this.notice = '提交结果未知：可能已送达 OA；现在只有“查回执”一个动作。'
    return this.fail(this.unknownFailure(session))
  }

  queryReportReceipt(session: AuthenticatedSession): ServiceResult<DailyReportReceiptResult> {
    const record = this.activeRecord()
    const denial = this.denial(session, 'report.submit', record.report.storeId)
    if (denial !== null) return this.fail(denial)
    if (record.report.state !== 'submission_unknown') {
      return this.fail(
        failure('VALIDATION_ERROR', '当前没有需要查询回执的未知提交。', session.requestId, {
          fields: ['state'],
        }),
      )
    }
    const submission = this.currentSubmission(record)
    if (submission === null) {
      return this.fail(
        failure('DEPENDENCY_MISSING', '找不到对应的提交记录，无法查询回执。', session.requestId, {
          nextStep: '请回到本页重新发起一次提交。',
        }),
      )
    }

    const outcome = this.receiptOutcome
    const queriedAt = session.now
    if (outcome === 'accepted') {
      const updated: ReportSubmission = {
        ...submission,
        result: 'accepted',
        oaRecordId: submission.oaRecordId ?? this.oaRecordId(record.report),
        acceptedAt: queriedAt,
        lastQueriedAt: queriedAt,
        errorCode: null,
      }
      this.upsertSubmission(record, updated)
      record.report = {
        ...record.report,
        state: 'submitted',
        currentSubmissionId: updated.submissionId,
        oaApproval: 'pending',
      }
      this.lastFailure = null
      this.notice = '回执确认：OA 已接收。审批仍需在 OA 完成（待审批）。'
      return success(
        {
          report: record.report,
          submission: updated,
          outcome: 'accepted',
          manualCheckGuidance: null,
        },
        session.requestId,
        record.report.revision,
      )
    }

    if (outcome === 'not_received') {
      const updated: ReportSubmission = {
        ...submission,
        result: 'not_received',
        lastQueriedAt: queriedAt,
        errorCode: 'not_received',
      }
      this.upsertSubmission(record, updated)
      record.report = {
        ...record.report,
        state: 'failed',
        currentSubmissionId: updated.submissionId,
        oaApproval: 'unknown',
      }
      // 仅“明确未收到”解锁同键重试；演示中重试的 Mock 结果为 accepted。
      this.adapterOutcome = 'accepted'
      this.lastFailure = null
      this.notice = '回执明确未收到：已转为 failed，同一幂等键重试已解锁。'
      return success(
        {
          report: record.report,
          submission: updated,
          outcome: 'not_received',
          manualCheckGuidance:
            '只有“明确未收到”允许同键重试；重试仍使用同一幂等键，不会产生第二条单。',
        },
        session.requestId,
        record.report.revision,
      )
    }

    const updated: ReportSubmission = {
      ...submission,
      lastQueriedAt: queriedAt,
    }
    this.upsertSubmission(record, updated)
    this.notice =
      '回执仍未知：保持 submission_unknown，不随时间自动变成“未接收”。'
    return success(
      {
        report: record.report,
        submission: updated,
        outcome: 'unknown',
        manualCheckGuidance:
          '请按幂等键人工联系 OA 管理员核查；在结果明确前不要重发。',
      },
      session.requestId,
      record.report.revision,
    )
  }

  createReportCorrection(
    session: AuthenticatedSession,
  ): ServiceResult<DailyReportCorrectionResult> {
    const record = this.activeRecord()
    const denial = this.denial(session, 'report.edit', record.report.storeId)
    if (denial !== null) return this.fail(denial)
    const state = record.report.state
    if (state === 'submission_unknown') {
      return this.fail(
        failure('VALIDATION_ERROR', '结果未知时不能借“更正”绕开核查。', session.requestId, {
          fields: ['state'],
          nextStep: '请先查回执；结果明确后再决定更正或重试。',
        }),
      )
    }
    if (state !== 'submitted' && state !== 'failed') {
      return this.fail(
        failure('VALIDATION_ERROR', '当前状态没有可更正的提交。', session.requestId, {
          fields: ['state'],
        }),
      )
    }
    const previous = this.currentSubmission(record)
    const nextRevision = record.report.revision + 1
    record.report = {
      ...record.report,
      revision: nextRevision,
      state: 'draft',
      correctionOfSubmissionId:
        previous?.submissionId ?? record.report.correctionOfSubmissionId,
      confirmationId: null,
      currentSubmissionId: null,
      oaApproval: 'unknown',
      takeoverReason: null,
      lastEditedBy: session.actorId,
    }
    this.adapterOutcome = 'accepted'
    this.receiptOutcome = 'accepted'
    this.lastFailure = null
    this.notice = `已创建更正稿：同一 reportId、revision ${nextRevision}；旧快照与旧作者只读保留。`
    return success(
      { report: record.report, previousSubmission: previous },
      session.requestId,
      nextRevision,
    )
  }

  takeOverHistoricalReport(
    session: AuthenticatedSession,
    input: TakeOverReportInput,
  ): ServiceResult<DailyReport> {
    const record = this.activeRecord()
    const denial = this.denial(session, 'report.edit', record.report.storeId)
    if (denial !== null) return this.fail(denial)
    if (!session.roles.includes('store_manager')) {
      return this.fail(failure('FORBIDDEN', '只有现任本店店长可以接手。', session.requestId))
    }
    const state = record.report.state
    if (state === 'submitted' || state === 'submitting' || state === 'submission_unknown') {
      return this.fail(
        failure('VALIDATION_ERROR', '该状态不可接手。', session.requestId, {
          fields: ['state'],
          nextStep:
            state === 'submission_unknown'
              ? '结果未知时请先查回执。'
              : '已提交终态请通过更正稿处理。',
        }),
      )
    }
    const distance = dayDifference(record.report.businessDate, input.currentBusinessDate)
    if (!Number.isFinite(distance) || distance < 0 || distance > REPORT_TAKEOVER_WINDOW_DAYS) {
      return this.fail(
        failure('VALIDATION_ERROR', '仅可在本店 180 天范围内接手或补填。', session.requestId, {
          fields: ['businessDate'],
          nextStep: '请选择 180 天内的历史业务日。',
        }),
      )
    }
    const reason = input.reason.trim()
    if (reason === '') {
      return this.fail(
        failure('VALIDATION_ERROR', '接任／补填原因必填。', session.requestId, {
          fields: ['takeoverReason'],
        }),
      )
    }
    record.confirmations = record.confirmations.map((confirmation) => ({
      ...confirmation,
      valid: false,
    }))
    record.report = {
      ...record.report,
      revision: record.report.revision + 1,
      state: 'draft',
      confirmationId: null,
      currentSubmissionId: null,
      oaApproval: 'unknown',
      takeoverReason: reason,
      lastEditedBy: session.actorId,
    }
    this.adapterOutcome = 'accepted'
    this.receiptOutcome = 'accepted'
    this.lastFailure = null
    this.notice =
      '已接手历史日报：旧确认已清除，需用当前身份重新确认；OA 作者将映射为当前确认者。'
    return success(record.report, session.requestId, record.report.revision)
  }

  activateBranch(
    session: AuthenticatedSession,
    key: ReportOutcomeBranchKey,
  ): ServiceResult<DailyReport> {
    const current = this.activeRecord()
    const denial = this.denial(session, 'report.edit', current.report.storeId)
    if (denial !== null) return this.fail(denial)
    const fixture = REPORT_OUTCOME_FIXTURES.find((candidate) => candidate.key === key)
    if (fixture === undefined) {
      return this.fail(
        failure('NOT_FOUND', '分支样例不存在。', session.requestId),
      )
    }
    this.lastBranchKey = key

    if (fixture.denial !== null) {
      this.notice = fixture.pageHint
      const details =
        fixture.denial.fields === undefined
          ? undefined
          : { fields: [...fixture.denial.fields] }
      return this.fail(
        failure(fixture.denial.code, fixture.denial.message, session.requestId, details),
      )
    }

    const record = this.resetActiveRecord()
    this.adapterOutcome = 'accepted'
    this.receiptOutcome = 'accepted'
    this.rejectionKind = 'content'
    this.lastFailure = null
    this.notice = fixture.pageHint

    switch (key) {
      case 'accepted':
        this.prepareReady(record, session)
        this.forceSubmit(record, session, 'accepted')
        this.notice = `${fixture.pageHint}（预置结果：submitted）`
        break
      case 'template':
      case 'identity':
      case 'transient':
      case 'rejected':
        this.rejectionKind = key === 'rejected' ? 'content' : key
        this.prepareReady(record, session)
        this.forceSubmit(record, session, key === 'transient' ? 'not_received' : 'rejected')
        this.lastFailure = this.rejectionFailure(session)
        break
      case 'unknown_then_accepted':
        this.prepareReady(record, session)
        this.forceSubmit(record, session, 'unknown')
        this.receiptOutcome = 'accepted'
        this.lastFailure = this.unknownFailure(session)
        break
      case 'unknown_then_not_received':
        this.prepareReady(record, session)
        this.forceSubmit(record, session, 'unknown')
        this.receiptOutcome = 'not_received'
        this.lastFailure = this.unknownFailure(session)
        break
      case 'still_unknown':
        this.prepareReady(record, session)
        this.forceSubmit(record, session, 'unknown')
        this.receiptOutcome = 'unknown'
        this.lastFailure = this.unknownFailure(session)
        break
      case 'returned_then_correction':
        this.prepareReady(record, session)
        this.forceSubmit(record, session, 'accepted')
        record.report = { ...record.report, oaApproval: 'returned' }
        this.notice = `${fixture.pageHint}（预置结果：submitted + 审批已退回）`
        break
      case 'source_withdrawn':
        this.notice = `${fixture.pageHint}（确认已失效，请补齐来源）`
        this.lastFailure = failure(
          'DEPENDENCY_MISSING',
          '来源依据已被撤回，草稿引用失效。',
          session.requestId,
          {
            missing: ['已复核来源投影'],
            nextStep: '补齐来源或改写为人工补记并说明范围有限，再重新确认。',
          },
        )
        break
      case 'takeover':
        this.notice = `${fixture.pageHint}（请填写接任原因后接手）`
        break
      default:
        break
    }

    return success(record.report, session.requestId, record.report.revision)
  }

  resetToDraft(session: AuthenticatedSession): ServiceResult<DailyReport> {
    const current = this.activeRecord()
    const denial = this.denial(session, 'report.edit', current.report.storeId)
    if (denial !== null) return this.fail(denial)
    const record = this.resetActiveRecord()
    this.adapterOutcome = 'accepted'
    this.receiptOutcome = 'accepted'
    this.rejectionKind = 'content'
    this.lastBranchKey = null
    this.lastFailure = null
    this.notice = '已重置为预置 S01 / 2026-12-03 草稿（同一 reportId，revision 1）。'
    return success(record.report, session.requestId, record.report.revision)
  }

  private activeRecord(): ReportRecord {
    const record = this.records.get(this.activeKey)
    if (record === undefined) {
      throw new Error('Daily report record is missing')
    }
    return record
  }

  private resetActiveRecord(): ReportRecord {
    const report = clone(this.baseDraft)
    const key = reportRecordKey(report.storeId, report.businessDate)
    const record: ReportRecord = { report, confirmations: [], submissions: [] }
    this.records.set(key, record)
    this.activeKey = key
    return record
  }

  private denial(
    session: AuthenticatedSession,
    capability: Capability,
    storeId: Id,
  ): ServiceFailureResult | null {
    if (!session.capabilities.includes(capability)) {
      return failure('FORBIDDEN', '无权执行此操作。', session.requestId)
    }
    if (!session.storeIds.includes(storeId)) {
      return failure('NOT_FOUND', '记录不存在或当前不可查看。', session.requestId)
    }
    return null
  }

  private fail(result: ServiceFailureResult): ServiceFailureResult {
    this.lastFailure = result
    return result
  }

  private applyContentChange(
    session: AuthenticatedSession,
    mutate: (
      report: DailyReport,
    ) => { readonly fields?: ReportField[]; readonly gapNote?: string | null; readonly limitedScopeConfirmed?: boolean } | ServiceFailureResult,
  ): ServiceResult<DailyReportEditResult> {
    const record = this.activeRecord()
    const denial = this.denial(session, 'report.edit', record.report.storeId)
    if (denial !== null) return this.fail(denial)
    const state = record.report.state
    if (state === 'submitting' || state === 'submitted' || state === 'submission_unknown') {
      return this.fail(
        failure('VALIDATION_ERROR', '当前状态页面只读，不能修改内容。', session.requestId, {
          fields: ['state'],
          nextStep:
            state === 'submitted'
              ? '已提交终态请通过“更正稿”另起新 revision。'
              : state === 'submission_unknown'
                ? '结果未知时只能查回执，不能修改或重发。'
                : '请等待提交结果。',
        }),
      )
    }

    const patch = mutate(record.report)
    if ('ok' in patch) {
      return this.fail(patch)
    }

    const confirmationInvalidated =
      state === 'awaiting_confirmation' || state === 'ready'
    if (state !== 'draft') {
      const transition = validateDailyReportTransition(state, 'draft')
      if (!transition.ok) {
        return this.fail(
          failure('VALIDATION_ERROR', transition.message, session.requestId),
        )
      }
    }
    if (confirmationInvalidated) {
      record.confirmations = record.confirmations.map((confirmation) =>
        confirmation.reportId === record.report.reportId
          ? { ...confirmation, valid: false }
          : confirmation,
      )
    }

    record.report = {
      ...record.report,
      ...(patch.fields === undefined ? {} : { fields: patch.fields }),
      ...(patch.gapNote === undefined ? {} : { gapNote: patch.gapNote }),
      ...(patch.limitedScopeConfirmed === undefined
        ? {}
        : { limitedScopeConfirmed: patch.limitedScopeConfirmed }),
      revision: record.report.revision + 1,
      state: 'draft',
      lastEditedBy: session.actorId,
      confirmationId: null,
      currentSubmissionId: null,
      oaApproval: 'unknown',
    }
    this.adapterOutcome = 'accepted'
    this.receiptOutcome = 'accepted'
    this.lastFailure = null
    this.notice = confirmationInvalidated
      ? '你修改了内容：之前的确认已失效，需要重新检查、预览确认后才能再发。'
      : '已保存到当前草稿（本地演示，不写入 OA）。'
    return success(
      { report: record.report, confirmationInvalidated },
      session.requestId,
      record.report.revision,
    )
  }

  private buildConfirmation(
    report: DailyReport,
    session: AuthenticatedSession,
  ): ConfirmationSnapshot {
    this.confirmationSequence += 1
    const fields = clone(report.fields)
    const sourceIds = collectSourceIds(fields)
    const sourceVersions = collectSourceVersions(fields)
    return {
      confirmationId: `CFM-${report.reportId}-r${report.revision}-${this.confirmationSequence}`,
      reportId: report.reportId,
      revision: report.revision,
      templateVersion: report.templateVersion,
      fields,
      gapNote: report.gapNote,
      storeId: report.storeId,
      businessDate: report.businessDate,
      sourceIds,
      sourceVersions,
      payloadHash: computePayloadHash(report, sourceIds, sourceVersions),
      confirmedBy: session.actorId,
      confirmedAt: session.now,
      valid: true,
    }
  }

  private validConfirmation(record: ReportRecord): ConfirmationSnapshot | null {
    if (record.report.confirmationId === null) return null
    const confirmation = record.confirmations.find(
      (candidate) =>
        candidate.confirmationId === record.report.confirmationId &&
        candidate.reportId === record.report.reportId &&
        candidate.revision === record.report.revision &&
        candidate.valid,
    )
    return confirmation ?? null
  }

  private currentSubmission(record: ReportRecord): ReportSubmission | null {
    if (record.report.currentSubmissionId !== null) {
      const byId = record.submissions.find(
        (submission) => submission.submissionId === record.report.currentSubmissionId,
      )
      if (byId !== undefined) return byId
    }
    const key = reportIdempotencyKey(record.report)
    return record.submissions.find((submission) => submission.idempotencyKey === key) ?? null
  }

  private upsertSubmission(record: ReportRecord, submission: ReportSubmission): void {
    const index = record.submissions.findIndex(
      (candidate) => candidate.idempotencyKey === submission.idempotencyKey,
    )
    if (index === -1) {
      record.submissions.push(submission)
      return
    }
    record.submissions[index] = submission
  }

  private oaRecordId(report: DailyReport): string {
    return `OA-${report.reportId}-r${report.revision}`
  }

  private submitStateFailure(
    state: ReportState,
    session: AuthenticatedSession,
  ): ServiceFailureResult {
    return failure('VALIDATION_ERROR', '当前状态不能提交。', session.requestId, {
      fields: ['state'],
      nextStep:
        state === 'submission_unknown'
          ? '结果未知时只能先查回执，不能重发。'
          : state === 'submitted'
            ? '该版本已提交；如需修改请创建更正稿。'
            : '请先完成检查与预览确认。',
    })
  }

  private rejectionCode(): ServiceErrorCode {
    switch (this.rejectionKind) {
      case 'template':
        return 'CONTRACT_CHANGED'
      case 'identity':
        return 'DEPENDENCY_MISSING'
      case 'transient':
        return 'RATE_LIMITED'
      case 'content':
        return 'VALIDATION_ERROR'
    }
  }

  private rejectionMessage(): string {
    switch (this.rejectionKind) {
      case 'template':
        return 'OA 明确拒绝：模板版本不匹配（template_mismatch）。'
      case 'identity':
        return 'OA 明确拒绝：OA 作者身份映射失败（identity_mapping）。'
      case 'transient':
        return 'OA 暂时拒绝（transient）：不是内容问题，稍后可重试。'
      case 'content':
        return 'OA 明确拒绝：内容不符合模板要求（content_rejected）。'
    }
  }

  private rejectionFailure(session: AuthenticatedSession): ServiceFailureResult {
    return failure(this.rejectionCode(), this.rejectionMessage(), session.requestId, {
      nextStep: { identity: '请管理员核对 OA 人员映射，再重新检查确认。', template: '请同步最新版模板，再重新检查确认。', transient: 'OA 明确未接收，原内容可同键重试。', content: '修改后需重新检查、重新预览确认，再提交。' }[this.rejectionKind],
      ...(this.rejectionKind === 'identity'
        ? { missing: ['OA 作者身份映射'] }
        : {}),
    })
  }

  private unknownFailure(session: AuthenticatedSession): ServiceFailureResult {
    return failure(
      'SUBMISSION_UNKNOWN',
      '提交结果未知：可能已送达 OA。请先查回执，不要重复发送。',
      session.requestId,
      {
        nextStep: '先查回执；结果明确前不要重发。',
        receiptQueryHint: `幂等键 ${reportIdempotencyKey(this.activeRecord().report)}`,
      },
    )
  }

  private prepareReady(record: ReportRecord, session: AuthenticatedSession): void {
    const fields: ReportField[] = record.report.fields.map((field): ReportField => {
      if (hasText(field.text)) return field
      const fixtureText = FIXTURE_SECTION_TEXT[field.section]
      return fixtureText === null
        ? field
        : { ...field, text: fixtureText, source: 'manual' }
    })
    const prepared: DailyReport = {
      ...record.report,
      fields,
      gapNote: record.report.gapNote ?? FIXTURE_GAP_NOTE,
      limitedScopeConfirmed: true,
      state: 'awaiting_confirmation',
    }
    record.confirmations = record.confirmations.map((confirmation) => ({
      ...confirmation,
      valid: false,
    }))
    const snapshot = this.buildConfirmation(prepared, session)
    record.confirmations.push(snapshot)
    record.report = {
      ...prepared,
      state: 'ready',
      confirmationId: snapshot.confirmationId,
    }
  }

  private forceSubmit(
    record: ReportRecord,
    session: AuthenticatedSession,
    result: SubmissionResult,
  ): void {
    const confirmation = record.confirmations[record.confirmations.length - 1]
    if (confirmation === undefined) return
    const submission: ReportSubmission = {
      submissionId: `SUB-${record.report.reportId}-r${record.report.revision}`,
      reportId: record.report.reportId,
      revision: record.report.revision,
      confirmationId: confirmation.confirmationId,
      idempotencyKey: reportIdempotencyKey(record.report),
      payloadHash: confirmation.payloadHash,
      submittedBy: session.actorId,
      oaAuthorUserId: session.actorId,
      result,
      oaRecordId: result === 'accepted' ? this.oaRecordId(record.report) : null,
      acceptedAt: result === 'accepted' ? session.now : null,
      lastQueriedAt: null,
      errorCode: result === 'rejected' || result === 'not_received' ? this.rejectionKind : null,
      attempt: 1,
    }
    record.submissions = [submission]
    const state: ReportState =
      result === 'accepted'
        ? 'submitted'
        : result === 'rejected' || result === 'not_received'
          ? 'failed'
          : 'submission_unknown'
    record.report = {
      ...record.report,
      state,
      currentSubmissionId: submission.submissionId,
      oaApproval: result === 'accepted' ? 'pending' : 'unknown',
    }
  }
}

export function createDailyReportEngine(
  input: CreateDailyReportEngineInput,
): DailyReportEngine {
  return new DailyReportEngine(input)
}
