import type {
  AlertState,
  AnswerRating,
  ApprovalState,
  AssetState,
  AuditResult,
  Capability,
  ChangeType,
  Channel,
  ConnectionState,
  ConsentStatus,
  DecisionIntent,
  DeviceKind,
  DirectorState,
  EventCategory,
  EventTag,
  ExecutionState,
  ExternalReportStatus,
  FeedbackChannel,
  Grade,
  GrantState,
  JobState,
  KnowledgeState,
  Location,
  MappingState,
  MatchStatus,
  MeetingState,
  MeetingType,
  MetricStatus,
  MetricUnit,
  ObservationState,
  OccurrenceStatus,
  OutcomeState,
  PhotoLabel,
  PrivacyRequestType,
  ProcessingStage,
  ProposalState,
  ReadinessState,
  RegressionGroup,
  ReportSection,
  ReportState,
  ReportType,
  RequestState,
  RetentionState,
  ReviewState,
  Role,
  RoleBand,
  RuleNodeKind,
  RuleOperator,
  ServiceError,
  Sensitivity,
  ShareState,
  SourceAccessPath,
  SpeakerIdentity,
  StatementOrigin,
  SubmissionResult,
  TalentDataState,
  TalentReviewState,
  TranscriptSource,
  VadState,
  ValueSource,
} from './enums'
import type { BusinessDate, DateTime, Id, Ratio, Text } from './primitives'

export interface Store {
  storeId: Id
  name: string
  regionId: Id
  partnerUserId: Id
  managerUserId: Id
  staffRange: string
  hasMeetingRoom: boolean
  synthetic: boolean
}

export interface Principal {
  userId: Id
  displayName: string
  roles: Role[]
  storeIds: Id[]
  libraryIds: Id[]
  capabilities: Capability[]
  grantIds: Id[]
  validFrom: DateTime
  validUntil: DateTime | null
  employeeId: Id | null
}

export interface AccessGrant {
  grantId: Id
  granteeUserId: Id
  capabilities: Capability[]
  storeIds: Id[]
  libraryIds: Id[]
  resourceIds: Id[]
  purpose: Text
  approvalActorIds: Id[]
  grantedBy: Id
  validFrom: DateTime
  expiresAt: DateTime
  status: GrantState
  revision: number
}

export interface Device {
  deviceId: Id
  serialNumber: string
  model: string
  kind: DeviceKind
  ownerOpsUserId: Id
  currentBindingId: Id | null
  revision: number
  sdkSupported: boolean | null
  accessPaths: SourceAccessPath[]
}

export interface DeviceBinding {
  bindingId: Id
  deviceId: Id
  storeId: Id
  pointId: Id
  sourceLocation: Location
  wearerUserId: Id | null
  connectionId: Id | null
  effectiveFrom: DateTime
  effectiveTo: DateTime | null
  reason: Text
  revision: number
}

export interface Observation {
  domain: string
  state: ObservationState
  observedAt: DateTime | null
  source: string
  value: number | null
  reasonCode: string | null
}

export interface DeviceHealth {
  deviceId: Id
  host: Observation
  usb: Observation
  process: Observation
  audioFrames: Observation
  upload: Observation
  asr: Observation
  vad: VadState
  vadObservedAt: DateTime | null
  lastFrameAt: DateTime | null
  frameCount: number | null
  backlogCount: number | null
  cacheFreeBytes: number | null
  batteryPct: number | null
  activeAccessPath: SourceAccessPath | null
  sdkInput: Observation | null
}

export interface Alert {
  alertId: Id
  deviceId: Id
  domain: string
  state: AlertState
  occurrences: number
  firstSeenAt: DateTime
  lastSeenAt: DateTime
  acknowledgedBy: Id | null
  recoveryObservationAt: DateTime | null
  escalationLevel: number
  revision: number
}

