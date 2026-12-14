import type { DataState, GapExplanation } from '../components/common'
import type {
  AccessGrant,
  Alert,
  DataGap,
  Device,
  DeviceBinding,
  DeviceHealth,
  FeishuConnection,
  IngestJob,
  Observation,
  Principal,
  Recording,
  Store,
  VoiceprintProfile,
} from '../domain/models'
import type {
  AlertState,
  Capability,
  ConnectionState,
  JobState,
  MappingState,
  ObservationState,
  ProcessingStage,
  ReadinessState,
  Role,
  ServiceError,
  VadState,
} from '../domain/enums'
import { ALERT_TRANSITIONS, INGEST_JOB_TRANSITIONS } from '../domain/state-machines'
import type { Id } from '../domain/primitives'
import type { SeedPermissionCase, SeedState } from '../seeds'
import { createIngestScenarioData } from '../seeds/scenario-ingest'
import { createOpsScenarioData } from '../seeds/scenario-ops'
import { createPermissionScenarioData } from '../seeds/scenario-permission'
import { createPrivacyScenarioData } from '../seeds/scenario-privacy'
import { denialFailure, evaluateAccess, isHrRole } from './access'
import type { RequestContext } from './context'
import {
  failure,
  success,
  type ServiceFailureResult,
  type ServiceResult,
} from './results'
import { resolveSession, type AuthenticatedSession } from './session'
import { describeStoreScope, evaluateRouteAccess, findShellRoute, ROLE_LABELS } from './shell'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const OBSERVATION_STALE_MINUTES = 5
const ROUTE_OPS = '/ops/overview'
const ROUTE_DEVICES = '/ops/devices'
const ROUTE_SOP = '/ops/inspections'
const ROUTE_INGEST = '/ops/ingest'
const ROUTE_GOVERNANCE = '/governance'

export interface OpsQuery {
  readonly storeId: Id | null
  readonly businessDate: string | null
}

// ---------------------------------------------------------------------------
// 通用：会话、路由权限与门店范围
// ---------------------------------------------------------------------------

function principalDirectoryOf(seed: SeedState) {
  return {
    getPrincipal(actorId: Id): Principal | null {
      return seed.principals.find((principal) => principal.userId === actorId) ?? null
    },
  }
}

function resolveOpsSession(
  seed: SeedState,
  ctx: RequestContext,
): ServiceResult<AuthenticatedSession> {
  const session = resolveSession(ctx, principalDirectoryOf(seed))
  if (!session.ok) return session
  if (ctx.scenarioGeneration !== seed.generation) {
    return failure('CONTRACT_CHANGED', '演示场景已切换，请重新读取本页', ctx.requestId)
  }
  if (ctx.sceneId !== seed.scenarioId) {
    return failure('CONTRACT_CHANGED', '演示场景已切换，请重新读取本页', ctx.requestId)
  }
  return session
}

function routeFailure(
  ctx: RequestContext,
  session: AuthenticatedSession,
  path: string,
): ServiceFailureResult | null {
  const route = findShellRoute(path)
  if (route === undefined) return null
  const decision = evaluateRouteAccess(session, route)
  if (decision.allowed) return null
  return denialFailure(ctx, decision.code)
}

function scopedStoreIds(
  ctx: RequestContext,
  session: AuthenticatedSession,
  query: OpsQuery,
): ServiceResult<readonly Id[]> {
  if (query.storeId === null) {
    return success([...session.storeIds], ctx.requestId)
  }
  const decision = evaluateAccess(session, { storeId: query.storeId })
  if (!decision.allowed) {
    return denialFailure(ctx, decision.code)
  }
  return success([query.storeId], ctx.requestId)
}

function resolveBusinessDate(
  ctx: RequestContext,
  seed: SeedState,
  query: OpsQuery,
): ServiceResult<string> {
  if (query.businessDate === null) return success(seed.businessDate, ctx.requestId)
  if (!DATE_PATTERN.test(query.businessDate)) {
    return failure('VALIDATION_ERROR', '业务日期格式无效', ctx.requestId, {
      fields: ['businessDate'],
    })
  }
  return success(query.businessDate, ctx.requestId)
}

function storeOf(seed: SeedState, storeId: Id): Store | null {
  return seed.stores.find((store) => store.storeId === storeId) ?? null
}

function storeNameOf(seed: SeedState, storeId: Id | null): string {
  if (storeId === null) return '未绑定门店'
  const store = storeOf(seed, storeId)
  return store === null ? storeId : store.name.replace('合成·', '')
}

function principalNameOf(seed: SeedState, userId: Id | null): string {
  if (userId === null) return '未指定'
  const principal = seed.principals.find((candidate) => candidate.userId === userId)
  return principal === undefined ? userId : principal.displayName
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)]
}

function formatDateTime(iso: string | null): string | null {
  if (iso === null) return null
  return iso.replace('T', ' ').replace(/:00([+-]\d{2}:\d{2})$/, '$1')
}

function minutesSince(fromIso: string | null, nowIso: string): number | null {
  if (fromIso === null) return null
  const from = Date.parse(fromIso)
  const now = Date.parse(nowIso)
  if (Number.isNaN(from) || Number.isNaN(now)) return null
  return (now - from) / 60000
}

function formatBytes(bytes: number | null): string | null {
  if (bytes === null) return null
  if (bytes <= 0) return '0 字节（已写满）'
  const gigabytes = bytes / 1_000_000_000
  if (gigabytes >= 1) return `${gigabytes.toFixed(1)} GB 可用`
  const megabytes = bytes / 1_000_000
  if (megabytes >= 1) return `${megabytes.toFixed(1)} MB 可用`
  return `${Math.round(bytes / 1000)} KB 可用`
}

// ---------------------------------------------------------------------------
// P-OPS：采集健康、覆盖摘要与告警状态机
// ---------------------------------------------------------------------------

const OBSERVATION_DOMAIN_LABELS: Readonly<Record<string, string>> = {
  host: '上位机',
  usb: 'USB',
  process: '采集进程',
  audioFrames: '音频帧',
  upload: '上传',
  asr: 'ASR',
  sdkInput: 'SDK 输入',
}

const OBSERVATION_STATE_LABELS: Readonly<Record<ObservationState, string>> = {
  healthy: '正常',
  failed: '失败',
  stale: '陈旧',
  unknown: '未知',
  not_supported: '不支持',
}

const OBSERVATION_SOURCE_LABELS: Readonly<Record<string, string>> = {
  mock_probe: '模拟探针',
}

const VAD_LABELS: Readonly<Record<VadState, string>> = {
  speech: '检测到人声',
  silent: '静音',
  unknown: '未知',
  not_supported: '不支持',
}

const ALERT_STATE_LABELS: Readonly<Record<AlertState, string>> = {
  open: '未认领',
  acknowledged: '处理中（已认领）',
  resolved: '已关闭',
}

const ACCESS_PATH_LABELS: Readonly<Record<string, string>> = {
  wave_sdk: 'Wave SDK',
  usb_audio: 'USB 音频',
  feishu_minutes: '飞书妙记',
  manual_import: '人工导入',
}

const LOCATION_LABELS: Readonly<Record<string, string>> = {
  front_desk: '前台',
  lounge: '休息室',
  meeting_room: '会议室',
  private_room: '包房',
  mobile: '移动佩戴',
  unassigned: '未分配',
}

const GAP_REASON_LABELS: Readonly<Record<string, string>> = {
  USB_DISCONNECTED: 'USB 断开',
  PROCESS_EXITED: '采集进程退出',
  NETWORK_OFFLINE: '断网导致上传积压',
  UPLOAD_RECOVERING: '上传追赶中',
  DISK_FULL: '磁盘写满（不可恢复）',
}

export type OpsFailureKind =
  | 'usb_disconnected'
  | 'continuous_silence'
  | 'process_stopped'
  | 'offline_backlog'
  | 'disk_full'
  | 'partial_recovery'

type OpsCaseStatus = 'fault' | 'standby'

interface OpsFailureMeta {
  readonly label: string
  readonly status: OpsCaseStatus
  readonly isFault: boolean
  readonly headline: string
  readonly tone: string
}

const OPS_FAILURE_META: Readonly<Record<OpsFailureKind, OpsFailureMeta>> = {
  usb_disconnected: {
    label: 'USB 断开',
    status: 'fault',
    isFault: true,
    headline: '上位机在线不等于采集正常：USB 已断开',
    tone: 'usb',
  },
  continuous_silence: {
    label: '静音待机（非故障）',
    status: 'standby',
    isFault: false,
    headline: '帧持续到达但无人说话：静音是待机，不是断流',
    tone: 'silence',
  },
  process_stopped: {
    label: '采集进程停止',
    status: 'fault',
    isFault: true,
    headline: '采集进程已退出：恢复前不会产生新录音',
    tone: 'process',
  },
  offline_backlog: {
    label: '断网积压（可补）',
    status: 'fault',
    isFault: true,
    headline: '网络中断造成上传积压：恢复后按积压量补偿',
    tone: 'offline',
  },
  disk_full: {
    label: '满盘缺口（不可恢复）',
    status: 'fault',
    isFault: true,
    headline: '磁盘已写满：该段音频缺口不可恢复，只登记缺口',
    tone: 'disk',
  },
  partial_recovery: {
    label: '部分恢复',
    status: 'fault',
    isFault: true,
    headline: '故障分别恢复后仍有积压：不能宣称全部恢复',
    tone: 'partial',
  },
}

