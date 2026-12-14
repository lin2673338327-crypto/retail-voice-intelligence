import type {
  AccessGrant,
  Alert,
  DailyReport,
  DataGap,
  Device,
  DeviceBinding,
  DeviceHealth,
  Employee,
  EmploymentAssignment,
  EventChange,
  Feedback,
  FeishuConnection,
  IngestJob,
  KnowledgeLibrary,
  LoungeObservation,
  MetricObservation,
  PrivacyRequest,
  Principal,
  Recording,
  RevisionProposal,
  SkillShare,
  Store,
  TalentInputs,
  TranscriptVersion,
  VoiceprintProfile,
} from '../domain/models'
import type {
  Capability,
  DirectorState,
  ExternalReportStatus,
  Grade,
  GrantState,
  JobState,
  MatchStatus,
  MeetingState,
  MeetingType,
  OccurrenceStatus,
  ReportState,
  ReviewState,
  Role,
  RoleBand,
  ServiceError,
  SpeakerIdentity,
  StatementOrigin,
  SubmissionResult,
  TalentDataState,
  TalentReviewState,
} from '../domain/enums'
import type { BusinessDate, DateTime, Id, Ratio, Text } from '../domain/primitives'

export type SeedScenarioId =
  | 'SCN-S03'
  | 'SCN-MEETING'
  | 'SCN-TALENT'
  | 'SCN-DIRECTOR'
  | 'SCN-EVOLUTION'
  | 'SCN-DAY'
  | 'SCN-OPS'
  | 'SCN-INGEST'
  | 'SCN-VERSION'
  | 'SCN-LOUNGE'
  | 'SCN-PRIVACY'
  | 'SCN-SHARE'
  | 'SCN-PERMISSION'
  | 'SCN-PERSISTENCE'

export interface SeedScenarioDefinition {
  id: SeedScenarioId
  title: string
  pageId: string
  description: Text
}

export interface SeedComplaintEvent {
  eventId: Id
  storeId: Id
  businessDate: BusinessDate
  occurrenceStatus: OccurrenceStatus
  statementOrigin: StatementOrigin
  speakerIdentity: SpeakerIdentity
  employeeId: Id | null
  reviewStatus: ReviewState
  duplicateOf: Id | null
  revision: number
  projectionId: Id | null
  referencedEventAt: DateTime | null
  summary: Text
}

export interface SeedBackgroundOaRecord {
  oaRecordId: Id
  storeId: Id
  businessDate: BusinessDate
  externalReference: string
  summary: Text
  recordedAt: DateTime
}

export interface SeedMatchReceipt {
  receiptId: Id
  eventId: Id
  eventRevision: number
  externalReference: string
  storeId: Id
  businessDate: BusinessDate
  matchStatus: MatchStatus
  reportStatus: ExternalReportStatus
  oaRecordIds: Id[]
  observedAt: DateTime
  coverageStart: DateTime
  coverageEnd: DateTime
  coverageComplete: boolean
  reasonCode: string
  receiptVersion: number
}

export interface SeedS03Counts {
  mainCandidates: number
  backgroundRecords: number
  matchedReceipts: number
  unmatchedReceipts: number
}

export interface SeedS03Data {
  storeId: Id
  currentMainCandidates: SeedComplaintEvent[]
  historicalRetellings: SeedComplaintEvent[]
  backgroundOaRecords: SeedBackgroundOaRecord[]
  matchReceipts: SeedMatchReceipt[]
  receiptsLoaded: boolean
  counts: SeedS03Counts
  notes: string[]
}

export interface SeedMeetingSlice {
  sliceId: Id
  rangeFromMs: number
  rangeToMs: number
  state: JobState
}

