import type { LoungeObservation } from '../domain/models'
import type { SeedLoungeData } from './types'

function observation(seed: LoungeObservation): LoungeObservation {
  return {
    ...seed,
    independentRecordingIds: [...seed.independentRecordingIds],
    businessDates: [...seed.businessDates],
  }
}

export function createLoungeScenarioData(): SeedLoungeData {
  const observations: LoungeObservation[] = [
    observation({
      observationId: 'LOUNGE-S03-REVIEWED',
      storeId: 'S03',
      windowStart: '2026-12-02',
      windowEnd: '2026-12-03',
      topicKey: 'service_attitude',
      topicLabel: '服务态度',
      independentRecordingIds: ['L-S03-1', 'L-S03-2', 'L-S03-3'],
      businessDates: ['2026-12-02', '2026-12-03'],
      positiveCount: 0,
      neutralCount: 1,
      negativeCount: 2,
      unknownCount: 0,
      reviewedProjectionId: 'PROJ-LOUNGE-S03',
      sufficient: true,
      recurring: true,
    }),
    observation({
      observationId: 'LOUNGE-S06-INSUFFICIENT',
      storeId: 'S06',
      windowStart: '2026-12-03',
      windowEnd: '2026-12-03',
      topicKey: 'waiting_experience',
      topicLabel: '等待体验',
      independentRecordingIds: ['L-S06-1', 'L-S06-2'],
      businessDates: ['2026-12-03'],
      positiveCount: 0,
      neutralCount: 0,
      negativeCount: 2,
      unknownCount: 0,
      reviewedProjectionId: 'PROJ-LOUNGE-S06',
      sufficient: false,
      recurring: false,
    }),
    observation({
      observationId: 'LOUNGE-S04-SINGLE-DAY',
      storeId: 'S04',
      windowStart: '2026-12-03',
      windowEnd: '2026-12-03',
      topicKey: 'waiting_experience',
      topicLabel: '等待体验',
      independentRecordingIds: ['L-S04-1', 'L-S04-2', 'L-S04-3'],
      businessDates: ['2026-12-03'],
      positiveCount: 1,
      neutralCount: 1,
      negativeCount: 1,
      unknownCount: 0,
      reviewedProjectionId: 'PROJ-LOUNGE-S04',
      sufficient: false,
      recurring: false,
    }),
    observation({
      observationId: 'LOUNGE-S05-SPLIT-SEGMENTS',
      storeId: 'S05',
      windowStart: '2026-12-03',
      windowEnd: '2026-12-03',
      topicKey: 'service_attitude',
      topicLabel: '服务态度',
      independentRecordingIds: ['L-S05-1'],
      businessDates: ['2026-12-03'],
      positiveCount: 0,
      neutralCount: 0,
      negativeCount: 2,
      unknownCount: 0,
      reviewedProjectionId: 'PROJ-LOUNGE-S05',
      sufficient: false,
      recurring: false,
    }),
  ]

  return {
    observations,
    notes: [
      'S03 为三个独立录音、两个业务日且审核通过，足够形成群体观察。',
      'S06 两片不足；S04 单日三片仍不足。',
      '同一录音切三段不增加独立样本；群体观察无个人字段。',
    ],
  }
}