function opsFailureKindOf(caseId: string): OpsFailureKind {
  switch (caseId) {
    case 'ops-usb-disconnected':
      return 'usb_disconnected'
    case 'ops-continuous-silence':
      return 'continuous_silence'
    case 'ops-process-stopped':
      return 'process_stopped'
    case 'ops-offline-backlog':
      return 'offline_backlog'
    case 'ops-disk-full':
      return 'disk_full'
    default:
      return 'partial_recovery'
  }
}

export interface OpsObservationView {
  readonly key: string
  readonly label: string
  readonly state: ObservationState
  readonly stateLabel: string
  readonly badgeState: DataState | null
  readonly observedAt: string | null
  readonly observedAtLabel: string | null
  readonly source: string
  readonly sourceLabel: string
  readonly stale: boolean
  readonly valueLabel: string | null
  readonly reasonCode: string | null
}

export interface OpsGapView {
  readonly gapId: Id
  readonly domain: string
  readonly domainLabel: string
  readonly reasonCode: string
  readonly reasonLabel: string
  readonly recoverable: boolean
  readonly startAt: string
  readonly endAt: string | null
  readonly sourceRef: string
  readonly backlog: boolean
}

export interface OpsCaseView {
  readonly caseId: string
  readonly title: string
  readonly failureKind: OpsFailureKind
  readonly failureLabel: string
  readonly tone: string
  readonly storeId: Id
  readonly storeName: string
  readonly deviceId: Id
  readonly status: OpsCaseStatus
  readonly statusLabel: string
  readonly isFault: boolean
  readonly recoverable: boolean | null
  readonly headline: string
  readonly note: string
  readonly observations: readonly OpsObservationView[]
  readonly gaps: readonly OpsGapView[]
  readonly recoverableGapCount: number
  readonly unrecoverableGapCount: number
  readonly backlogCount: number | null
  readonly cacheFreeLabel: string | null
  readonly frameCount: number | null
  readonly lastFrameAtLabel: string | null
  readonly vadLabel: string
  readonly activeAccessPathLabel: string | null
  readonly expectedSignals: readonly string[]
}

export interface OpsAlertView {
  readonly alertId: Id
  readonly deviceId: Id
  readonly storeId: Id | null
  readonly storeName: string
  readonly domain: string
  readonly domainLabel: string
  readonly state: AlertState
  readonly stateLabel: string
  readonly occurrences: number
  readonly firstSeenAt: string
  readonly firstSeenAtLabel: string | null
  readonly lastSeenAt: string
  readonly lastSeenAtLabel: string | null
  readonly acknowledgedBy: Id | null
  readonly acknowledgedByName: string | null
  readonly recoveryObservationAt: string | null
  readonly canClaim: boolean
  readonly canResolve: boolean
  readonly closingRule: string
  readonly closeBlockedReason: string | null
  readonly allowedNextLabels: readonly string[]
}

export interface OpsCoverageStoreView {
  readonly storeId: Id
  readonly storeName: string
  readonly status: 'incomplete' | 'standby'
  readonly statusLabel: string
  readonly gapCount: number
  readonly unrecoverableCount: number
  readonly backlogCount: number | null
  readonly note: string
}

export interface OpsCoverageView {
  readonly scopeStoreCount: number
  readonly observedStoreCount: number
  readonly affectedStoreCount: number
  readonly standbyStoreCount: number
  readonly unobservedStoreCount: number
  readonly summary: string
  readonly stores: readonly OpsCoverageStoreView[]
}

export interface OpsDiagnosticsView {
  readonly cases: readonly OpsCaseView[]
  readonly alerts: readonly OpsAlertView[]
  readonly backlogTotal: number
  readonly staleObservationCount: number
  readonly recoverableGapCount: number
  readonly unrecoverableGapCount: number
  readonly silenceNote: string
  readonly notes: readonly string[]
}

export interface OpsOverviewProjection {
  readonly mode: 'business' | 'diagnostic'
  readonly canViewDiagnostics: boolean
  readonly coverage: OpsCoverageView
  readonly diagnostics: OpsDiagnosticsView | null
  readonly diagnosticsGap: GapExplanation | null
  readonly notes: readonly string[]
  readonly generatedAt: string
  readonly scenarioId: string
}

function observationValueLabel(key: string, value: number | null): string | null {
  if (value === null) return null
  if (key === 'audioFrames') return `${value} 帧`
  if (key === 'upload') return `${value} 条积压`
  if (value === 1) return null
  return `${value}`
}

function projectObservation(
  key: string,
  label: string,
  observation: Observation,
  now: string,
): OpsObservationView {
  const age = minutesSince(observation.observedAt, now)
  const stale =
    observation.state === 'stale' || (age !== null && age > OBSERVATION_STALE_MINUTES)
  const badgeState: DataState | null =
    observation.state === 'failed'
      ? 'failed'
      : observation.state === 'unknown' || observation.state === 'not_supported'
        ? 'unknown'
        : stale
          ? 'stale'
          : null
  return {
    key,
    label,
    state: observation.state,
    stateLabel: OBSERVATION_STATE_LABELS[observation.state],
    badgeState,
    observedAt: observation.observedAt,
    observedAtLabel: formatDateTime(observation.observedAt),
    source: observation.source,
    sourceLabel: OBSERVATION_SOURCE_LABELS[observation.source] ?? observation.source,
    stale,
    valueLabel:
      observation.state === 'failed'
        ? (observation.reasonCode ?? '失败')
        : observationValueLabel(key, observation.value),
    reasonCode: observation.reasonCode,
  }
}

function projectOpsCase(caseData: ReturnType<typeof createOpsScenarioData>['cases'][number], now: string, seed: SeedState): OpsCaseView {
  const failureKind = opsFailureKindOf(caseData.caseId)
  const meta = OPS_FAILURE_META[failureKind]
  const health: DeviceHealth = caseData.health
  const observationSpecs: ReadonlyArray<{
    key: string
    label: string
    observation: Observation
  }> = [
    { key: 'host', label: '上位机', observation: health.host },
    { key: 'usb', label: 'USB', observation: health.usb },
    { key: 'process', label: '采集进程', observation: health.process },
    { key: 'audioFrames', label: '音频帧', observation: health.audioFrames },
    { key: 'upload', label: '上传', observation: health.upload },
    { key: 'asr', label: 'ASR', observation: health.asr },
    ...(health.sdkInput === null
      ? []
      : [{ key: 'sdkInput', label: 'SDK 输入', observation: health.sdkInput }]),
  ]
  const observations = observationSpecs.map((spec) =>
    projectObservation(spec.key, spec.label, spec.observation, now),
  )
  const gaps: OpsGapView[] = caseData.gaps.map((gap: DataGap) => ({
    gapId: gap.gapId,
    domain: gap.domain,
    domainLabel: OBSERVATION_DOMAIN_LABELS[gap.domain] ?? gap.domain,
    reasonCode: gap.reasonCode,
    reasonLabel: GAP_REASON_LABELS[gap.reasonCode] ?? gap.reasonCode,
    recoverable: gap.recoverable,
    startAt: gap.startAt,
    endAt: gap.endAt,
    sourceRef: gap.sourceRef,
    backlog: gap.reasonCode === 'NETWORK_OFFLINE' || gap.reasonCode === 'UPLOAD_RECOVERING',
  }))
  const recoverableGapCount = gaps.filter((gap) => gap.recoverable).length
  const unrecoverableGapCount = gaps.filter((gap) => !gap.recoverable).length
  const backlogCount =
    health.backlogCount !== null && health.backlogCount > 0 ? health.backlogCount : null
  return {
    caseId: caseData.caseId,
    title: caseData.title,
    failureKind,
    failureLabel: meta.label,
    tone: meta.tone,
    storeId: caseData.storeId,
    storeName: storeNameOf(seed, caseData.storeId),
    deviceId: caseData.deviceId,
    status: meta.status,
    statusLabel: meta.isFault ? '需要处理' : '待机（不计故障）',
    isFault: meta.isFault,
    recoverable: gaps.length === 0 ? null : unrecoverableGapCount === 0,
    headline: meta.headline,
    note: caseData.note,
    observations,
    gaps,
    recoverableGapCount,
    unrecoverableGapCount,
    backlogCount,
    cacheFreeLabel: formatBytes(health.cacheFreeBytes),
    frameCount: health.frameCount,
    lastFrameAtLabel: formatDateTime(health.lastFrameAt),
    vadLabel: VAD_LABELS[health.vad],
    activeAccessPathLabel:
      health.activeAccessPath === null
        ? null
        : (ACCESS_PATH_LABELS[health.activeAccessPath] ?? health.activeAccessPath),
    expectedSignals: [...caseData.expectedSignals],
  }
}

function storeIdOfDevice(seed: SeedState, deviceId: Id): Id | null {
  const binding = seed.deviceBindings.find(
    (candidate) => candidate.deviceId === deviceId && candidate.effectiveTo === null,
  )
  return binding?.storeId ?? null
}

