import type {
  SeedBackgroundOaRecord,
  SeedComplaintEvent,
  SeedMatchReceipt,
  SeedS03Data,
} from './types'

const STORE_ID = 'S03'
const BUSINESS_DATE = '2026-12-03'
const RECEIPT_OBSERVED_AT = '2026-12-04T11:00:00+08:00'
const COVERAGE_START = '2026-12-03T06:00:00+08:00'
const COVERAGE_END = '2026-12-04T06:00:00+08:00'

function currentCandidate(summary: string, eventId: string): SeedComplaintEvent {
  return {
    eventId,
    storeId: STORE_ID,
    businessDate: BUSINESS_DATE,
    occurrenceStatus: 'current_observed',
    statementOrigin: 'customer_direct',
    speakerIdentity: 'unknown',
    employeeId: null,
    reviewStatus: 'confirmed',
    duplicateOf: null,
    revision: 1,
    projectionId: `PROJ-S03-${String(Number(eventId.slice(-2))).padStart(2, '0')}`,
    referencedEventAt: null,
    summary,
  }
}

function createMainCandidates(): SeedComplaintEvent[] {
  const employeeHandled = currentCandidate(
    '当班员工已向顾客解释并补做服务，事件由员工当前处理，仍保留为当日主候选。',
    'E-S03-01',
  )
  employeeHandled.statementOrigin = 'employee_current_handling'
  employeeHandled.speakerIdentity = 'confirmed_employee'
  employeeHandled.employeeId = 'S03-EMP-02'

  return [
    employeeHandled,
    currentCandidate('顾客直接反馈结账等待时间偏长。', 'E-S03-02'),
    currentCandidate('顾客直接反馈前台无人应答。', 'E-S03-03'),
    currentCandidate('顾客直接反馈休息区桌面未及时清理。', 'E-S03-04'),
    currentCandidate('顾客直接反馈商品标价与结账价格不一致。', 'E-S03-05'),
    currentCandidate('顾客直接反馈赠品未按活动说明提供。', 'E-S03-06'),
    currentCandidate('顾客直接反馈员工语气生硬。', 'E-S03-07'),
    currentCandidate('顾客直接反馈退货流程说明不清。', 'E-S03-08'),
    currentCandidate('顾客直接反馈试衣间等候时间偏长。', 'E-S03-09'),
    currentCandidate('顾客直接反馈收银小票缺失。', 'E-S03-10'),
  ]
}

function createHistoricalRetellings(): SeedComplaintEvent[] {
  return [
    {
      eventId: 'E-S03-RETELL-01',
      storeId: STORE_ID,
      businessDate: BUSINESS_DATE,
      occurrenceStatus: 'historical_reported',
      statementOrigin: 'employee_retelling',
      speakerIdentity: 'confirmed_employee',
      employeeId: 'S03-EMP-02',
      reviewStatus: 'pending',
      duplicateOf: null,
      revision: 1,
      projectionId: null,
      referencedEventAt: '2026-12-02T10:00:00+08:00',
      summary: '员工复述前一日顾客关于排队的不满，属历史转述，不因员工身份删除材料。',
    },
    {
      eventId: 'E-S03-RETELL-02',
      storeId: STORE_ID,
      businessDate: BUSINESS_DATE,
      occurrenceStatus: 'historical_reported',
      statementOrigin: 'employee_retelling',
      speakerIdentity: 'confirmed_employee',
      employeeId: 'S03-EMP-02',
      reviewStatus: 'pending',
      duplicateOf: null,
      revision: 1,
      projectionId: null,
      referencedEventAt: '2026-12-02T10:00:00+08:00',
      summary: '员工再次复述同一历史场景，保留原话范围，等待人工核实是否重复。',
    },
  ]
}

function createBackgroundRecords(): SeedBackgroundOaRecord[] {
  const summaries = [
    'OA 背景：顾客咨询会员权益，已现场答复。',
    'OA 背景：顾客询问停车优惠，已指引。',
    'OA 背景：顾客反馈活动信息不明确，已登记。',
    'OA 背景：顾客要求开具发票，已办理。',
    'OA 背景：顾客表扬收银服务速度。',
    'OA 背景：顾客咨询退换货时限。',
    'OA 背景：顾客反馈指引标识不清。',
    'OA 背景：顾客询问外卖自提点位置。',
  ]
  return summaries.map((summary, index) => ({
    oaRecordId: `OA-BG-S03-${String(index + 1).padStart(2, '0')}`,
    storeId: STORE_ID,
    businessDate: index < 4 ? '2026-12-03' : '2026-12-02',
    externalReference: `MOCK-OA-BACKGROUND-${String(index + 1).padStart(2, '0')}`,
    summary,
    recordedAt:
      index < 4 ? '2026-12-03T15:00:00+08:00' : '2026-12-02T16:00:00+08:00',
  }))
}

function createReceipts(): SeedMatchReceipt[] {
  return Array.from({ length: 10 }, (_, index) => {
    const number = index + 1
    const padded = String(number).padStart(2, '0')
    const matched = number <= 8
    return {
      receiptId: `MATCH-S03-${padded}`,
      eventId: `E-S03-${padded}`,
      eventRevision: 1,
      externalReference: `DOWNSTREAM-MATCH-${padded}`,
      storeId: STORE_ID,
      businessDate: BUSINESS_DATE,
      matchStatus: matched ? 'matched' : 'unmatched',
      reportStatus: matched ? 'reported' : 'unknown',
      oaRecordIds: matched ? [`MOCK-OA-COMPLAINT-${padded}`] : [],
      observedAt: RECEIPT_OBSERVED_AT,
      coverageStart: COVERAGE_START,
      coverageEnd: COVERAGE_END,
      coverageComplete: true,
      reasonCode: matched ? 'matched_by_downstream' : 'awaiting_business_verification',
      receiptVersion: 1,
    }
  })
}

export function createS03ScenarioData(): SeedS03Data {
  const matchReceipts = createReceipts()
  return {
    storeId: STORE_ID,
    currentMainCandidates: createMainCandidates(),
    historicalRetellings: createHistoricalRetellings(),
    backgroundOaRecords: createBackgroundRecords(),
    matchReceipts,
    receiptsLoaded: false,
    counts: {
      mainCandidates: 10,
      backgroundRecords: 8,
      matchedReceipts: matchReceipts.filter((receipt) => receipt.matchStatus === 'matched').length,
      unmatchedReceipts: matchReceipts.filter((receipt) => receipt.matchStatus === 'unmatched').length,
    },
    notes: [
      '装载 SCN-S03 时先展示 10 条当前主候选与 8 条 OA 背景记录，下游回执尚未加载。',
      '加载下游 fixture 后展示 8 条 matched 与 2 条 unmatched；后两条仅待核实，不叫漏报。',
      'E-S03-01 为员工当前处理；E-S03-RETELL-01/02 为历史复述反例，不进入当日当前主候选。',
    ],
  }
}