export interface InspectionRecord {
  inspectionId: Id
  storeId: Id
  businessDate: BusinessDate
  inspectorUserId: Id
  powerChecked: boolean
  usbChecked: boolean
  syncNote: Text
  unsyncedConfirmed: boolean | null
  submittedAt: DateTime
}

export interface VoiceprintProfile {
  profileId: Id
  employeeId: Id
  storeId: Id
  applicableLocations: Location[]
  consent: ConsentStatus
  sampleCount: number
  qualityPassed: boolean
  active: boolean
  templateVersion: number
  disabledAt: DateTime | null
  purgeDueAt: DateTime | null
  samplesExpireAt: DateTime | null
}

export interface DataGap {
  gapId: Id
  storeId: Id
  deviceId: Id | null
  startAt: DateTime
  endAt: DateTime | null
  domain: string
  reasonCode: string
  recoverable: boolean
  sourceRef: string
}

export interface FeishuConnection {
  connectionId: Id
  ownerUserId: Id
  externalOwnerId: Id
  scopeNames: string[]
  authStatus: ConnectionState
  expiresAt: DateTime | null
  scanWindowStart: DateTime
  scanWindowEnd: DateTime
  nextPage: string | null
  watermark: DateTime | null
  revision: number
}

export interface IngestJob {
  jobId: Id
  recordingId: Id | null
  connectionId: Id | null
  stage: ProcessingStage
  state: JobState
  attempt: number
  maxRetries: number
  errorCode: ServiceError | null
  retryAt: DateTime | null
  mappingState: MappingState
  revision: number
}

export interface AudioRange {
  recordingId: Id
  fromMs: number
  toMs: number
}

export interface Recording {
  recordingId: Id
  storeId: Id | null
  pointId: Id | null
  deviceId: Id | null
  bindingId: Id | null
  wakeId: Id | null
  channel: Channel
  externalRecordId: Id | null
  sourceLocation: Location
  occurredAt: DateTime
  businessDate: BusinessDate
  ingestedAt: DateTime
  durationMs: number
  checksum: string
  audioReady: boolean
  textReady: boolean
  readiness: ReadinessState
  consent: ConsentStatus
  sensitivity: Sensitivity
  audioRetention: RetentionState
  audioRetentionUntil: DateTime
  textRetentionUntil: DateTime
  defaultTranscriptId: Id | null
  chosenTranscriptId: Id | null
  revision: number
  accessPath: SourceAccessPath | null
}

export interface ScoreObservation {
  score: number | null
  method: string
  modelVersion: string | null
  calibrated: boolean
  nullReason: string | null
}

export interface TranscriptLine {
  lineId: Id
  fromMs: number
  toMs: number
  text: Text
  employeeId: Id | null
  speakerIdentity: SpeakerIdentity | null
  asrScore: ScoreObservation
  identityScore: ScoreObservation
  overlap: boolean
}

export interface TranscriptVersion {
  transcriptId: Id
  recordingId: Id
  source: TranscriptSource
  engineVersion: string
  createdAt: DateTime
  contentHash: string
  parentTranscriptId: Id | null
  lines: TranscriptLine[]
  alignmentAvailable: boolean
  loungeLines: LoungeTranscriptLine[]
}

export interface EvidenceProjection {
  projectionId: Id
  sourceId: Id
  sourceRevision: number
  storeId: Id
  sensitivity: Sensitivity
  summary: Text
  reviewedBy: Id
  reviewedAt: DateTime
  valid: boolean
  revision: number
}

export interface EventDetail {
  fieldKey: string
  value: Text | null
  evidenceRanges: AudioRange[]
  missingReason: string | null
}