function projectAlert(alert: Alert, seed: SeedState): OpsAlertView {
  const storeId = storeIdOfDevice(seed, alert.deviceId)
  const canResolve =
    alert.state === 'acknowledged' &&
    alert.recoveryObservationAt !== null &&
    alert.recoveryObservationAt > alert.lastSeenAt
  const allowedNext = ALERT_TRANSITIONS.transitions[alert.state].map(
    (next) => ALERT_STATE_LABELS[next],
  )
  return {
    alertId: alert.alertId,
    deviceId: alert.deviceId,
    storeId,
    storeName: storeNameOf(seed, storeId),
    domain: alert.domain,
    domainLabel: OBSERVATION_DOMAIN_LABELS[alert.domain] ?? alert.domain,
    state: alert.state,
    stateLabel: ALERT_STATE_LABELS[alert.state],
    occurrences: alert.occurrences,
    firstSeenAt: alert.firstSeenAt,
    firstSeenAtLabel: formatDateTime(alert.firstSeenAt),
    lastSeenAt: alert.lastSeenAt,
    lastSeenAtLabel: formatDateTime(alert.lastSeenAt),
    acknowledgedBy: alert.acknowledgedBy,
    acknowledgedByName:
      alert.acknowledgedBy === null ? null : principalNameOf(seed, alert.acknowledgedBy),
    recoveryObservationAt: alert.recoveryObservationAt,
    canClaim: alert.state === 'open',
    canResolve,
    closingRule: '认领只进入「处理中」；只有新观测晚于故障最后一次出现，才允许关闭。',
    closeBlockedReason:
      alert.state === 'resolved'
        ? null
        : alert.state === 'open'
          ? '尚未认领；认领后仍需晚于故障的新证据才能关闭。'
          : canResolve
            ? null
            : '处理中，但还没有收到晚于故障时间的新观测，不能关闭。',
    allowedNextLabels: allowedNext,
  }
}

function projectCoverage(
  scope: readonly Id[],
  cases: readonly OpsCaseView[],
): OpsCoverageView {
  const scopedStores = new Set(scope)
  const observedStores = new Set(cases.map((caseData) => caseData.storeId))
  const stores: OpsCoverageStoreView[] = cases
    .filter((caseData) => scopedStores.has(caseData.storeId))
    .map((caseData) => ({
      storeId: caseData.storeId,
      storeName: caseData.storeName,
      status: caseData.status === 'fault' ? ('incomplete' as const) : ('standby' as const),
      statusLabel: caseData.status === 'standby' ? '静音待机（非故障）' : '数据不完整',
      gapCount: caseData.gaps.length,
      unrecoverableCount: caseData.unrecoverableGapCount,
      backlogCount: caseData.backlogCount,
      note: caseData.note,
    }))
    .sort((a, b) => a.storeId.localeCompare(b.storeId))
  const affectedStoreCount = stores.filter((store) => store.status === 'incomplete').length
  const standbyStoreCount = stores.filter((store) => store.status === 'standby').length
  const unobservedStoreCount = Math.max(scope.length - observedStores.size, 0)
  const affectedNames = unique(
    stores.filter((store) => store.status === 'incomplete').map((store) => store.storeName),
  )
  const summary =
    affectedStoreCount > 0
      ? `当前范围 ${scope.length} 家门店中，${observedStores.size} 家有采集观测：${affectedStoreCount} 家存在数据缺口（${affectedNames.join('、')}），${standbyStoreCount} 家静音待机（不算故障）；其余 ${unobservedStoreCount} 家无本场景观测，未观测不等于健康。`
      : `当前范围 ${scope.length} 家门店中，${observedStores.size} 家有采集观测：暂未发现已登记缺口，${standbyStoreCount} 家静音待机（不算故障）；其余 ${unobservedStoreCount} 家无本场景观测，未观测不等于健康。`
  return {
    scopeStoreCount: scope.length,
    observedStoreCount: observedStores.size,
    affectedStoreCount,
    standbyStoreCount,
    unobservedStoreCount,
    summary,
    stores,
  }
}

// ---------------------------------------------------------------------------
// P-DEVICES：设备、绑定历史与声纹持续运营
// ---------------------------------------------------------------------------

export type DeviceViewerScope = 'all' | 'store' | 'self'

export interface DeviceView {
  readonly deviceId: Id
  readonly kind: Device['kind']
  readonly kindLabel: string
  readonly model: string
  readonly serialNumber: string
  readonly ownerUserId: Id
  readonly ownerName: string
  readonly storeId: Id
  readonly storeName: string
  readonly pointId: Id
  readonly location: DeviceBinding['sourceLocation']
  readonly locationLabel: string
  readonly wearerUserId: Id | null
  readonly wearerName: string
  readonly bindingId: Id
  readonly bindingEffectiveFrom: string
  readonly bindingEffectiveFromLabel: string
  readonly supportLabel: string
  readonly sdkSupportLabel: string
  readonly accessPathLabels: readonly string[]
}

export interface DeviceBindingEntryView {
  readonly bindingId: Id
  readonly storeId: Id
  readonly storeName: string
  readonly pointId: Id
  readonly location: string
  readonly locationLabel: string
  readonly wearerUserId: Id | null
  readonly wearerName: string
  readonly effectiveFrom: string
  readonly effectiveTo: string | null
  readonly effectiveFromLabel: string
  readonly effectiveToLabel: string | null
  readonly reason: string
  readonly current: boolean
}

export interface DeviceHistoryView {
  readonly deviceId: Id
  readonly deviceLabel: string
  readonly entries: readonly DeviceBindingEntryView[]
  readonly note: string
}

export interface DeviceRuleView {
  readonly key: string
  readonly label: string
  readonly note: string
  readonly kind: 'rule' | 'constraint'
  readonly kindLabel: string
}

export interface VoiceprintStageView {
  readonly label: string
  readonly active: boolean
  readonly statusLabel: string
  readonly consentLabel: string
  readonly matchingLabel: string
  readonly templateVersion: number
  readonly sampleCount: number
  readonly markerLabel: string
}

export interface VoiceprintLifecycleView {
  readonly profileId: Id
  readonly employeeId: Id
  readonly storeId: Id
  readonly storeName: string
  readonly qualityPassed: boolean
  readonly before: VoiceprintStageView
  readonly after: VoiceprintStageView
  readonly note: string
}

export interface DevicesProjection {
  readonly viewerScope: DeviceViewerScope
  readonly viewerScopeLabel: string
  readonly totalDeviceCount: number
  readonly visibleDeviceCount: number
  readonly bindingCount: number
  readonly devices: readonly DeviceView[]
  readonly history: DeviceHistoryView | null
  readonly historyGap: GapExplanation | null
  readonly rules: readonly DeviceRuleView[]
  readonly voiceprint: VoiceprintLifecycleView | null
  readonly voiceprintGap: GapExplanation | null
  readonly notes: readonly string[]
}

const DEVICE_KIND_LABELS: Readonly<Record<Device['kind'], string>> = {
  fixed_wave: 'Wave 固定麦',
  wearable_bean: '录音豆',
}

const TRANSFER_DEVICE_ID = 'S03-BEAN-01'

function deviceSupportLabel(device: Device): string {
  return device.kind === 'fixed_wave'
    ? '支持 SDK 数据接入 / USB 兼容'
    : '录音豆 · 飞书妙传（1:1 绑定）'
}

function sdkSupportLabel(device: Device): string {
  return device.sdkSupported === true
    ? 'SDK 数据接入可用，同时保留 USB 兼容路径'
    : '无 SDK 接入，走本人飞书授权'
}

function projectDevice(device: Device, binding: DeviceBinding, seed: SeedState): DeviceView {
  return {
    deviceId: device.deviceId,
    kind: device.kind,
    kindLabel: DEVICE_KIND_LABELS[device.kind],
    model: device.model,
    serialNumber: device.serialNumber,
    ownerUserId: device.ownerOpsUserId,
    ownerName: principalNameOf(seed, device.ownerOpsUserId),
    storeId: binding.storeId,
    storeName: storeNameOf(seed, binding.storeId),
    pointId: binding.pointId,
    location: binding.sourceLocation,
    locationLabel: LOCATION_LABELS[binding.sourceLocation] ?? binding.sourceLocation,
    wearerUserId: binding.wearerUserId,
    wearerName: principalNameOf(seed, binding.wearerUserId),
    bindingId: binding.bindingId,
    bindingEffectiveFrom: binding.effectiveFrom,
    bindingEffectiveFromLabel: formatDateTime(binding.effectiveFrom) ?? binding.effectiveFrom,
    supportLabel: deviceSupportLabel(device),
    sdkSupportLabel: sdkSupportLabel(device),
    accessPathLabels: device.accessPaths.map(
      (path) => ACCESS_PATH_LABELS[path] ?? path,
    ),
  }
}

function buildDeviceHistory(
  seed: SeedState,
  devices: readonly DeviceView[],
): { history: DeviceHistoryView | null; gap: GapExplanation | null } {
  const target = devices.find((device) => device.deviceId === TRANSFER_DEVICE_ID)
  if (target === undefined) {
    return {
      history: null,
      gap: {
        missing: '调店换人前后的绑定历史（示例设备 S03-BEAN-01）',
        reason: '该设备不在当前可见范围；绑定历史只随设备可见性一并投影。',
        reasonKind: 'no_permission',
        owner: '现场运维在设备绑定页维护调店与换人记录。',
        workaround: '切换现场运维或 S03 店长身份与门店范围查看。',
      },
    }
  }
  const before: DeviceBindingEntryView = {
    bindingId: 'BND-HIST-S03-BEAN-01',
    storeId: 'S02',
    storeName: storeNameOf(seed, 'S02'),
    pointId: 'PT-S02-BEAN-01',
    location: 'mobile',
    locationLabel: LOCATION_LABELS.mobile,
    wearerUserId: 'U-MGR-02',
    wearerName: principalNameOf(seed, 'U-MGR-02'),
    effectiveFrom: '2026-10-01T00:00:00+08:00',
    effectiveTo: '2026-11-01T00:00:00+08:00',
    effectiveFromLabel: formatDateTime('2026-10-01T00:00:00+08:00') ?? '',
    effectiveToLabel: formatDateTime('2026-11-01T00:00:00+08:00'),
    reason: '调店：由 S02 调往 S03，佩戴人同时更换',
    current: false,
  }
  const current: DeviceBindingEntryView = {
    bindingId: target.bindingId,
    storeId: target.storeId,
    storeName: target.storeName,
    pointId: target.pointId,
    location: target.location,
    locationLabel: target.locationLabel,
    wearerUserId: target.wearerUserId,
    wearerName: target.wearerName,
    effectiveFrom: target.bindingEffectiveFrom,
    effectiveTo: null,
    effectiveFromLabel: target.bindingEffectiveFromLabel,
    effectiveToLabel: null,
    reason: '当前绑定',
    current: true,
  }
  return {
    history: {
      deviceId: target.deviceId,
      deviceLabel: `${target.kindLabel} ${target.deviceId}`,
      entries: [before, current],
      note: '历史绑定保留当时的门店与佩戴人；调店或换人不会改写旧记录。',
    },
    gap: null,
  }
}

