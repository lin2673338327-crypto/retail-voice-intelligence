import type { DailyReport, ReportField } from '../domain/models'
import type { ReportSection } from '../domain/enums'
import type { SeedDayBranch, SeedDayData } from './types'

const MANUAL_NOTE = '合成示例，不代表真实门店情况。'

function field(section: ReportSection, text: string | null): ReportField {
  return {
    section,
    text,
    source: 'manual',
    sourceIds: [],
    sourceVersions: [],
    manualNote: MANUAL_NOTE,
  }
}

function createDraft(): DailyReport {
  return {
    reportId: 'DAY-S01-20261203',
    storeId: 'S01',
    businessDate: '2026-12-03',
    reportType: 'daily',
    templateVersion: 'daily-template.v1',
    fields: [
      field('overview', '人工示例：已核对当班现场情况。'),
      field('business', null),
      field('hygiene', null),
      field('staff_overall', null),
      field('customer_feedback', null),
      field('actions_taken', '人工示例：已安排复查。'),
      field('pending_items', '人工示例：等待设备恢复验证。'),
    ],
    gapNote: null,
    limitedScopeConfirmed: false,
    state: 'draft',
    createdBy: 'U-MGR-01',
    lastEditedBy: 'U-MGR-01',
    takeoverReason: null,
    correctionOfSubmissionId: null,
    confirmationId: null,
    currentSubmissionId: null,
    oaApproval: 'unknown',
    revision: 1,
  }
}

function createBranches(): SeedDayBranch[] {
  return [
    {
      key: 'accepted',
      title: '正常提交并接收',
      description: '正常日报路径；先固定确认快照，再提交并收到 accepted。双击刷新使用同一幂等键，不重复发送。',
      expectedState: 'submitted',
      expectedError: null,
      expectedSubmissionResult: 'accepted',
      requiresIdempotencyKey: true,
    },
    {
      key: 'rejected',
      title: '明确拒绝',
      description: 'OA 明确拒绝；保留旧尝试，改为可编辑的 failed，不覆盖历史提交。',
      expectedState: 'failed',
      expectedError: null,
      expectedSubmissionResult: 'rejected',
      requiresIdempotencyKey: false,
    },
    {
      key: 'unknown_then_accepted',
      title: '已接收超时后查到 accepted',
      description: '提交结果先为 unknown，查询回执后确认 accepted；不提供盲重发。',
      expectedState: 'submitted',
      expectedError: null,
      expectedSubmissionResult: 'accepted',
      requiresIdempotencyKey: true,
    },
    {
      key: 'unknown_then_not_received',
      title: '回执查询为未收到',
      description: 'unknown 经回执查询得到 not_received，转 failed 并保留旧尝试。',
      expectedState: 'failed',
      expectedError: null,
      expectedSubmissionResult: 'not_received',
      requiresIdempotencyKey: true,
    },
    {
      key: 'still_unknown',
      title: '仍未知，先查回执',
      description: '结果持续 unknown；保留 submission_unknown，只允许查回执，不提供重发按钮。',
      expectedState: 'submission_unknown',
      expectedError: null,
      expectedSubmissionResult: 'unknown',
      requiresIdempotencyKey: true,
    },
    {
      key: 'returned_then_correction',
      title: 'OA 退回与更正',
      description: 'OA 审批退回后创建更正草稿；原提交不改写，新版本另起。',
      expectedState: 'draft',
      expectedError: null,
      expectedSubmissionResult: null,
      requiresIdempotencyKey: false,
    },
    {
      key: 'source_withdrawn',
      title: '源撤回',
      description: '来源依据被撤回，草稿引用失效；应提示补齐来源，不把撤回内容继续发送。',
      expectedState: 'draft',
      expectedError: 'DEPENDENCY_MISSING',
      expectedSubmissionResult: null,
      requiresIdempotencyKey: false,
    },
    {
      key: 'takeover',
      title: '接任与历史补填',
      description: '店长离任后由接任者补填历史日报；新提交由当前授权承担，旧提交不改写。',
      expectedState: 'draft',
      expectedError: null,
      expectedSubmissionResult: null,
      requiresIdempotencyKey: false,
    },
    {
      key: 'future_day_denied',
      title: '未来日期拒绝',
      description: '选择未来业务日被拒绝，返回 VALIDATION_ERROR 并定位日期字段。',
      expectedState: null,
      expectedError: 'VALIDATION_ERROR',
      expectedSubmissionResult: null,
      requiresIdempotencyKey: false,
    },
    {
      key: 'cross_store_denied',
      title: '跨店访问拒绝',
      description: '店长读取其他门店日报；统一 NOT_FOUND，不泄露存在性。',
      expectedState: null,
      expectedError: 'NOT_FOUND',
      expectedSubmissionResult: null,
      requiresIdempotencyKey: false,
    },
  ]
}

export function createDayScenarioData(): SeedDayData {
  return {
    draft: createDraft(),
    branches: createBranches(),
    notes: [
      'S01 日报草稿含 overview、actions_taken、pending_items 三个人工补记字段，其余字段为空待补。',
      '13 个演练分支覆盖日报状态与 OA 异常；跨店与未来日期只返回统一错误。',
      '双击刷新依靠幂等键，重复提交不得产生两条外部记录。',
    ],
  }
}