export interface SeedMeetingFixture {
  meetingId: Id
  storeId: Id
  businessDate: BusinessDate
  meetingType: MeetingType
  startAt: DateTime
  endAt: DateTime
  durationSeconds: number
  hostEmployeeId: Id | null
  boundaryConfirmed: boolean
  frameCoverage: Ratio | null
  largestUnexplainedGapSeconds: number | null
  unknownOrOverlapShare: Ratio | null
  effectiveSpeechSeconds: number | null
  hostShare: Ratio | null
  otherValidTurns: number | null
  inspectionDay: boolean | null
  slices: SeedMeetingSlice[]
  qualitySignals: string[]
  expectedState: MeetingState
  note: Text
}

export interface SeedMeetingHistoryGap {
  storeId: Id
  historicalMeetingCount: number
  averageEffectiveSpeechSeconds: number | null
  note: Text
}

export interface SeedMeetingData {
  fixtures: SeedMeetingFixture[]
  historyGap: SeedMeetingHistoryGap
  notes: string[]
}

export type SeedTalentCaseKind =
  | 'complete_78_b'
  | 'insufficient_samples'
  | 'missing_fulfilment_receipt'
  | 'positive_only'
  | 'evidence_expired'

export interface SeedTalentScores {
  participation: number | null
  solution: number | null
  alignment: number | null
  fulfilment: number | null
  meeting: number | null
  result: number | null
  final: number | null
}

export interface SeedTalentCase {
  caseId: Id
  employeeId: Id
  storeId: Id
  roleBand: RoleBand
  periodStart: BusinessDate
  periodEnd: BusinessDate
  kind: SeedTalentCaseKind
  inputs: TalentInputs
  counterNotObserved: boolean
  expectedDataState: TalentDataState
  expectedReviewState: TalentReviewState
  expectedScores: SeedTalentScores
  expectedGrade: Grade | null
  expiresAt: DateTime
  note: Text
}

export interface SeedTalentData {
  primaryCaseId: Id
  cases: SeedTalentCase[]
  notes: string[]
}

export interface SeedDirectorCase {
  caseId: Id
  actorId: Id
  question: Text
  storeIds: Id[]
  metricIds: Id[]
  expectedState: DirectorState
  expectedError: ServiceError | null
  rewriteCount: number
  guardrailReasons: string[]
  expectedFacts: string[]
  expectedHypotheses: string[]
  expectedAdvice: string[]
  note: Text
}

export interface SeedDirectorData {
  cases: SeedDirectorCase[]
  metrics: MetricObservation[]
  notes: string[]
}

export interface SeedDayBranch {
  key: string
  title: Text
  description: Text
  expectedState: ReportState | null
  expectedError: ServiceError | null
  expectedSubmissionResult: SubmissionResult | null
  requiresIdempotencyKey: boolean
}

export interface SeedDayData {
  draft: DailyReport
  branches: SeedDayBranch[]
  notes: string[]
}

export interface SeedOpsCase {
  caseId: string
  title: Text
  storeId: Id
  deviceId: Id
  health: DeviceHealth
  gaps: DataGap[]
  expectedSignals: string[]
  note: Text
}

export interface SeedOpsData {
  cases: SeedOpsCase[]
  alerts: Alert[]
  notes: string[]
}

export interface SeedIngestCase {
  caseId: string
  title: Text
  connectionId: Id | null
  jobId: Id | null
  expectedEffect: Text
  expectedError: ServiceError | null
  note: Text
}

export interface SeedIngestData {
  connections: FeishuConnection[]
  jobs: IngestJob[]
  recordings: Recording[]
  cases: SeedIngestCase[]
  notes: string[]
}

export interface SeedVersionCase {
  caseId: string
  title: Text
  recordingId: Id
  chosenTranscriptId: Id | null
  incomingTranscriptId: Id | null
  expectedChosenTranscriptId: Id | null
  expectedError: ServiceError | null
  change: EventChange | null
  note: Text
}

export interface SeedVersionData {
  transcripts: TranscriptVersion[]
  cases: SeedVersionCase[]
  notes: string[]
}