function buildVoiceprint(
  seed: SeedState,
  scope: readonly Id[],
  profile: VoiceprintProfile,
): { voiceprint: VoiceprintLifecycleView | null; gap: GapExplanation | null } {
  const inScope = scope.includes(profile.storeId)
  if (!inScope) {
    return {
      voiceprint: null,
      gap: {
        missing: `门店 ${profile.storeId} 的声纹生命周期示例`,
        reason: '当前门店范围不包含该门店，声纹生命周期不跨店展示。',
        reasonKind: 'no_permission',
        owner: '现场运维在该门店维护声纹模板与离职停用。',
        workaround: '切换包含该门店的现场运维或店长身份查看。',
      },
    }
  }
  const before: VoiceprintStageView = {
    label: '离职前 · 持续运营',
    active: true,
    statusLabel: '运营中',
    consentLabel: '已同意',
    matchingLabel: '新片段参与声纹比对',
    templateVersion: profile.templateVersion,
    sampleCount: profile.sampleCount,
    markerLabel: '持续采集样本并复检，而非一次性初始化',
  }
  const after: VoiceprintStageView = {
    label: '离职后 · 停用',
    active: false,
    statusLabel: '已停用',
    consentLabel: '已撤回',
    matchingLabel: '新片段不再匹配',
    templateVersion: profile.templateVersion,
    sampleCount: profile.sampleCount,
    markerLabel:
      profile.purgeDueAt === null
        ? '模板已停用'
        : `模板于 ${formatDateTime(profile.purgeDueAt) ?? profile.purgeDueAt} 模拟清除`,
  }
  return {
    voiceprint: {
      profileId: profile.profileId,
      employeeId: profile.employeeId,
      storeId: profile.storeId,
      storeName: storeNameOf(seed, profile.storeId),
      qualityPassed: profile.qualityPassed,
      before,
      after,
      note: '声纹是持续运营：持续采集样本、复检质量并更新模板；离职后立即停用，+7 天只做模拟清除。',
    },
    gap: null,
  }
}

const DEVICE_RULES: readonly DeviceRuleView[] = [
  {
    key: 'fixed_mic_sdk',
    label: '固定麦的接入路径',
    note: '固定麦支持 SDK 数据接入，同时保留 USB 兼容路径；两路分别显示，不混成一个健康状态。',
    kind: 'constraint',
    kindLabel: '接入约束',
  },
  {
    key: 'usb_path',
    label: 'USB 断开不等于整体离线',
    note: 'USB 断开时上位机仍可能在线；必须按 USB 与主机分开判定。',
    kind: 'rule',
    kindLabel: '判定规则',
  },
  {
    key: 'lounge_no_voiceprint',
    label: '休息室不建立声纹',
    note: '休息室不建立声纹是规则约束，不是配置开关。',
    kind: 'constraint',
    kindLabel: '规则约束',
  },
  {
    key: 'private_room_no_fixed_mic',
    label: '包房拒绝固定麦',
    note: '包房拒绝固定麦接入是规则约束，不是配置问题。',
    kind: 'constraint',
    kindLabel: '规则约束',
  },
]

// ---------------------------------------------------------------------------
// P-SOP：交接班人工检查
// ---------------------------------------------------------------------------

export interface SopChecklistItemView {
  readonly key: string
  readonly label: string
  readonly checked: boolean
  readonly note: string | null
}

export interface SopInspectionView {
  readonly inspectionId: Id
  readonly storeId: Id
  readonly storeName: string
  readonly businessDate: string
  readonly inspectorUserId: Id
  readonly inspectorName: string
  readonly submittedAt: string
  readonly submittedAtLabel: string
  readonly sourceLabel: string
  readonly items: readonly SopChecklistItemView[]
  readonly powerChecked: boolean
  readonly usbChecked: boolean
  readonly unsyncedConfirmed: null
  readonly sync: {
    readonly state: 'unknown'
    readonly label: string
    readonly note: string
  }
}

export interface SopProjection {
  readonly records: readonly SopInspectionView[]
  readonly totalRecordCount: number
  readonly truncatedCount: number
  readonly template: readonly { readonly key: string; readonly label: string; readonly hint: string }[]
  readonly submissionFields: readonly string[]
  readonly notes: readonly string[]
}

const SOP_MAX_RECORDS = 6
const SOP_SUBMITTED_AT = '2026-12-04T11:30:00+08:00'

// ---------------------------------------------------------------------------
// P-INGEST：双通道资料处理与四类失败
// ---------------------------------------------------------------------------

const JOB_STATE_LABELS: Readonly<Record<JobState, string>> = {
  queued: '排队',
  running: '处理中',
  succeeded: '成功',
  failed: '失败',
  blocked: '阻塞',
}

const STAGE_LABELS: Readonly<Record<ProcessingStage, string>> = {
  discover: '发现资料',
  download: '下载媒体',
  parse: '解析分页',
  vad: '人声检测',
  asr: '语音识别',
  identity: '身份映射',
  structure: '结构化',
  project: '生成投影',
}

const MAPPING_LABELS: Readonly<Record<MappingState, string>> = {
  unmapped: '未映射',
  ambiguous: '映射歧义',
  mapped: '已映射',
}

const READINESS_LABELS: Readonly<Record<ReadinessState, string>> = {
  pending: '待处理',
  partial_ready: '文本已就绪 / 媒体未就绪',
  ready: '音频与文本均就绪',
  blocked: '受阻',
}

const CONNECTION_STATE_LABELS: Readonly<Record<ConnectionState, string>> = {
  authorized: '已授权',
  expired: '授权已过期',
  revoked: '授权已撤销',
  insufficient_scope: '授权范围不足',
  unknown: '授权状态未知',
}

const INGEST_ERROR_LABELS: Readonly<Record<string, string>> = {
  AUTH_EXPIRED: '连接授权已过期',
  RATE_LIMITED: '分页请求被限流',
  CONTRACT_CHANGED: '外部契约已变化',
  DEPENDENCY_MISSING: '媒体依赖缺失',
  VALIDATION_ERROR: '映射校验未通过',
}

export type IngestFailureKind =
  | 'auth_expired'
  | 'page2_failed'
  | 'contract_changed'
  | 'text_media_split'
  | 'duplicate_hash'
  | 'mapping_ambiguous'

const INGEST_FAILURE_LABELS: Readonly<Record<IngestFailureKind, string>> = {
  auth_expired: '授权过期（只暂停一个连接）',
  page2_failed: '分页第 2 页失败（不推进水位）',
  contract_changed: '契约变化（只阻断对应阶段）',
  text_media_split: '文本成功、媒体失败（partial_ready）',
  duplicate_hash: '重复妙记与 hash 变化',
  mapping_ambiguous: '映射歧义（保持隔离）',
}

function ingestFailureKindOf(caseId: string): IngestFailureKind {
  switch (caseId) {
    case 'ingest-auth-expired':
      return 'auth_expired'
    case 'ingest-page2-failed':
      return 'page2_failed'
    case 'ingest-contract-changed':
      return 'contract_changed'
    case 'ingest-text-media-split':
      return 'text_media_split'
    case 'ingest-duplicate-hash':
      return 'duplicate_hash'
    default:
      return 'mapping_ambiguous'
  }
}

export type IngestSourceKey = 'wave_sdk' | 'bean_feishu'

export interface IngestSourceView {
  readonly key: IngestSourceKey
  readonly label: string
  readonly owner: string
  readonly note: string
}

export interface IngestConnectionView {
  readonly connectionId: Id
  readonly ownerUserId: Id
  readonly ownerName: string
  readonly externalOwnerId: Id
  readonly scopeNames: readonly string[]
  readonly authStatus: ConnectionState
  readonly authStatusLabel: string
  readonly expiresAt: string | null
  readonly expiresAtLabel: string | null
  readonly watermark: string | null
  readonly watermarkLabel: string | null
  readonly nextPage: string | null
  readonly note: string
}

export interface IngestJobView {
  readonly jobId: Id
  readonly connectionId: Id | null
  readonly recordingId: Id | null
  readonly sourceKey: IngestSourceKey
  readonly sourceLabel: string
  readonly stage: ProcessingStage
  readonly stageLabel: string
  readonly state: JobState
  readonly stateLabel: string
  readonly attempt: number
  readonly maxRetries: number
  readonly attemptLabel: string
  readonly errorCode: string | null
  readonly errorLabel: string | null
  readonly retryAt: string | null
  readonly retryAtLabel: string | null
  readonly retryable: boolean
  readonly retryNote: string
  readonly mappingState: MappingState
  readonly mappingLabel: string
  readonly readiness: ReadinessState | null
  readonly readinessLabel: string | null
  readonly audioReady: boolean | null
  readonly textReady: boolean | null
  readonly failureKind: IngestFailureKind | null
  readonly failureLabel: string | null
  readonly allowedNextLabels: readonly string[]
}

