import type { FeishuConnection, IngestJob, Recording } from '../domain/models'
import type { SeedIngestCase, SeedIngestData } from './types'

const SCAN_START = '2026-12-03T06:00:00+08:00'
const SCAN_END = '2026-12-04T06:00:00+08:00'

function recording(recordingId: string, overrides: Partial<Recording> = {}): Recording {
  return {
    recordingId,
    storeId: 'S03',
    pointId: 'PT-S03-BEAN-01',
    deviceId: 'S03-BEAN-01',
    bindingId: 'BND-S03-BEAN-01',
    wakeId: null,
    channel: 'bean_feishu_minutes',
    externalRecordId: `MOCK-MINUTES-${recordingId}`,
    sourceLocation: 'mobile',
    occurredAt: '2026-12-03T15:00:00+08:00',
    businessDate: '2026-12-03',
    ingestedAt: '2026-12-03T15:05:00+08:00',
    durationMs: 180000,
    checksum: `hash-${recordingId}`,
    audioReady: true,
    textReady: true,
    readiness: 'ready',
    consent: 'granted',
    sensitivity: 'L1',
    audioRetention: 'active',
    audioRetentionUntil: '2027-01-03T15:00:00+08:00',
    textRetentionUntil: '2027-03-03T15:00:00+08:00',
    defaultTranscriptId: null,
    chosenTranscriptId: null,
    revision: 1,
    accessPath: 'feishu_minutes',
    ...overrides,
  }
}

const CONNECTIONS: FeishuConnection[] = [
  {
    connectionId: 'CONN-KNOWLEDGE-EXPIRED',
    ownerUserId: 'U-KNOWLEDGE',
    externalOwnerId: 'MOCK-FEISHU-KNOWLEDGE',
    scopeNames: ['minutes:read'],
    authStatus: 'expired',
    expiresAt: '2026-12-03T00:00:00+08:00',
    scanWindowStart: SCAN_START,
    scanWindowEnd: SCAN_END,
    nextPage: null,
    watermark: '2026-12-02T23:00:00+08:00',
    revision: 1,
  },
  {
    connectionId: 'CONN-FOUNDER-PAGE2',
    ownerUserId: 'U-FOUNDER',
    externalOwnerId: 'MOCK-FEISHU-FOUNDER',
    scopeNames: ['minutes:read'],
    authStatus: 'authorized',
    expiresAt: '2027-03-01T00:00:00+08:00',
    scanWindowStart: SCAN_START,
    scanWindowEnd: SCAN_END,
    nextPage: '2',
    watermark: '2026-12-03T23:00:00+08:00',
    revision: 2,
  },
]

const JOBS: IngestJob[] = [
  {
    jobId: 'JOB-KNOWLEDGE-PAUSED',
    recordingId: null,
    connectionId: 'CONN-KNOWLEDGE-EXPIRED',
    stage: 'discover',
    state: 'blocked',
    attempt: 1,
    maxRetries: 3,
    errorCode: 'AUTH_EXPIRED',
    retryAt: null,
    mappingState: 'unmapped',
    revision: 1,
  },
  {
    jobId: 'JOB-PAGE2-FAILED',
    recordingId: null,
    connectionId: 'CONN-FOUNDER-PAGE2',
    stage: 'parse',
    state: 'failed',
    attempt: 1,
    maxRetries: 3,
    errorCode: 'RATE_LIMITED',
    retryAt: '2026-12-04T12:10:00+08:00',
    mappingState: 'unmapped',
    revision: 2,
  },
  {
    jobId: 'JOB-CONTRACT-CHANGED',
    recordingId: 'REC-INGEST-CONTRACT',
    connectionId: 'CONN-FOUNDER-PAGE2',
    stage: 'parse',
    state: 'failed',
    attempt: 1,
    maxRetries: 3,
    errorCode: 'CONTRACT_CHANGED',
    retryAt: null,
    mappingState: 'unmapped',
    revision: 2,
  },
  {
    jobId: 'JOB-TEXT-OK-MEDIA-FAILED',
    recordingId: 'REC-INGEST-TEXT-ONLY',
    connectionId: 'CONN-FOUNDER-PAGE2',
    stage: 'download',
    state: 'failed',
    attempt: 2,
    maxRetries: 3,
    errorCode: 'DEPENDENCY_MISSING',
    retryAt: null,
    mappingState: 'mapped',
    revision: 3,
  },
  {
    jobId: 'JOB-MAPPING-AMBIGUOUS',
    recordingId: 'REC-INGEST-AMBIGUOUS',
    connectionId: 'CONN-FOUNDER-PAGE2',
    stage: 'structure',
    state: 'blocked',
    attempt: 1,
    maxRetries: 3,
    errorCode: 'VALIDATION_ERROR',
    retryAt: null,
    mappingState: 'ambiguous',
    revision: 2,
  },
]

