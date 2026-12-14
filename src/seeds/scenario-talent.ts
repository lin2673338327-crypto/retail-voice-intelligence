import type { TalentInputs } from '../domain/models'
import type { SeedTalentCase, SeedTalentData, SeedTalentScores } from './types'

const PRIMARY_INPUTS: TalentInputs = {
  meetingCount: 5,
  confirmedSpeechSeconds: 600,
  evidenceMeetingIds: ['M-S03-01', 'M-S03-02', 'M-S03-03', 'M-S03-04', 'M-S03-05'],
  validTurns: 12,
  executableSolutions: 5,
  strategyRelevantTurns: 10,
  strategyAlignedTurns: 8,
  dueVerifiableActions: 5,
  onTimeAcceptedActions: 4,
  unknownDueActions: 0,
  profitMargin: 0.16,
  validComplaintRate: 0.04,
  personalSatisfaction: null,
  acceptedServiceCompletion: null,
  resultSourceRefs: ['FINANCE-MOCK-2026-11', 'OA-COMPLAINT-MOCK-2026-11'],
}

const PRIMARY_SCORES: SeedTalentScores = {
  participation: 80,
  solution: 100,
  alignment: 80,
  fulfilment: 80,
  meeting: 86,
  result: 70,
  final: 78,
}

const EMPTY_SCORES: SeedTalentScores = {
  participation: null,
  solution: null,
  alignment: null,
  fulfilment: null,
  meeting: null,
  result: null,
  final: null,
}

function inputsWith(overrides: Partial<TalentInputs>): TalentInputs {
  return { ...PRIMARY_INPUTS, ...overrides, evidenceMeetingIds: [...(overrides.evidenceMeetingIds ?? PRIMARY_INPUTS.evidenceMeetingIds)], resultSourceRefs: [...(overrides.resultSourceRefs ?? PRIMARY_INPUTS.resultSourceRefs)] }
}

function caseFor(seed: Omit<SeedTalentCase, 'periodStart' | 'periodEnd'>): SeedTalentCase {
  return {
    ...seed,
    periodStart: '2026-10-01',
    periodEnd: '2026-12-03',
  }
}

export function createTalentScenarioData(): SeedTalentData {
  const cases: SeedTalentCase[] = [
    caseFor({
      caseId: 'TAL-S03-78-B',
      employeeId: 'S03-EMP-02',
      storeId: 'S03',
      roleBand: 'key_staff',
      kind: 'complete_78_b',
      inputs: inputsWith({}),
      counterNotObserved: false,
      expectedDataState: 'complete',
      expectedReviewState: 'reviewed',
      expectedScores: { ...PRIMARY_SCORES },
      expectedGrade: 'B',
      expiresAt: '2027-03-01T00:00:00+08:00',
      note: '5 场 600 秒、12 轮、5 方案、8/10 对齐、4/5 兑现、16% 利润率与 4% 投诉率；结果 86／70／78/B。',
    }),
    caseFor({
      caseId: 'TAL-S03-INSUFFICIENT-2',
      employeeId: 'S03-EMP-03',
      storeId: 'S03',
      roleBand: 'key_staff',
      kind: 'insufficient_samples',
      inputs: inputsWith({
        meetingCount: 2,
        confirmedSpeechSeconds: 300,
        evidenceMeetingIds: ['M-S03-01', 'M-S03-02'],
        validTurns: 4,
        executableSolutions: 2,
        strategyRelevantTurns: 4,
        strategyAlignedTurns: 3,
        dueVerifiableActions: 2,
        onTimeAcceptedActions: 2,
      }),
      counterNotObserved: false,
      expectedDataState: 'insufficient_evidence',
      expectedReviewState: 'draft',
      expectedScores: { ...EMPTY_SCORES },
      expectedGrade: null,
      expiresAt: '2027-03-01T00:00:00+08:00',
      note: '仅 2 场样本不足；不能沿用旧等级，也不得出 B。',
    }),
    caseFor({
      caseId: 'TAL-S05-MISSING-RECEIPT',
      employeeId: 'S05-EMP-02',
      storeId: 'S05',
      roleBand: 'key_staff',
      kind: 'missing_fulfilment_receipt',
      inputs: inputsWith({
        onTimeAcceptedActions: null,
        unknownDueActions: 5,
      }),
      counterNotObserved: false,
      expectedDataState: 'incomplete',
      expectedReviewState: 'needs_reassessment',
      expectedScores: {
        participation: 80,
        solution: 100,
        alignment: 80,
        fulfilment: null,
        meeting: 86,
        result: null,
        final: null,
      },
      expectedGrade: null,
      expiresAt: '2027-03-01T00:00:00+08:00',
      note: '缺兑现回执：5 个到期动作的接受结果未知，不得当作完成或 0。',
    }),
    caseFor({
      caseId: 'TAL-S04-POSITIVE-ONLY',
      employeeId: 'S04-EMP-02',
      storeId: 'S04',
      roleBand: 'key_staff',
      kind: 'positive_only',
      inputs: inputsWith({}),
      counterNotObserved: true,
      expectedDataState: 'insufficient_evidence',
      expectedReviewState: 'needs_reassessment',
      expectedScores: { ...EMPTY_SCORES },
      expectedGrade: null,
      expiresAt: '2027-03-01T00:00:00+08:00',
      note: '仅有正例、反例未观察，不能形成完整判断。',
    }),
    caseFor({
      caseId: 'TAL-S02-EVIDENCE-EXPIRED',
      employeeId: 'S02-EMP-02',
      storeId: 'S02',
      roleBand: 'key_staff',
      kind: 'evidence_expired',
      inputs: inputsWith({}),
      counterNotObserved: false,
      expectedDataState: 'complete',
      expectedReviewState: 'reviewed',
      expectedScores: { ...PRIMARY_SCORES },
      expectedGrade: 'B',
      expiresAt: '2026-12-08T00:00:00+08:00',
      note: '初始时钟下 78/B 可复算；推 +8 天后证据过期，不能复用旧等级。',
    }),
  ]

  return {
    primaryCaseId: 'TAL-S03-78-B',
    cases,
    notes: [
      '主样例输入原值：5 场、600 秒、12 轮、5 方案、8/10 对齐、4/5 兑现、16% 利润率、4% 投诉率。',
      '期望分数 86／70／78/B；0 与 null 严格区分，缺回执不得写成 0。',
      '另有 2 场不足、缺兑现回执、仅正例及证据过期四类反例。',
    ],
  }
}