export interface IngestCaseView {
  readonly caseId: string
  readonly title: string
  readonly failureKind: IngestFailureKind
  readonly failureLabel: string
  readonly connectionId: Id | null
  readonly jobId: Id | null
  readonly sourceLabel: string
  readonly expectedEffect: string
  readonly expectedError: string | null
  readonly expectedErrorLabel: string | null
  readonly note: string
  readonly watermarkLabel: string | null
  readonly retryable: boolean
  readonly jobState: JobState | null
  readonly jobStateLabel: string | null
}

export interface IngestRecordingView {
  readonly recordingId: Id
  readonly readiness: ReadinessState
  readonly readinessLabel: string
  readonly audioReady: boolean
  readonly textReady: boolean
  readonly channel: string
  readonly accessPath: string | null
  readonly externalRecordId: Id | null
  readonly checksum: string
}

export interface IngestDuplicateView {
  readonly externalRecordId: Id
  readonly recordingIds: readonly Id[]
  readonly checksums: readonly string[]
  readonly note: string
}

export interface IngestRetryPolicy {
  readonly extraMaxRetries: number
  readonly backoffSeconds: readonly number[]
  readonly authNoRetry: boolean
  readonly note: string
}

export interface IngestProjection {
  readonly sources: readonly IngestSourceView[]
  readonly connections: readonly IngestConnectionView[]
  readonly jobs: readonly IngestJobView[]
  readonly cases: readonly IngestCaseView[]
  readonly recordings: readonly IngestRecordingView[]
  readonly duplicates: readonly IngestDuplicateView[]
  readonly retryPolicy: IngestRetryPolicy
  readonly beanRules: readonly string[]
  readonly failureCount: number
  readonly partialReadyCount: number
  readonly blockedCount: number
  readonly notes: readonly string[]
}

export const INGEST_RETRY_POLICY: IngestRetryPolicy = {
  extraMaxRetries: 3,
  backoffSeconds: [1, 2, 4],
  authNoRetry: true,
  note: '阶段重试额外最多 3 次，退避 1／2／4 秒；鉴权类失败不进入重试队列。',
}

// ---------------------------------------------------------------------------
// P-GOVERNANCE：权限矩阵、拒绝演示、审计与协作沙盒
// ---------------------------------------------------------------------------

const MATRIX_COLUMNS: readonly { readonly capability: Capability; readonly label: string }[] = [
  { capability: 'talent.review', label: '人才复核' },
  { capability: 'evidence.listen', label: '听原声' },
  { capability: 'report.edit', label: '日报编辑' },
  { capability: 'ops.view', label: '运维诊断' },
  { capability: 'scope.grant', label: '授权审批' },
  { capability: 'audit.read', label: '审计查看' },
  { capability: 'export.summary', label: '脱敏摘要导出' },
  { capability: 'export.audio', label: '音频导出' },
]

const CAPABILITY_LABELS: Readonly<Record<string, string>> = {
  'talent.review': '人才复核',
  'talent.evidence': '人才证据',
  'evidence.listen': '听原声',
  'report.edit': '日报编辑',
  'ops.view': '运维诊断',
  'scope.grant': '授权审批',
  'audit.read': '审计查看',
  'export.summary': '脱敏摘要导出',
  'export.audio': '音频导出',
  'metadata.append': '补充元数据',
  review: '证据复核',
  'receipt.write': '回执写入',
  'supply.read': '供数读取',
  'device.view': '设备查看',
  'inspection.run': '巡检执行',
}

const MATRIX_ROW_USER_IDS: readonly Id[] = [
  'U-FOUNDER',
  'U-PART-A',
  'U-MGR-01',
  'U-CASH-03',
  'U-REG-01',
  'U-HQ-Q',
  'U-HQ-T',
  'U-HRD',
  'U-OPS',
  'U-ADMIN',
  'U-BIZ-APPROVER',
  'U-DOWNSTREAM',
]

const DEMO_CASE_IDS: readonly string[] = [
  'perm-manager-cross-store-denied',
  'perm-expired-grant-denied',
  'perm-revoked-grant-denied',
  'perm-self-grant-denied',
]

const DEMO_LABELS: Readonly<Record<string, string>> = {
  'perm-manager-cross-store-denied': '越店读取',
  'perm-expired-grant-denied': '授权过期',
  'perm-revoked-grant-denied': '授权撤销',
  'perm-self-grant-denied': '自授能力',
}

const DEMO_OBJECT_LABELS: Readonly<Record<string, string>> = {
  'perm-manager-cross-store-denied': '日报对象 S09 / 2026-12-03',
  'perm-expired-grant-denied': '授权 GRANT-U-HQ-T',
  'perm-revoked-grant-denied': '授权 GRANT-U-HQ-Q',
  'perm-self-grant-denied': '授权请求（自授）',
}

export interface GovernanceMatrixCell {
  readonly capability: Capability
  readonly label: string
  readonly allowed: boolean
}

export interface GovernanceMatrixRow {
  readonly rowId: Id
  readonly principalName: string
  readonly roleLabel: string
  readonly scopeLabel: string
  readonly validityLabel: string
  readonly isHr: boolean
  readonly cells: readonly GovernanceMatrixCell[]
}

export interface GovernanceDemoAudit {
  readonly auditId: Id
  readonly object: string
  readonly action: string
  readonly result: 'allowed' | 'denied'
  readonly resultLabel: string
  readonly beforeVersion: string
  readonly afterVersion: string
}

export interface GovernanceDemoView {
  readonly id: string
  readonly label: string
  readonly description: string
  readonly actorId: Id
  readonly actorName: string
  readonly roleLabel: string
  readonly capability: Capability
  readonly capabilityLabel: string
  readonly storeLabel: string
  readonly expectedLabel: string
  readonly decisionLabel: string
  readonly allowed: boolean
  readonly errorCode: ServiceError | null
  readonly reason: string
  readonly audit: GovernanceDemoAudit
  readonly matchesSeed: boolean
  readonly note: string
}

export interface GovernanceAuditSample {
  readonly auditId: Id
  readonly object: string
  readonly action: string
  readonly result: 'allowed' | 'denied'
  readonly resultLabel: string
  readonly beforeVersion: string
  readonly afterVersion: string
}

export interface GovernanceRetentionLine {
  readonly key: string
  readonly label: string
  readonly windowLabel: string
  readonly basis: string
  readonly checkpoint: string
}

export interface GovernanceSandboxDirection {
  readonly key: string
  readonly label: string
  readonly direction: 'outbound' | 'inbound'
  readonly directionLabel: string
  readonly owner: string
  readonly capabilityLabel: string
  readonly note: string
}

export interface GovernanceExportRule {
  readonly key: string
  readonly label: string
  readonly available: boolean
  readonly note: string
}

export interface GovernanceProjection {
  readonly matrix: {
    readonly columns: readonly { readonly capability: Capability; readonly label: string }[]
    readonly rows: readonly GovernanceMatrixRow[]
    readonly hrSensitiveDeny: boolean
    readonly note: string
  }
  readonly demos: readonly GovernanceDemoView[]
  readonly audits: readonly GovernanceAuditSample[]
  readonly retention: readonly GovernanceRetentionLine[]
  readonly legalHold: { readonly label: string; readonly state: string; readonly note: string }
  readonly withdrawalChain: readonly string[]
  readonly sandbox: readonly GovernanceSandboxDirection[]
  readonly noApiContract: string
  readonly exportRules: readonly GovernanceExportRule[]
  readonly auditBoundary: string
  readonly notes: readonly string[]
}

function validityLabelOf(principal: Principal, grants: readonly AccessGrant[]): string {
  const relevant = grants.filter((grant) => principal.grantIds.includes(grant.grantId))
  if (relevant.length === 0) return '长期（演示身份）'
  const expiry = relevant
    .map((grant) => grant.expiresAt)
    .filter((value): value is string => typeof value === 'string')
    .sort()[0]
  return expiry === undefined ? '长期（演示身份）' : `至 ${formatDateTime(expiry) ?? expiry}`
}

interface DemoDecision {
  readonly allowed: boolean
  readonly error: ServiceError | null
  readonly reason: string
}

function evaluateDemoDecision(seed: SeedState, demo: SeedPermissionCase): DemoDecision {
  const principal =
    demo.principalId === null
      ? null
      : (seed.principals.find((candidate) => candidate.userId === demo.principalId) ?? null)
  if (principal === null) {
    return { allowed: false, error: 'NOT_FOUND', reason: '身份不存在或不属于当前演示' }
  }
  if (demo.grantStatus === 'expired') {
    return { allowed: false, error: 'FORBIDDEN', reason: '授权有效期已届满，拒绝执行' }
  }
  if (demo.grantStatus === 'revoked') {
    return { allowed: false, error: 'FORBIDDEN', reason: '授权已撤销，立即失效' }
  }
  if (demo.capability === 'scope.grant' && principal.roles.includes('sys_admin')) {
    return { allowed: false, error: 'FORBIDDEN', reason: '自授被拒绝；管理员不默认扩大自身范围' }
  }
  if (!principal.capabilities.includes(demo.capability)) {
    return { allowed: false, error: 'FORBIDDEN', reason: '当前角色没有该能力' }
  }
  if (demo.storeId !== null && !principal.storeIds.includes(demo.storeId)) {
    return { allowed: false, error: 'NOT_FOUND', reason: '越店统一按不存在处理，不泄露存在性' }
  }
  if (
    isHrRole(principal.roles) &&
    (demo.capability === 'talent.review' ||
      demo.capability === 'talent.evidence' ||
      demo.capability === 'evidence.listen')
  ) {
    return { allowed: false, error: 'FORBIDDEN', reason: 'HR 硬拒绝优先，复合角色不能绕过' }
  }
  return { allowed: true, error: null, reason: '能力、门店范围与授权状态均满足' }
}