const RECORDINGS: Recording[] = [
  recording('REC-INGEST-CONTRACT', {
    storeId: null,
    pointId: null,
    deviceId: null,
    bindingId: null,
    readiness: 'blocked',
    audioReady: false,
    textReady: false,
  }),
  recording('REC-INGEST-TEXT-ONLY', {
    audioReady: false,
    textReady: true,
    readiness: 'partial_ready',
  }),
  recording('REC-INGEST-DUP-A', {
    externalRecordId: 'MOCK-MINUTES-9001',
    checksum: 'hash-9001-original',
  }),
  recording('REC-INGEST-DUP-B', {
    externalRecordId: 'MOCK-MINUTES-9001',
    checksum: 'hash-9001-changed',
  }),
  recording('REC-INGEST-AMBIGUOUS', {
    storeId: null,
    pointId: null,
    deviceId: null,
    bindingId: null,
    readiness: 'blocked',
  }),
]

function createCases(): SeedIngestCase[] {
  return [
    {
      caseId: 'ingest-auth-expired',
      title: '授权过期只暂停一个连接',
      connectionId: 'CONN-KNOWLEDGE-EXPIRED',
      jobId: 'JOB-KNOWLEDGE-PAUSED',
      expectedEffect: '仅 CONN-KNOWLEDGE-EXPIRED 暂停；其他连接继续扫描。',
      expectedError: 'AUTH_EXPIRED',
      note: '本人恢复自己的授权，不影响其他连接。',
    },
    {
      caseId: 'ingest-page2-failed',
      title: '页 2 失败不推进水位',
      connectionId: 'CONN-FOUNDER-PAGE2',
      jobId: 'JOB-PAGE2-FAILED',
      expectedEffect: '水位停在 2026-12-03T23:00:00+08:00，页 2 可重试。',
      expectedError: 'RATE_LIMITED',
      note: '分页失败不能跳过该页资料。',
    },
    {
      caseId: 'ingest-contract-changed',
      title: '契约变化',
      connectionId: 'CONN-FOUNDER-PAGE2',
      jobId: 'JOB-CONTRACT-CHANGED',
      expectedEffect: '仅该阶段阻断，提示契约变化后重试。',
      expectedError: 'CONTRACT_CHANGED',
      note: 'contract_changed 只影响对应连接阶段。',
    },
    {
      caseId: 'ingest-text-media-split',
      title: '文本成功媒体失败',
      connectionId: 'CONN-FOUNDER-PAGE2',
      jobId: 'JOB-TEXT-OK-MEDIA-FAILED',
      expectedEffect: '文本 ready、音频未就绪，保持 partial_ready。',
      expectedError: 'DEPENDENCY_MISSING',
      note: '音频与文字分别就绪，不把两者混成一个状态。',
    },
    {
      caseId: 'ingest-duplicate-hash',
      title: '重复妙记与 hash 变化',
      connectionId: null,
      jobId: null,
      expectedEffect: '同一外部记录出现两份 checksum 不同，需人工判断重复与版本。',
      expectedError: 'VALIDATION_ERROR',
      note: '重复妙记不自动合并，hash 变化需保留两份材料。',
    },
    {
      caseId: 'ingest-mapping-ambiguous',
      title: '映射歧义',
      connectionId: 'CONN-FOUNDER-PAGE2',
      jobId: 'JOB-MAPPING-AMBIGUOUS',
      expectedEffect: '录音不猜门店与佩戴者，进入隔离等待映射。',
      expectedError: 'VALIDATION_ERROR',
      note: '映射歧义时 storeId 与 binding 保持空，不猜测。',
    },
  ]
}

export function createIngestScenarioData(): SeedIngestData {
  return {
    connections: CONNECTIONS.map((connection) => ({
      ...connection,
      scopeNames: [...connection.scopeNames],
    })),
    jobs: JOBS.map((job) => ({ ...job })),
    recordings: RECORDINGS.map((item) => ({ ...item })),
    cases: createCases(),
    notes: [
      '授权过期只暂停一个连接；页 2 失败不推进水位。',
      '文本成功媒体失败保持 partial_ready；映射歧义时不猜门店与佩戴者。',
      '重复妙记与 hash 变化保留两份材料，等待人工判断。',
    ],
  }
}
