import type { MeetingState, MeetingType } from '../domain/enums'
import type { SeedMeetingData, SeedMeetingFixture, SeedMeetingSlice } from './types'

interface MeetingSeed {
  meetingId: string
  storeId: string
  businessDate: string
  meetingType: MeetingType
  startAt: string
  endAt: string
  durationSeconds: number
  boundaryConfirmed: boolean
  frameCoverage: number
  largestUnexplainedGapSeconds: number
  unknownOrOverlapShare: number
  effectiveSpeechSeconds: number
  hostShare: number
  otherValidTurns: number
  inspectionDay: boolean | null
  sliceCount: number
  qualitySignals: string[]
  expectedState: MeetingState
  note: string
}

function createSlices(meetingId: string, count: number, totalMs: number): SeedMeetingSlice[] {
  const sliceDuration = Math.floor(totalMs / count)
  return Array.from({ length: count }, (_, index) => ({
    sliceId: `${meetingId}-SL-${String(index + 1).padStart(2, '0')}`,
    rangeFromMs: index * sliceDuration,
    rangeToMs: index === count - 1 ? totalMs : (index + 1) * sliceDuration,
    state: 'succeeded',
  }))
}

function toFixture(seed: MeetingSeed): SeedMeetingFixture {
  const totalMs = seed.durationSeconds * 1000
  return {
    meetingId: seed.meetingId,
    storeId: seed.storeId,
    businessDate: seed.businessDate,
    meetingType: seed.meetingType,
    startAt: seed.startAt,
    endAt: seed.endAt,
    durationSeconds: seed.durationSeconds,
    hostEmployeeId: `${seed.storeId}-EMP-01`,
    boundaryConfirmed: seed.boundaryConfirmed,
    frameCoverage: seed.frameCoverage,
    largestUnexplainedGapSeconds: seed.largestUnexplainedGapSeconds,
    unknownOrOverlapShare: seed.unknownOrOverlapShare,
    effectiveSpeechSeconds: seed.effectiveSpeechSeconds,
    hostShare: seed.hostShare,
    otherValidTurns: seed.otherValidTurns,
    inspectionDay: seed.inspectionDay,
    slices: createSlices(seed.meetingId, seed.sliceCount, totalMs),
    qualitySignals: [...seed.qualitySignals],
    expectedState: seed.expectedState,
    note: seed.note,
  }
}