function projectMatrixRow(
  seed: SeedState,
  userId: Id,
): GovernanceMatrixRow | null {
  const principal = seed.principals.find((candidate) => candidate.userId === userId)
  if (principal === undefined) return null
  return {
    rowId: principal.userId,
    principalName: principal.displayName,
    roleLabel: principal.roles.map((role: Role) => ROLE_LABELS[role]).join(' / '),
    scopeLabel: describeStoreScope(principal, seed.stores),
    validityLabel: validityLabelOf(principal, seed.accessGrants),
    isHr: isHrRole(principal.roles),
    cells: MATRIX_COLUMNS.map((column) => ({
      capability: column.capability,
      label: column.label,
      allowed: principal.capabilities.includes(column.capability),
    })),
  }
}

function projectDemo(seed: SeedState, permissionCase: SeedPermissionCase): GovernanceDemoView {
  const decision = evaluateDemoDecision(seed, permissionCase)
  const principal =
    permissionCase.principalId === null
      ? null
      : (seed.principals.find((candidate) => candidate.userId === permissionCase.principalId) ?? null)
  const expected = permissionCase.expected
  const actual = decision.allowed ? 'allowed' : 'denied'
  const matchesSeed =
    expected === actual && (decision.error ?? null) === permissionCase.expectedError
  return {
    id: permissionCase.caseId,
    label: DEMO_LABELS[permissionCase.caseId] ?? permissionCase.caseId,
    description: permissionCase.description,
    actorId: permissionCase.principalId ?? '—',
    actorName: principal?.displayName ?? '身份不可用',
    roleLabel:
      principal === null
        ? permissionCase.roles.map((role) => ROLE_LABELS[role]).join(' / ')
        : principal.roles.map((role) => ROLE_LABELS[role]).join(' / '),
    capability: permissionCase.capability,
    capabilityLabel: CAPABILITY_LABELS[permissionCase.capability] ?? permissionCase.capability,
    storeLabel: storeNameOf(seed, permissionCase.storeId),
    expectedLabel: expected === 'allowed' ? '允许' : '拒绝',
    decisionLabel: decision.allowed ? '允许' : '拒绝',
    allowed: decision.allowed,
    errorCode: decision.error,
    reason: decision.reason,
    audit: {
      auditId: `AUD-DEMO-${permissionCase.caseId}`,
      object: DEMO_OBJECT_LABELS[permissionCase.caseId] ?? permissionCase.caseId,
      action: permissionCase.capability,
      result: actual,
      resultLabel: decision.allowed ? '允许' : '拒绝',
      beforeVersion: 'v1',
      afterVersion: decision.allowed ? 'v2' : 'v1',
    },
    matchesSeed,
    note: permissionCase.note,
  }
}

const EXTRA_AUDIT_SAMPLES: readonly GovernanceAuditSample[] = [
  {
    auditId: 'AUD-PRESET-01',
    object: '授权 GRANT-U-HQ-Q',
    action: 'scope.grant',
    result: 'allowed',
    resultLabel: '允许',
    beforeVersion: 'v1',
    afterVersion: 'v2',
  },
  {
    auditId: 'AUD-PRESET-02',
    object: '证据 REC-S03-SENSITIVE',
    action: 'evidence.listen',
    result: 'denied',
    resultLabel: '拒绝',
    beforeVersion: 'v3',
    afterVersion: 'v3',
  },
  {
    auditId: 'AUD-PRESET-03',
    object: '日报 REPORT-S03-2026-12-03',
    action: 'report.submit',
    result: 'allowed',
    resultLabel: '允许',
    beforeVersion: 'v4',
    afterVersion: 'v5',
  },
]

const SANDBOX_DIRECTIONS: readonly GovernanceSandboxDirection[] = [
  {
    key: 'supply-out',
    label: '供数出站',
    direction: 'outbound',
    directionLabel: '出站',
    owner: '下游服务',
    capabilityLabel: '供数读取',
    note: '只出指标快照，不含原声与正文。',
  },
  {
    key: 'receipt-in',
    label: '投诉回执入站',
    direction: 'inbound',
    directionLabel: '入站',
    owner: '下游服务',
    capabilityLabel: '回执写入',
    note: '只入回执与状态；本系统不做匹配与成立认定。',
  },
  {
    key: 'report-out',
    label: '日报专用出站',
    direction: 'outbound',
    directionLabel: '出站',
    owner: '日报适配',
    capabilityLabel: '日报提交',
    note: '只出已确认日报快照，结果以回执为准。',
  },
]

const EXPORT_RULES: readonly GovernanceExportRule[] = [
  {
    key: 'summary',
    label: '授权脱敏摘要',
    available: true,
    note: '仅授权元数据，不含正文与音频。',
  },
  { key: 'audio', label: '音频导出', available: false, note: '本期关闭。' },
  { key: 'talent', label: '人才导出', available: false, note: '本期关闭。' },
  { key: 'transcript', label: '逐字稿导出', available: false, note: '本期关闭。' },
]

const RETENTION_LINES: readonly GovernanceRetentionLine[] = [
  {
    key: 'ordinary',
    label: '普通原声',
    windowLabel: '30 天',
    basis: '从录音发生时起算',
    checkpoint: '场景在 +31 天检查点展示到期后不可用',
  },
  {
    key: 'sensitive',
    label: '敏感原声',
    windowLabel: '7 天',
    basis: '从录音发生时起算',
    checkpoint: '场景在 +8 天检查点展示到期后不可听',
  },
  {
    key: 'text',
    label: '文本',
    windowLabel: '180 天',
    basis: '从录音发生时起算',
    checkpoint: '音频与文本分别按各自留存期判断',
  },
]

// ---------------------------------------------------------------------------
// Loaders
// ---------------------------------------------------------------------------

export function loadOpsOverview(
  seed: SeedState,
  ctx: RequestContext,
  query: OpsQuery,
): ServiceResult<OpsOverviewProjection> {
  const sessionResult = resolveOpsSession(seed, ctx)
  if (!sessionResult.ok) return sessionResult
  const session = sessionResult.data
  const denied = routeFailure(ctx, session, ROUTE_OPS)
  if (denied !== null) return denied
  const scopeResult = scopedStoreIds(ctx, session, query)
  if (!scopeResult.ok) return scopeResult
  const scope = scopeResult.data
  const scopeSet = new Set(scope)

  const raw = createOpsScenarioData()
  const scopedCases = raw.cases.filter((caseData) => scopeSet.has(caseData.storeId))
  const cases = scopedCases.map((caseData) => projectOpsCase(caseData, ctx.now, seed))
  const coverage = projectCoverage(scope, cases)
  const canViewDiagnostics =
    session.capabilities.includes('ops.view') ||
    session.roles.includes('field_ops') ||
    session.roles.includes('hq_reviewer')

  const diagnostics: OpsDiagnosticsView | null = canViewDiagnostics
    ? {
        cases,
        alerts: raw.alerts
          .filter((alert) => {
            const storeId = storeIdOfDevice(seed, alert.deviceId)
            return storeId !== null && scopeSet.has(storeId)
          })
          .map((alert) => projectAlert(alert, seed)),
        backlogTotal: cases.reduce((sum, caseData) => sum + (caseData.backlogCount ?? 0), 0),
        staleObservationCount: cases.reduce(
          (sum, caseData) =>
            sum + caseData.observations.filter((observation) => observation.stale).length,
          0,
        ),
        recoverableGapCount: cases.reduce(
          (sum, caseData) => sum + caseData.recoverableGapCount,
          0,
        ),
        unrecoverableGapCount: cases.reduce(
          (sum, caseData) => sum + caseData.unrecoverableGapCount,
          0,
        ),
        silenceNote:
          '静音帧连续表示在现场但无人说话，是待机，不是断流；只有缺口与失败观测才计入采集故障。',
        notes: [...raw.notes],
      }
    : null

  return success(
    {
      mode: canViewDiagnostics ? 'diagnostic' : 'business',
      canViewDiagnostics,
      coverage,
      diagnostics,
      diagnosticsGap: canViewDiagnostics
        ? null
        : {
            missing: '采集原始观测（USB、进程、音频帧、上传、磁盘等）技术诊断',
            reason: '技术诊断只对现场运维与总部专项开放；管理者视角只共享覆盖摘要。',
            reasonKind: 'no_permission',
            owner: '现场运维使用运维身份查看并恢复采集故障。',
            workaround: '继续查看本页覆盖摘要；需要技术细节时切换为现场运维身份。',
          },
      notes: [
        '经营视角只回答“哪些店的数据可能不完整”；技术诊断才展开七项独立观测。',
        '认领告警不等于恢复；满盘缺口不可恢复，也不提供重试补传。',
        ...raw.notes,
      ],
      generatedAt: ctx.now,
      scenarioId: seed.scenarioId,
    },
    ctx.requestId,
  )
}