export interface StructuredEvent {
  eventId: Id
  recordingId: Id
  storeId: Id
  businessDate: BusinessDate
  occurredAt: DateTime
  referencedEventAt: DateTime | null
  category: EventCategory
  tags: EventTag[]
  statementOrigin: StatementOrigin
  occurrenceStatus: OccurrenceStatus
  speakerIdentity: SpeakerIdentity
  employeeId: Id | null
  externalReportStatus: ExternalReportStatus
  duplicateOf: Id | null
  reviewStatus: ReviewState
  chosenTranscriptId: Id | null
  details: EventDetail[]
  photoIds: Id[]
  evidenceRanges: AudioRange[]
  projectionId: Id | null
  assignedReviewerId: Id | null
  nextReviewAt: DateTime | null
  revision: number
  occurredLocation: Location | null
}

export interface PhotoEvidence {
  photoId: Id
  storeId: Id
  assetId: Id
  capturedAt: DateTime
  sourceRef: string
  label: PhotoLabel
  sensitivity: Sensitivity
  reviewedBy: Id | null
  caption: Text
  revision: number
}

export interface DownstreamMatchReceipt {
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

export interface EventChange {
  changeId: Id
  sequence: number
  eventId: Id
  revision: number
  changeType: ChangeType
  occurredAt: DateTime
  reasonCode: string
  projectionId: Id | null
}

export interface LoungeObservation {
  observationId: Id
  storeId: Id
  windowStart: BusinessDate
  windowEnd: BusinessDate
  topicKey: string
  topicLabel: string
  independentRecordingIds: Id[]
  businessDates: BusinessDate[]
  positiveCount: number
  neutralCount: number
  negativeCount: number
  unknownCount: number
  reviewedProjectionId: Id | null
  sufficient: boolean
  recurring: boolean
}

export interface MeetingSlice {
  sliceId: Id
  range: AudioRange
  state: JobState
  attempt: number
}

export interface MeetingTopic {
  topicId: Id
  name: string
  ranges: AudioRange[]
  anchorVersionId: Id | null
  summary: Text
  ownerRole: string | null
  externalActionRef: string | null
}

export interface Attendance {
  employeeId: Id
  confirmedFrom: DateTime
  confirmedUntil: DateTime
  sourceRef: string
  validTurns: number
  confirmedSpeechSeconds: number
}

export interface MeetingRecord {
  meetingId: Id
  storeId: Id
  businessDate: BusinessDate
  meetingType: MeetingType
  startAt: DateTime
  endAt: DateTime
  hostEmployeeId: Id | null
  boundaryConfirmed: boolean
  // Derived from coverage facts via deriveMeetingState; never written by callers.
  readonly state: MeetingState
  frameCoverage: Ratio | null
  largestUnexplainedGapSeconds: number | null
  unknownOrOverlapShare: Ratio | null
  effectiveSpeechSeconds: number | null
  hostShare: Ratio | null
  otherValidTurns: number | null
  inspectionDay: boolean | null
  slices: MeetingSlice[]
  topics: MeetingTopic[]
  attendance: Attendance[]
  qualitySignals: string[]
  ruleVersion: string
  anchorVersionId: Id | null
  projectionId: Id | null
  revision: number
}

export interface StrategicAnchor {
  anchorId: Id
  version: string
  name: string
  description: Text
  keywords: string[]
  storeIds: Id[]
  validFrom: BusinessDate
  validUntil: BusinessDate
  state: AssetState
  publishedBy: Id | null
}

export interface TalentInputs {
  meetingCount: number
  confirmedSpeechSeconds: number
  evidenceMeetingIds: Id[]
  validTurns: number | null
  executableSolutions: number | null
  strategyRelevantTurns: number | null
  strategyAlignedTurns: number | null
  dueVerifiableActions: number | null
  onTimeAcceptedActions: number | null
  unknownDueActions: number
  profitMargin: number | null
  validComplaintRate: Ratio | null
  personalSatisfaction: Ratio | null
  acceptedServiceCompletion: Ratio | null
  resultSourceRefs: string[]
}

export interface TalentAssessment {
  assessmentId: Id
  employeeId: Id
  storeId: Id
  roleBand: RoleBand
  periodStart: BusinessDate
  periodEnd: BusinessDate
  inputs: TalentInputs
  // Derived from inputs; grades stay null unless dataState is complete.
  readonly dataState: TalentDataState
  reviewState: TalentReviewState
  participationScore: number | null
  solutionScore: number | null
  alignmentScore: number | null
  fulfilmentScore: number | null
  meetingScore: number | null
  resultScore: number | null
  finalScore: number | null
  suggestedGrade: Grade | null
  confirmedGrade: Grade | null
  overrideReason: Text | null
  supportRanges: AudioRange[]
  counterRanges: AudioRange[]
  counterNotObserved: boolean
  formulaVersion: string
  reviewedBy: Id | null
  expiresAt: DateTime
  revision: number
}

export interface MetricObservation {
  observationId: Id
  key: string
  storeIds: Id[]
  periodStart: DateTime
  periodEnd: DateTime
  unit: MetricUnit
  value: number | null
  numerator: number | null
  denominator: number | null
  status: MetricStatus
  coverage: Ratio | null
  sourceSystem: string
  sourceRef: string
  definitionVersion: string
  observedAt: DateTime
  sensitivity: Sensitivity
}

export interface KnowledgeLibrary {
  libraryId: Id
  ownerUserId: Id
  name: string
  delegatedUserIds: Id[]
}

export interface KnowledgeItem {
  itemId: Id
  libraryId: Id
  sourceRef: string
  sourceRange: string
  title: string
  content: Text
  tags: string[]
  state: KnowledgeState
  reviewedBy: Id | null
  version: string
  expiresAt: DateTime | null
  conflictsWith: Id[]
}

export interface RuleNode {
  nodeId: Id
  kind: RuleNodeKind
  metricKey: string | null
  operator: RuleOperator | null
  threshold: number | null
  onTrue: Id | null
  onFalse: Id | null
  outputTemplate: Text | null
}

export interface RegressionCase {
  caseId: Id
  group: RegressionGroup
  inputFixtureId: Id
  expectedResult: Text
  actualResult: Text | null
  passed: boolean | null
  runBy: Id | null
  runAt: DateTime | null
  assetVersion: string
}

export interface SkillVersion {
  skillVersionId: Id
  skillId: Id
  version: string
  ownerUserId: Id
  libraryId: Id
  trigger: Text
  requiredMetricKeys: string[]
  optionalMetricKeys: string[]
  nodes: RuleNode[]
  valueRuleVersionIds: Id[]
  exampleRefs: string[]
  state: AssetState
  regressionCases: RegressionCase[]
  approvedBy: Id | null
  publishedAt: DateTime | null
}

export interface ValueRuleVersion {
  ruleVersionId: Id
  version: string
  ownerUserId: Id
  hardRule: boolean
  description: Text
  blockedPatterns: string[]
  allowedExceptions: string[]
  state: AssetState
  regressionCases: RegressionCase[]
  approvalActorIds: Id[]
}

export interface SkillShare {
  shareId: Id
  skillVersionId: Id
  fromUserId: Id
  toUserId: Id
  state: ShareState
  offeredAt: DateTime
  respondedAt: DateTime | null
}

export interface DirectorFact {
  text: Text
  metricObservationId: Id | null
  projectionId: Id | null
  knowledgeItemId: Id | null
  version: string
  valid: boolean
}

export interface DirectorSession {
  sessionId: Id
  askerUserId: Id
  storeIds: Id[]
  periodStart: BusinessDate
  periodEnd: BusinessDate
  question: Text
  skillVersionId: Id
  knowledgeVersionIds: Id[]
  valueRuleVersionIds: Id[]
  state: DirectorState
  rewriteCount: number
  facts: DirectorFact[]
  gaps: string[]
  hypotheses: string[]
  advice: string[]
  guardrailReasons: string[]
  createdAt: DateTime
  revision: number
}

export interface Feedback {
  feedbackId: Id
  sessionId: Id
  rating: AnswerRating
  channels: FeedbackChannel[]
  comment: Text
  proposalIds: Id[]
  idempotencyKey: string
  createdBy: Id
  createdAt: DateTime
}

export interface RevisionProposal {
  proposalId: Id
  channel: FeedbackChannel
  targetAssetId: Id
  baselineVersion: string
  feedbackIds: Id[]
  state: ProposalState
  proposedVersion: string | null
  reviewerUserId: Id | null
  reason: Text
  revision: number
}

export interface DecisionTracking {
  decisionId: Id
  sessionId: Id
  intent: DecisionIntent
  executionState: ExecutionState
  executionStartedAt: DateTime | null
  externalReceiptRef: string | null
  outcomeState: OutcomeState
  observationDueAt: DateTime | null
  beforeObservationIds: Id[]
  afterObservationIds: Id[]
  confoundingNotes: Text
  revision: number
}

export interface ReportField {
  section: ReportSection
  text: Text | null
  source: ValueSource
  sourceIds: Id[]
  sourceVersions: string[]
  manualNote: Text | null
}

export interface DailyReport {
  reportId: Id
  storeId: Id
  businessDate: BusinessDate
  reportType: ReportType
  templateVersion: string
  fields: ReportField[]
  gapNote: Text | null
  limitedScopeConfirmed: boolean
  state: ReportState
  createdBy: Id
  lastEditedBy: Id
  takeoverReason: Text | null
  correctionOfSubmissionId: Id | null
  confirmationId: Id | null
  currentSubmissionId: Id | null
  oaApproval: ApprovalState
  revision: number
}

export interface ConfirmationSnapshot {
  confirmationId: Id
  reportId: Id
  revision: number
  templateVersion: string
  fields: ReportField[]
  gapNote: Text | null
  storeId: Id
  businessDate: BusinessDate
  sourceIds: Id[]
  sourceVersions: string[]
  payloadHash: string
  confirmedBy: Id
  confirmedAt: DateTime
  valid: boolean
}

export interface ReportSubmission {
  submissionId: Id
  reportId: Id
  revision: number
  confirmationId: Id
  idempotencyKey: string
  payloadHash: string
  submittedBy: Id
  oaAuthorUserId: Id
  result: SubmissionResult
  oaRecordId: Id | null
  acceptedAt: DateTime | null
  lastQueriedAt: DateTime | null
  errorCode: string | null
  attempt: number
}

export interface PrivacyRequest {
  requestId: Id
  requestType: PrivacyRequestType
  resourceIds: Id[]
  state: RequestState
  reason: Text
  reviewedBy: Id | null
  decisionReason: Text | null
  holdReason: Text | null
  holdApprovedBy: Id | null
  reviewDueAt: DateTime | null
  createdAt: DateTime
  revision: number
}

export interface AuditEvent {
  auditId: Id
  actorUserId: Id
  action: string
  resourceId: Id
  purpose: string | null
  result: AuditResult
  requestId: Id
  occurredAt: DateTime
  beforeVersion: string | null
  afterVersion: string | null
  reportId: Id | null
  submissionId: Id | null
  payloadHash: string | null
  errorCode: string | null
}

export interface LoungeTranscriptLine {
  lineId: Id
  fromMs: number
  toMs: number
  text: Text
  asrScore: ScoreObservation
  overlap: boolean
}

export interface Employee {
  employeeId: Id
  displayName: string
  employmentActive: boolean
  synthetic: boolean
}

export interface EmploymentAssignment {
  assignmentId: Id
  employeeId: Id
  storeId: Id
  roleBand: RoleBand
  effectiveFrom: DateTime
  effectiveTo: DateTime | null
}

export interface WakeEvent {
  wakeId: Id
  deviceId: Id
  bindingId: Id
  startAt: DateTime
  endAt: DateTime
  recordingId: Id | null
  discardReason: string | null
}