export function createMeetingScenarioData(): SeedMeetingData {
  const seeds: MeetingSeed[] = [
    {
      meetingId: 'M-S02-LONG-PARTIAL',
      storeId: 'S02',
      businessDate: '2026-12-03',
      meetingType: 'weekly_ops',
      startAt: '2026-12-03T09:00:00+08:00',
      endAt: '2026-12-03T11:00:00+08:00',
      durationSeconds: 7200,
      boundaryConfirmed: true,
      frameCoverage: 0.62,
      largestUnexplainedGapSeconds: 1500,
      unknownOrOverlapShare: 0.11,
      effectiveSpeechSeconds: 3600,
      hostShare: 0.58,
      otherValidTurns: 6,
      inspectionDay: false,
      sliceCount: 4,
      qualitySignals: ['两小时长会', '帧覆盖 0.62', '最大未解释缺口 1500 秒'],
      expectedState: 'partial',
      note: 'S02 长会为 partial；长会时间轴是合成资料示例，不声称有可听的两小时音频。',
    },
    {
      meetingId: 'M-S04-HUDDLE-142',
      storeId: 'S04',
      businessDate: '2026-12-03',
      meetingType: 'morning_huddle',
      startAt: '2026-12-03T08:00:00+08:00',
      endAt: '2026-12-03T08:02:22+08:00',
      durationSeconds: 142,
      boundaryConfirmed: true,
      frameCoverage: 0.99,
      largestUnexplainedGapSeconds: 4,
      unknownOrOverlapShare: 0.02,
      effectiveSpeechSeconds: 142,
      hostShare: 0.72,
      otherValidTurns: 4,
      inspectionDay: false,
      sliceCount: 1,
      qualitySignals: ['早会仅 142 秒'],
      expectedState: 'complete',
      note: 'S04 早会 142 秒，资料完整但时长偏短。',
    },
    {
      meetingId: 'M-S08-HOST-091',
      storeId: 'S08',
      businessDate: '2026-12-02',
      meetingType: 'weekly_ops',
      startAt: '2026-12-02T09:00:00+08:00',
      endAt: '2026-12-02T09:40:00+08:00',
      durationSeconds: 2400,
      boundaryConfirmed: true,
      frameCoverage: 0.97,
      largestUnexplainedGapSeconds: 20,
      unknownOrOverlapShare: 0.04,
      effectiveSpeechSeconds: 1800,
      hostShare: 0.91,
      otherValidTurns: 2,
      inspectionDay: false,
      sliceCount: 2,
      qualitySignals: ['主持占比 0.91', '他人仅 2 轮'],
      expectedState: 'complete',
      note: 'S08 主持占比 0.91 且他人 2 轮，资料完整但发言结构失衡。',
    },
    {
      meetingId: 'M-S10-HIST-AVG-240',
      storeId: 'S10',
      businessDate: '2026-11-20',
      meetingType: 'morning_huddle',
      startAt: '2026-11-20T08:00:00+08:00',
      endAt: '2026-11-20T08:04:00+08:00',
      durationSeconds: 240,
      boundaryConfirmed: true,
      frameCoverage: 0.98,
      largestUnexplainedGapSeconds: 8,
      unknownOrOverlapShare: 0.03,
      effectiveSpeechSeconds: 240,
      hostShare: 0.66,
      otherValidTurns: 5,
      inspectionDay: false,
      sliceCount: 1,
      qualitySignals: ['历史早会均值 240 秒'],
      expectedState: 'complete',
      note: 'S10 历史均值 240 秒，作为检查日对比基线。',
    },
    {
      meetingId: 'M-S10-INSPECT-810',
      storeId: 'S10',
      businessDate: '2026-12-03',
      meetingType: 'morning_huddle',
      startAt: '2026-12-03T08:00:00+08:00',
      endAt: '2026-12-03T08:13:30+08:00',
      durationSeconds: 810,
      boundaryConfirmed: true,
      frameCoverage: 0.98,
      largestUnexplainedGapSeconds: 6,
      unknownOrOverlapShare: 0.03,
      effectiveSpeechSeconds: 810,
      hostShare: 0.63,
      otherValidTurns: 7,
      inspectionDay: true,
      sliceCount: 1,
      qualitySignals: ['检查日早会 810 秒', '历史均值 240 秒'],
      expectedState: 'complete',
      note: 'S10 检查日 810 秒，与历史均值 240 秒形成异常信号。',
    },
    {
      meetingId: 'M-S06-BRIEF-180',
      storeId: 'S06',
      businessDate: '2026-12-03',
      meetingType: 'briefing',
      startAt: '2026-12-03T08:30:00+08:00',
      endAt: '2026-12-03T08:33:00+08:00',
      durationSeconds: 180,
      boundaryConfirmed: true,
      frameCoverage: 0.99,
      largestUnexplainedGapSeconds: 5,
      unknownOrOverlapShare: 0.02,
      effectiveSpeechSeconds: 180,
      hostShare: 0.7,
      otherValidTurns: 3,
      inspectionDay: false,
      sliceCount: 1,
      qualitySignals: ['短会 180 秒'],
      expectedState: 'complete',
      note: '180 秒短会样例。',
    },
    {
      meetingId: 'M-S07-COVERAGE-085',
      storeId: 'S07',
      businessDate: '2026-12-03',
      meetingType: 'weekly_ops',
      startAt: '2026-12-03T09:00:00+08:00',
      endAt: '2026-12-03T09:30:00+08:00',
      durationSeconds: 1800,
      boundaryConfirmed: true,
      frameCoverage: 0.85,
      largestUnexplainedGapSeconds: 120,
      unknownOrOverlapShare: 0.08,
      effectiveSpeechSeconds: 1500,
      hostShare: 0.74,
      otherValidTurns: 4,
      inspectionDay: false,
      sliceCount: 2,
      qualitySignals: ['帧覆盖 0.85'],
      expectedState: 'partial',
      note: '覆盖 0.85 低于完整阈值，保持 partial。',
    },
    {
      meetingId: 'M-S05-TURNS-3',
      storeId: 'S05',
      businessDate: '2026-12-03',
      meetingType: 'morning_huddle',
      startAt: '2026-12-03T08:00:00+08:00',
      endAt: '2026-12-03T08:08:00+08:00',
      durationSeconds: 480,
      boundaryConfirmed: true,
      frameCoverage: 0.97,
      largestUnexplainedGapSeconds: 10,
      unknownOrOverlapShare: 0.04,
      effectiveSpeechSeconds: 420,
      hostShare: 0.61,
      otherValidTurns: 3,
      inspectionDay: false,
      sliceCount: 1,
      qualitySignals: ['他人有效 3 轮'],
      expectedState: 'complete',
      note: '3 轮他人有效发言样例。',
    },
    {
      meetingId: 'M-S09-TRAINING',
      storeId: 'S09',
      businessDate: '2026-12-03',
      meetingType: 'training',
      startAt: '2026-12-03T14:00:00+08:00',
      endAt: '2026-12-03T14:40:00+08:00',
      durationSeconds: 2400,
      boundaryConfirmed: true,
      frameCoverage: 0.96,
      largestUnexplainedGapSeconds: 30,
      unknownOrOverlapShare: 0.05,
      effectiveSpeechSeconds: 1700,
      hostShare: 0.95,
      otherValidTurns: 1,
      inspectionDay: false,
      sliceCount: 2,
      qualitySignals: ['培训反例', '主持占比 0.95', '他人仅 1 轮'],
      expectedState: 'complete',
      note: '培训反例：资料完整但不能把培训会当成经营会议评价。',
    },
  ]
  const fixtures: SeedMeetingFixture[] = seeds.map((seed) => toFixture(seed))

  return {
    fixtures,
    historyGap: {
      storeId: 'S10',
      historicalMeetingCount: 2,
      averageEffectiveSpeechSeconds: 240,
      note: '不足 3 场历史，不能据此形成稳定基线。',
    },
    notes: [
      'S02 长会为 partial；覆盖不足与边界确认分别影响状态。',
      'S08 主持占比 0.91 且他人 2 轮；S10 检查日 810 秒对比历史均值 240 秒。',
      '另有 180 秒、覆盖 0.85、3 轮、不足 3 场历史与培训反例。',
    ],
  }
}