export function loadDevices(
  seed: SeedState,
  ctx: RequestContext,
  query: OpsQuery,
): ServiceResult<DevicesProjection> {
  const sessionResult = resolveOpsSession(seed, ctx)
  if (!sessionResult.ok) return sessionResult
  const session = sessionResult.data
  const denied = routeFailure(ctx, session, ROUTE_DEVICES)
  if (denied !== null) return denied
  const scopeResult = scopedStoreIds(ctx, session, query)
  if (!scopeResult.ok) return scopeResult
  const scope = scopeResult.data
  const scopeSet = new Set(scope)
  const isCashier = session.roles.includes('cashier')

  const currentBindings = seed.deviceBindings.filter((binding) => binding.effectiveTo === null)
  const devices: DeviceView[] = []
  for (const device of seed.devices) {
    const binding = currentBindings.find((candidate) => candidate.deviceId === device.deviceId)
    if (binding === undefined || !scopeSet.has(binding.storeId)) continue
    if (isCashier) {
      const ownRelated =
        binding.sourceLocation === 'front_desk' || binding.wearerUserId === session.actorId
      if (!ownRelated) continue
    }
    devices.push(projectDevice(device, binding, seed))
  }
  devices.sort((a, b) => {
    const byStore = a.storeId.localeCompare(b.storeId)
    return byStore !== 0 ? byStore : a.deviceId.localeCompare(b.deviceId)
  })

  const viewerScope: DeviceViewerScope = isCashier
    ? 'self'
    : session.storeIds.length < seed.stores.length
      ? 'store'
      : 'all'
  const viewerScopeLabel =
    viewerScope === 'self'
      ? '仅本人负责的前台点位'
      : viewerScope === 'store'
        ? '当前门店范围内设备'
        : '全部门店（当前场景）'

  const historyResult = buildDeviceHistory(seed, devices)
  const privacy = createPrivacyScenarioData()
  const voiceprintResult = buildVoiceprint(seed, scope, privacy.resignedProfile)

  return success(
    {
      viewerScope,
      viewerScopeLabel,
      totalDeviceCount: seed.devices.length,
      visibleDeviceCount: devices.length,
      bindingCount: devices.length,
      devices,
      history: historyResult.history,
      historyGap: historyResult.gap,
      rules: DEVICE_RULES,
      voiceprint: voiceprintResult.voiceprint,
      voiceprintGap: voiceprintResult.gap,
      notes: [
        `种子共有 ${seed.devices.length} 台设备；当前身份可见 ${devices.length} 台，均带当前绑定。`,
        '收银员只看到与本人前台点位相关的设备；其他点位由店长与现场运维查看。',
        '声纹不是一次性初始化，而是持续采集、复检与停用治理。',
        '历史绑定不会跟随当前归属改写。',
      ],
    },
    ctx.requestId,
  )
}

export function loadSop(
  seed: SeedState,
  ctx: RequestContext,
  query: OpsQuery,
): ServiceResult<SopProjection> {
  const sessionResult = resolveOpsSession(seed, ctx)
  if (!sessionResult.ok) return sessionResult
  const session = sessionResult.data
  const denied = routeFailure(ctx, session, ROUTE_SOP)
  if (denied !== null) return denied
  const scopeResult = scopedStoreIds(ctx, session, query)
  if (!scopeResult.ok) return scopeResult
  const dateResult = resolveBusinessDate(ctx, seed, query)
  if (!dateResult.ok) return dateResult
  const date = dateResult.data
  const scope = [...scopeResult.data].sort()
  const shownStoreIds = scope.slice(0, SOP_MAX_RECORDS)

  const items: readonly SopChecklistItemView[] = [
    { key: 'power', label: '电源与插座', checked: true, note: null },
    { key: 'usb', label: 'USB / 接线', checked: true, note: null },
    { key: 'collector', label: '采集指示灯', checked: true, note: null },
    {
      key: 'sync',
      label: '同步文件确认',
      checked: false,
      note: '现场未看到同步文件；只记“同步未知”，不能断言未录。',
    },
  ]

  const records: SopInspectionView[] = shownStoreIds.map((storeId) => {
    const store = storeOf(seed, storeId)
    const inspectorUserId = store?.managerUserId ?? session.actorId
    return {
      inspectionId: `INS-${storeId}-${date}`,
      storeId,
      storeName: storeNameOf(seed, storeId),
      businessDate: date,
      inspectorUserId,
      inspectorName: principalNameOf(seed, inspectorUserId),
      submittedAt: SOP_SUBMITTED_AT,
      submittedAtLabel: formatDateTime(SOP_SUBMITTED_AT) ?? SOP_SUBMITTED_AT,
      sourceLabel: '人工检查记录（人工提交，非自动遥测）',
      items,
      powerChecked: true,
      usbChecked: true,
      unsyncedConfirmed: null,
      sync: {
        state: 'unknown',
        label: '同步未知',
        note: '未看到同步文件时只记录“同步未知”，系统不能断言“未录”。',
      },
    }
  })

  return success(
    {
      records,
      totalRecordCount: scope.length,
      truncatedCount: Math.max(scope.length - shownStoreIds.length, 0),
      template: [
        { key: 'power', label: '电源与插座', hint: '确认供电与插头稳固' },
        { key: 'usb', label: 'USB / 接线', hint: '确认 USB 与上位机连接' },
        { key: 'collector', label: '采集指示灯', hint: '确认采集进程指示灯正常' },
        { key: 'sync', label: '同步文件确认', hint: '看不到文件时只记同步未知' },
      ],
      submissionFields: ['检查人', '提交时间', '人工来源'],
      notes: [
        '检查记录来自人工提交，不是自动遥测。',
        '未同步只记“同步未知”，不能据此断言“未录”。',
      ],
    },
    ctx.requestId,
  )
}

function sourceKeyForJob(
  job: IngestJob,
  recordingsById: ReadonlyMap<Id, Recording>,
): IngestSourceKey {
  const recording = job.recordingId === null ? null : recordingsById.get(job.recordingId)
  if (
    recording !== null &&
    recording !== undefined &&
    (recording.channel === 'wave_private_asr' || recording.accessPath === 'wave_sdk')
  ) {
    return 'wave_sdk'
  }
  return job.connectionId === null ? 'wave_sdk' : 'bean_feishu'
}

function projectIngestJob(
  job: IngestJob,
  recordingsById: ReadonlyMap<Id, Recording>,
  failureKindById: ReadonlyMap<Id, IngestFailureKind>,
): IngestJobView {
  const recording = job.recordingId === null ? null : recordingsById.get(job.recordingId)
  const sourceKey = sourceKeyForJob(job, recordingsById)
  const errorCode = job.errorCode
  const retryable =
    errorCode === 'RATE_LIMITED' ||
    errorCode === 'CONTRACT_CHANGED' ||
    errorCode === 'DEPENDENCY_MISSING'
  const authNoRetry = errorCode === 'AUTH_EXPIRED'
  const mappingAmbiguous = job.mappingState === 'ambiguous'
  const retryNote = authNoRetry
    ? '鉴权类失败不进入重试队列，等待连接所有者本人重新授权。'
    : retryable
      ? '阶段重试额外最多 3 次，退避 1／2／4 秒。'
      : mappingAmbiguous
        ? '映射歧义保持隔离，先人工映射后再决定是否重试。'
        : '当前状态不提供重试。'
  const failureKind = failureKindById.get(job.jobId) ?? null
  return {
    jobId: job.jobId,
    connectionId: job.connectionId,
    recordingId: job.recordingId,
    sourceKey,
    sourceLabel: sourceKey === 'wave_sdk' ? 'Wave SDK 私有链路' : '录音豆 · 飞书妙记',
    stage: job.stage,
    stageLabel: STAGE_LABELS[job.stage],
    state: job.state,
    stateLabel: JOB_STATE_LABELS[job.state],
    attempt: job.attempt,
    maxRetries: job.maxRetries,
    attemptLabel: `${job.attempt} 次尝试`,
    errorCode,
    errorLabel: errorCode === null ? null : (INGEST_ERROR_LABELS[errorCode] ?? errorCode),
    retryAt: job.retryAt,
    retryAtLabel: formatDateTime(job.retryAt),
    retryable,
    retryNote,
    mappingState: job.mappingState,
    mappingLabel: MAPPING_LABELS[job.mappingState],
    readiness: recording?.readiness ?? null,
    readinessLabel: recording == null ? null : READINESS_LABELS[recording.readiness],
    audioReady: recording?.audioReady ?? null,
    textReady: recording?.textReady ?? null,
    failureKind,
    failureLabel: failureKind === null ? null : INGEST_FAILURE_LABELS[failureKind],
    allowedNextLabels: INGEST_JOB_TRANSITIONS.transitions[job.state].map(
      (next) => JOB_STATE_LABELS[next],
    ),
  }
}