export interface SeedLoungeData {
  observations: LoungeObservation[]
  notes: string[]
}

export interface SeedEvolutionData {
  proposals: RevisionProposal[]
  duplicateFeedback: Feedback[]
  baselineExpired: {
    proposalId: Id
    baselineVersion: string
    currentVersion: string
    expectedError: ServiceError
  }
  publishFailure: {
    skillVersionId: Id
    errorCode: ServiceError
    note: Text
  }
  versions: {
    skillVersionId: Id
    v1: string
    v2: string
    rollbackFrom: string
    rollbackTo: string
  }
  observationRule: Text
  notes: string[]
}

export interface SeedShareData {
  libraries: KnowledgeLibrary[]
  shares: SkillShare[]
  fewShotBlocked: {
    shareId: Id
    blockedItemId: Id
    requiredLibraryId: Id
    expectedError: ServiceError
    note: Text
  }
  revoke: {
    shareId: Id
    expectedState: 'revoked'
    oldSessionNote: Text
  }
  notes: string[]
}

export interface SeedPrivacyCheckpoint {
  checkpointId: string
  at: DateTime
  expectation: Text
}

export interface SeedPrivacyData {
  sensitiveRecording: Recording
  ordinaryRecording: Recording
  resignedProfile: VoiceprintProfile
  requests: PrivacyRequest[]
  checkpoints: SeedPrivacyCheckpoint[]
  notes: string[]
}

export interface SeedPermissionCase {
  caseId: string
  description: Text
  principalId: Id | null
  roles: Role[]
  capability: Capability
  storeId: Id | null
  grantStatus: GrantState | null
  expected: 'allowed' | 'denied'
  expectedError: ServiceError | null
  note: Text
}

export interface SeedPermissionData {
  cases: SeedPermissionCase[]
  notes: string[]
}

export interface SeedPersistenceData {
  mode: 'session_storage'
  sessionStorageKey: string
  targetRequirement: Text
  prototypeLimits: string[]
  persisted: string[]
  notPersisted: string[]
  refreshNote: Text
  resetNote: Text
}

export interface SeedScenarioDataMap {
  'SCN-S03': SeedS03Data
  'SCN-MEETING': SeedMeetingData
  'SCN-TALENT': SeedTalentData
  'SCN-DIRECTOR': SeedDirectorData
  'SCN-EVOLUTION': SeedEvolutionData
  'SCN-DAY': SeedDayData
  'SCN-OPS': SeedOpsData
  'SCN-INGEST': SeedIngestData
  'SCN-VERSION': SeedVersionData
  'SCN-LOUNGE': SeedLoungeData
  'SCN-PRIVACY': SeedPrivacyData
  'SCN-SHARE': SeedShareData
  'SCN-PERMISSION': SeedPermissionData
  'SCN-PERSISTENCE': SeedPersistenceData
}

export interface SeedOrganization {
  stores: Store[]
  devices: Device[]
  deviceBindings: DeviceBinding[]
  employees: Employee[]
  employmentAssignments: EmploymentAssignment[]
  principals: Principal[]
  accessGrants: AccessGrant[]
}

export interface CreateSeedStateOptions {
  generation?: number
  clock?: string
}

export interface SeedState<S extends SeedScenarioId = SeedScenarioId> {
  seedVersion: string
  scenarioId: S
  scenario: SeedScenarioDefinition
  generation: number
  clock: string
  businessDate: BusinessDate
  stores: Store[]
  devices: Device[]
  deviceBindings: DeviceBinding[]
  employees: Employee[]
  employmentAssignments: EmploymentAssignment[]
  principals: Principal[]
  accessGrants: AccessGrant[]
  scenarioData: SeedScenarioDataMap[S]
}

export interface SeedCounts {
  stores: number
  devices: number
  principals: number
  employees: number
  scenarios: number
  accessGrants: number
  deviceBindings: number
  employmentAssignments: number
}
