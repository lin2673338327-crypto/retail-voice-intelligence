import type {
  ScoreObservation,
  TranscriptLine,
  TranscriptVersion,
} from '../domain/models'
import type { TranscriptSource } from '../domain/enums'
import type { SeedVersionCase, SeedVersionData } from './types'

const RECORDING_ID = 'REC-S03-VERSION'

function score(value: number | null, method: string, modelVersion: string | null): ScoreObservation {
  return {
    score: value,
    method,
    modelVersion,
    calibrated: value !== null,
    nullReason: value === null ? '合成样本未给出置信度' : null,
  }
}

function line(
  lineId: string,
  fromMs: number,
  toMs: number,
  text: string,
  asr: number | null,
  employeeId: string | null,
): TranscriptLine {
  return {
    lineId,
    fromMs,
    toMs,
    text,
    employeeId,
    speakerIdentity: employeeId ? 'confirmed_employee' : 'unknown',
    asrScore: score(asr, 'asr_confidence', 'asr.v1'),
    identityScore: score(employeeId ? 0.93 : null, 'voiceprint_similarity', 'vp.v1'),
    overlap: false,
  }
}

function transcript(
  transcriptId: string,
  source: TranscriptSource,
  engineVersion: string,
  createdAt: string,
  parentTranscriptId: string | null,
  contentHash: string,
  lines: TranscriptLine[],
): TranscriptVersion {
  return {
    transcriptId,
    recordingId: RECORDING_ID,
    source,
    engineVersion,
    createdAt,
    contentHash,
    parentTranscriptId,
    lines,
    alignmentAvailable: true,
    loungeLines: [],
  }
}

function createTranscripts(): TranscriptVersion[] {
  return [
    transcript(
      'TR-S03-AUTO-V1',
      'private_asr',
      'asr.v1',
      '2026-12-04T09:00:00+08:00',
      null,
      'hash-tr-s03-auto-v1',
      [
        line('TR-S03-AUTO-V1-L01', 0, 4200, '顾客说结账等太久了。', 0.94, null),
        line('TR-S03-AUTO-V1-L02', 4200, 9000, '员工解释当时排队较多已经致歉。', 0.91, 'S03-EMP-02'),
      ],
    ),
    transcript(
      'TR-S03-MANUAL-V2',
      'manual',
      'manual',
      '2026-12-04T10:00:00+08:00',
      'TR-S03-AUTO-V1',
      'hash-tr-s03-manual-v2',
      [
        line('TR-S03-MANUAL-V2-L01', 0, 4200, '顾客说结账等太久了。', 0.94, null),
        line('TR-S03-MANUAL-V2-L02', 4200, 9000, '员工解释排队较多并已向顾客致歉。', 0.91, 'S03-EMP-02'),
      ],
    ),
    transcript(
      'TR-S03-AUTO-V3',
      'private_asr',
      'asr.v2',
      '2026-12-04T11:30:00+08:00',
      'TR-S03-AUTO-V1',
      'hash-tr-s03-auto-v3',
      [
        line('TR-S03-AUTO-V3-L01', 0, 4200, '顾客说结账等太久了。', 0.97, null),
        line('TR-S03-AUTO-V3-L02', 4200, 9000, '员工解释排队较多已经致歉。', 0.95, 'S03-EMP-02'),
      ],
    ),
  ]
}

function createCases(): SeedVersionCase[] {
  return [
    {
      caseId: 'version-default-pending',
      title: '低分歧默认版仍待确认',
      recordingId: RECORDING_ID,
      chosenTranscriptId: null,
      incomingTranscriptId: null,
      expectedChosenTranscriptId: null,
      expectedError: null,
      change: null,
      note: '低分歧自动版只是默认版，仍需人工确认。',
    },
    {
      caseId: 'version-manual-chosen',
      title: '人工版被选后新增 ASR 不覆盖',
      recordingId: RECORDING_ID,
      chosenTranscriptId: 'TR-S03-MANUAL-V2',
      incomingTranscriptId: 'TR-S03-AUTO-V3',
      expectedChosenTranscriptId: 'TR-S03-MANUAL-V2',
      expectedError: null,
      change: null,
      note: '新增 ASR 版本保留为候选，不覆盖已选定的人工版本。',
    },
    {
      caseId: 'version-concurrent-409',
      title: '并发编辑 409',
      recordingId: RECORDING_ID,
      chosenTranscriptId: 'TR-S03-MANUAL-V2',
      incomingTranscriptId: null,
      expectedChosenTranscriptId: 'TR-S03-MANUAL-V2',
      expectedError: 'VERSION_CONFLICT',
      change: null,
      note: '旧 revision 写入返回 VERSION_CONFLICT，保留未保存内容。',
    },
    {
      caseId: 'version-withdrawn-change',
      title: '撤回形成 change 并使引用失效',
      recordingId: RECORDING_ID,
      chosenTranscriptId: 'TR-S03-MANUAL-V2',
      incomingTranscriptId: null,
      expectedChosenTranscriptId: 'TR-S03-MANUAL-V2',
      expectedError: null,
      change: {
        changeId: 'CHG-S03-03-WITHDRAWN',
        sequence: 1,
        eventId: 'E-S03-03',
        revision: 2,
        changeType: 'withdrawn',
        occurredAt: '2026-12-04T11:00:00+08:00',
        reasonCode: 'source_withdrawn',
        projectionId: 'PROJ-S03-03',
      },
      note: '撤回写出一条 change，原引用投影失效并需重审。',
    },
  ]
}

export function createVersionScenarioData(): SeedVersionData {
  return {
    transcripts: createTranscripts(),
    cases: createCases(),
    notes: [
      '低分歧默认版仍待确认；人工版被选后新增 ASR 不覆盖。',
      '并发写入返回 409；撤回形成 change 并使引用失效。',
    ],
  }
}