export function loadIngest(
  seed: SeedState,
  ctx: RequestContext,
  query: OpsQuery,
): ServiceResult<IngestProjection> {
  const sessionResult = resolveOpsSession(seed, ctx)
  if (!sessionResult.ok) return sessionResult
  const session = sessionResult.data
  const denied = routeFailure(ctx, session, ROUTE_INGEST)
  if (denied !== null) return denied
  if (query.storeId !== null) {
    const decision = evaluateAccess(session, { storeId: query.storeId })
    if (!decision.allowed) return denialFailure(ctx, decision.code)
  }

  const data = createIngestScenarioData()
  const recordingsById = new Map<Id, Recording>(
    data.recordings.map((recording) => [recording.recordingId, recording]),
  )
  const failureKindById = new Map<Id, IngestFailureKind>()
  for (const ingestCase of data.cases) {
    const failureKind = ingestFailureKindOf(ingestCase.caseId)
    if (ingestCase.jobId !== null) {
      failureKindById.set(ingestCase.jobId, failureKind)
    }
  }
  const jobs = data.jobs.map((job) =>
    projectIngestJob(job, recordingsById, failureKindById),
  )
  const jobById = new Map<Id, IngestJobView>(jobs.map((job) => [job.jobId, job]))
  const connectionById = new Map<Id, FeishuConnection>(
    data.connections.map((connection) => [connection.connectionId, connection]),
  )

  const connections: IngestConnectionView[] = data.connections.map((connection) => ({
    connectionId: connection.connectionId,
    ownerUserId: connection.ownerUserId,
    ownerName: principalNameOf(seed, connection.ownerUserId),
    externalOwnerId: connection.externalOwnerId,
    scopeNames: [...connection.scopeNames],
    authStatus: connection.authStatus,
    authStatusLabel: CONNECTION_STATE_LABELS[connection.authStatus],
    expiresAt: connection.expiresAt,
    expiresAtLabel: formatDateTime(connection.expiresAt),
    watermark: connection.watermark,
    watermarkLabel: formatDateTime(connection.watermark),
    nextPage: connection.nextPage,
    note:
      connection.authStatus === 'expired'
        ? '授权过期只暂停这一条连接；其他连接继续扫描。'
        : connection.nextPage !== null
          ? `分页停在第 ${connection.nextPage} 页；该页失败不推进水位。`
          : '连接正常，按扫描窗口继续。',
  }))

  const cases: IngestCaseView[] = data.cases.map((ingestCase) => {
    const failureKind = ingestFailureKindOf(ingestCase.caseId)
    const job = ingestCase.jobId === null ? null : (jobById.get(ingestCase.jobId) ?? null)
    const connection =
      ingestCase.connectionId === null
        ? null
        : (connectionById.get(ingestCase.connectionId) ?? null)
    return {
      caseId: ingestCase.caseId,
      title: ingestCase.title,
      failureKind,
      failureLabel: INGEST_FAILURE_LABELS[failureKind],
      connectionId: ingestCase.connectionId,
      jobId: ingestCase.jobId,
      sourceLabel:
        connection === null
          ? failureKind === 'duplicate_hash'
            ? '录音豆 · 飞书妙记'
            : 'Wave SDK 私有链路'
          : '录音豆 · 飞书妙记',
      expectedEffect: ingestCase.expectedEffect,
      expectedError: ingestCase.expectedError,
      expectedErrorLabel:
        ingestCase.expectedError === null
          ? null
          : (INGEST_ERROR_LABELS[ingestCase.expectedError] ?? ingestCase.expectedError),
      note: ingestCase.note,
      watermarkLabel: connection?.watermark === null ? null : formatDateTime(connection?.watermark ?? null),
      retryable: job?.retryable ?? false,
      jobState: job?.state ?? null,
      jobStateLabel: job?.stateLabel ?? null,
    }
  })

  const recordings: IngestRecordingView[] = data.recordings.map((recording) => ({
    recordingId: recording.recordingId,
    readiness: recording.readiness,
    readinessLabel: READINESS_LABELS[recording.readiness],
    audioReady: recording.audioReady,
    textReady: recording.textReady,
    channel: recording.channel,
    accessPath: recording.accessPath,
    externalRecordId: recording.externalRecordId,
    checksum: recording.checksum,
  }))

  const duplicateGroups = new Map<string, Recording[]>()
  for (const recording of data.recordings) {
    if (recording.externalRecordId === null) continue
    const group = duplicateGroups.get(recording.externalRecordId) ?? []
    group.push(recording)
    duplicateGroups.set(recording.externalRecordId, group)
  }
  const duplicates: IngestDuplicateView[] = []
  duplicateGroups.forEach((group, externalRecordId) => {
    if (group.length < 2) return
    duplicates.push({
      externalRecordId,
      recordingIds: group.map((recording) => recording.recordingId),
      checksums: group.map((recording) => recording.checksum),
      note: '同一外部记录出现两份不同 checksum 的材料；不自动合并，保留两份等待人工判断。',
    })
  })

  return success(
    {
      sources: [
        {
          key: 'wave_sdk',
          label: 'Wave SDK 私有链路',
          owner: '现场运维 + 总部质量专项',
          note: '固定麦经 SDK 采集与私有 ASR；不与飞书连接混用，故障按设备诊断。',
        },
        {
          key: 'bean_feishu',
          label: '录音豆 · 飞书妙记',
          owner: '连接所有者本人',
          note: '通过本人飞书授权同步；1:1 绑定，不共用，不代他人同步。',
        },
      ],
      connections,
      jobs,
      cases,
      recordings,
      duplicates,
      retryPolicy: INGEST_RETRY_POLICY,
      beanRules: [
        '录音豆 1:1 绑定，不共用：同一时间只属于一位佩戴者。',
        '调店或换人前先解绑；旧绑定记录保留，不随当前归属改写。',
        '离职或归还时必须解绑并停止声纹匹配；不能代他人同步。',
      ],
      failureCount: cases.length,
      partialReadyCount: recordings.filter(
        (recording) => recording.readiness === 'partial_ready',
      ).length,
      blockedCount: jobs.filter((job) => job.state === 'blocked').length,
      notes: [...data.notes, ...INGEST_RETRY_POLICY.note.split('；')],
    },
    ctx.requestId,
  )
}

export function loadGovernance(
  seed: SeedState,
  ctx: RequestContext,
  query: OpsQuery,
): ServiceResult<GovernanceProjection> {
  const sessionResult = resolveOpsSession(seed, ctx)
  if (!sessionResult.ok) return sessionResult
  const session = sessionResult.data
  const denied = routeFailure(ctx, session, ROUTE_GOVERNANCE)
  if (denied !== null) return denied
  if (query.storeId !== null) {
    const decision = evaluateAccess(session, { storeId: query.storeId })
    if (!decision.allowed) return denialFailure(ctx, decision.code)
  }

  const permission = createPermissionScenarioData()
  const privacy = createPrivacyScenarioData()
  const rows = MATRIX_ROW_USER_IDS.map((userId) => projectMatrixRow(seed, userId)).filter(
    (row): row is GovernanceMatrixRow => row !== null,
  )
  const demoById = new Map<string, SeedPermissionCase>(
    permission.cases.map((demo) => [demo.caseId, demo]),
  )
  const demos = DEMO_CASE_IDS.map((caseId) => demoById.get(caseId))
    .filter((demo): demo is SeedPermissionCase => demo !== undefined)
    .map((demo) => projectDemo(seed, demo))
  const audits: GovernanceAuditSample[] = [
    ...demos.map((demo) => demo.audit),
    ...EXTRA_AUDIT_SAMPLES,
  ]
  const hrRow = rows.find((row) => row.isHr)
  const hrSensitiveDeny = hrRow !== undefined && hrRow.cells.every((cell) => !cell.allowed)

  return success(
    {
      matrix: {
        columns: MATRIX_COLUMNS,
        rows,
        hrSensitiveDeny,
        note: '矩阵来自当前种子的角色、能力、门店范围与授权有效期；路由可见不等于能力授予。HR／HRD 行在所有敏感能力上均为拒。',
      },
      demos,
      audits,
      retention: RETENTION_LINES,
      legalHold: {
        label: 'legal_hold',
        state: '模拟受限（待生产核验）',
        note: '只标记受限并进入复核，不声称合规已通过，也不做真实删除或真实保全。',
      },
      withdrawalChain: [
        '撤回一条依据后，依赖它的结论标记「引用失效」。',
        '相关人才评估转为「重审」，不能沿用原结论。',
        '未提交日报失去确认，需要重新确认。',
      ],
      sandbox: SANDBOX_DIRECTIONS,
      noApiContract: '以上三条为合成协作方向示意，没有对外 API 契约；不得当作接口文档。',
      exportRules: EXPORT_RULES,
      auditBoundary: '审计只记录对象、动作、结果与版本；不记录正文、凭据与音频。',
      notes: [
        ...permission.notes,
        ...privacy.notes,
        '本页只展示授权、审计与边界元数据，不展示任何业务正文。',
        '管理员落点在本页；业务对象入口按左侧导航的权限逐个进入。',
      ],
    },
    ctx.requestId,
  )
}

// 供页面判断某个拒绝码是否应走统一不可访问提示。
export function isUnifiedDenialCode(code: string): boolean {
  return code === 'FORBIDDEN' || code === 'NOT_FOUND' || code === 'UNAUTHENTICATED'
}

export function capabilityDisplayName(capability: Capability): string {
  return CAPABILITY_LABELS[capability] ?? capability
}

export function roleDisplayName(role: Role): string {
  return ROLE_LABELS[role]
}

export function deviceLocationLabel(location: DeviceBinding['sourceLocation']): string {
  return LOCATION_LABELS[location] ?? location
}

export function alertStateLabel(state: AlertState): string {
  return ALERT_STATE_LABELS[state]
}

export function jobStateLabel(state: JobState): string {
  return JOB_STATE_LABELS[state]
}

export function uniqueStores(seed: SeedState, storeIds: readonly Id[]): string[] {
  return unique(storeIds).map((storeId) => storeNameOf(seed, storeId))
}
