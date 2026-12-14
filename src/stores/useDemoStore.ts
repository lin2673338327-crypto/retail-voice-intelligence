import { useMemo } from 'react'
import { create } from 'zustand'
import type { ConfirmationSnapshot, Id } from '../domain'
import {
  advanceClockDays,
  createSeedState,
  getBusinessDate,
  getSeedScenarioDefinition,
  INITIAL_SIMULATED_CLOCK,
  isSeedScenarioId,
  listSeedScenarios,
  SEED_VERSION,
  type SeedScenarioId,
  type SeedState,
} from '../seeds'
import {
  createAppService,
  evaluateRouteAccess,
  findShellRoute,
  roleDefaultLanding,
  routePathForPageId,
  type AuditEntry,
  type AuthenticatedSession,
  type PrincipalDirectory,
  type RequestContext,
  type ScenarioReader,
  type ServiceErrorPresentation,
} from '../service'

const PERSIST_KEY = 'demo13.demo.state.v1'
const PERSIST_VERSION = 1
const DEFAULT_SCENARIO: SeedScenarioId = 'SCN-S03'
const DEFAULT_ACTOR_ID: Id = 'U-FOUNDER'
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export interface DemoFilters {
  readonly storeId: Id | null
  readonly businessDate: string | null
}

export interface DeepLinkFilters {
  readonly storeId: string | null
  readonly businessDate: string | null
}

export interface DemoEphemeralState {
  readonly detailObjectId: Id | null
  readonly drawerOpen: boolean
  readonly replayActive: boolean
}

const EMPTY_FILTERS: DemoFilters = { storeId: null, businessDate: null }
const EMPTY_EPHEMERAL: DemoEphemeralState = {
  detailObjectId: null,
  drawerOpen: false,
  replayActive: false,
}

const SCENARIO_LABELS: Readonly<Record<SeedScenarioId, string>> = {
  'SCN-S03': '顾客反馈逐条核实',
  'SCN-MEETING': '会议覆盖与异常',
  'SCN-TALENT': '人才专项复核',
  'SCN-DIRECTOR': '董事提问与范围红线',
  'SCN-EVOLUTION': '反馈与版本演进',
  'SCN-DAY': '店长日报全流程',
  'SCN-OPS': '采集健康独立故障',
  'SCN-INGEST': '接入失败与隔离',
  'SCN-VERSION': '证据版本与最终确认',
  'SCN-LOUNGE': '群体议题与去识别',
  'SCN-PRIVACY': '到期、撤回与请求',
  'SCN-SHARE': '知识库共享边界',
  'SCN-PERMISSION': '角色与授权矩阵',
  'SCN-PERSISTENCE': '持久化边界说明',
}

interface ScenarioPreset {
  readonly actorId: Id
  readonly storeId: Id | null
  readonly businessDate: string | null
}

const SCENARIO_PRESETS: Readonly<Record<SeedScenarioId, ScenarioPreset>> = {
  'SCN-S03': { actorId: 'U-HQ-Q', storeId: 'S03', businessDate: '2026-12-03' },
  'SCN-MEETING': { actorId: 'U-FOUNDER', storeId: 'S02', businessDate: '2026-12-03' },
  'SCN-TALENT': { actorId: 'U-HQ-T', storeId: null, businessDate: null },
  'SCN-DIRECTOR': { actorId: 'U-PART-A', storeId: null, businessDate: null },
  'SCN-EVOLUTION': { actorId: 'U-FOUNDER', storeId: null, businessDate: null },
  'SCN-DAY': { actorId: 'U-MGR-01', storeId: 'S01', businessDate: '2026-12-03' },
  'SCN-OPS': { actorId: 'U-OPS', storeId: null, businessDate: null },
  'SCN-INGEST': { actorId: 'U-OPS', storeId: null, businessDate: null },
  'SCN-VERSION': { actorId: 'U-HQ-Q', storeId: null, businessDate: null },
  'SCN-LOUNGE': { actorId: 'U-HQ-Q', storeId: null, businessDate: null },
  'SCN-PRIVACY': { actorId: 'U-HRD', storeId: null, businessDate: null },
  'SCN-SHARE': { actorId: 'U-KNOWLEDGE', storeId: null, businessDate: null },
  'SCN-PERMISSION': { actorId: 'U-ADMIN', storeId: null, businessDate: null },
  'SCN-PERSISTENCE': { actorId: 'U-FOUNDER', storeId: null, businessDate: null },
}

export interface ScenarioEntry {
  readonly id: SeedScenarioId
  readonly path: string
  readonly search: string
  readonly href: string
  readonly actorId: Id
  readonly storeId: Id | null
  readonly businessDate: string | null
}

export interface ScenarioOption {
  readonly id: SeedScenarioId
  readonly label: string
  readonly path: string
  readonly pageId: string
  readonly recommendedActorId: Id
  readonly storeId: Id | null
  readonly businessDate: string | null
}

export type PendingConfirmation =
  | { readonly kind: 'switch-scenario'; readonly scenarioId: SeedScenarioId }
  | { readonly kind: 'reset' }

export type ConfirmationOutcome = {
  readonly kind: 'scenario' | 'reset'
  readonly entry: ScenarioEntry
}

export interface IdentitySwitchOutcome {
  readonly landingPath: string
  readonly shouldNavigate: boolean
}

interface PersistedDemoState {
  readonly version: number
  readonly seedVersion: string
  readonly seed: SeedState
  readonly actorId: Id
  readonly filters: DemoFilters
  readonly confirmedReportSnapshots: ConfirmationSnapshot[]
}

export interface DemoStoreState {
  seed: SeedState
  actorId: Id
  filters: DemoFilters
  confirmedReportSnapshots: ConfirmationSnapshot[]
  hasUnsavedChanges: boolean
  unsavedLabel: string | null
  pendingConfirmation: PendingConfirmation | null
  ephemeral: DemoEphemeralState

  switchIdentity(actorId: Id, currentPath: string): IdentitySwitchOutcome
  requestScenarioSwitch(scenarioId: SeedScenarioId): ConfirmationOutcome | null
  requestScenarioSwitchById(scenarioId: string): ConfirmationOutcome | null
  applyScenarioFromDeepLink(scenarioId: string, input: DeepLinkFilters): void
  applyDeepLinkFilters(input: DeepLinkFilters): void
  requestReset(): ConfirmationOutcome | null
  confirmPending(): ConfirmationOutcome | null
  cancelPending(): void
  advanceClock(days: number): void
  setFilters(patch: Partial<DemoFilters>): void
  setUnsavedChanges(has: boolean, label?: string | null): void
  clearEphemeral(): void
  setConfirmedReportSnapshots(snapshots: ConfirmationSnapshot[]): void
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isPersistedDemoState(value: unknown): value is PersistedDemoState {
  if (!isRecord(value)) return false
  if (value.version !== PERSIST_VERSION || value.seedVersion !== SEED_VERSION) return false
  if (!isRecord(value.seed)) return false
  const seed = value.seed
  if (seed.seedVersion !== SEED_VERSION) return false
  if (typeof seed.scenarioId !== 'string' || !isSeedScenarioId(seed.scenarioId)) return false
  if (
    typeof seed.generation !== 'number' ||
    !Number.isInteger(seed.generation) ||
    seed.generation < 1
  ) {
    return false
  }
  if (typeof seed.clock !== 'string' || typeof seed.businessDate !== 'string') return false
  try {
    getBusinessDate(seed.clock)
  } catch {
    return false
  }
  if (!Array.isArray(seed.stores) || !Array.isArray(seed.principals)) return false
  if (!Array.isArray(seed.devices) || !Array.isArray(seed.deviceBindings)) return false
  if (!isRecord(seed.scenarioData)) return false
  if (typeof value.actorId !== 'string') return false
  if (!isRecord(value.filters)) return false
  const filters = value.filters
  if (filters.storeId !== null && typeof filters.storeId !== 'string') return false
  if (filters.businessDate !== null && typeof filters.businessDate !== 'string') return false
  if (!Array.isArray(value.confirmedReportSnapshots)) return false
  return true
}

function readPersisted(): PersistedDemoState | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(PERSIST_KEY)
    if (raw === null) return null
    const parsed: unknown = JSON.parse(raw)
    return isPersistedDemoState(parsed) ? parsed : null
  } catch {
    return null
  }
}

function persistDemoState(state: DemoStoreState): void {
  if (typeof window === 'undefined') return
  try {
    const payload: PersistedDemoState = {
      version: PERSIST_VERSION,
      seedVersion: SEED_VERSION,
      seed: state.seed,
      actorId: state.actorId,
      filters: state.filters,
      confirmedReportSnapshots: state.confirmedReportSnapshots,
    }
    window.sessionStorage.setItem(PERSIST_KEY, JSON.stringify(payload))
  } catch {
    return
  }
}

function pickActorId(seed: SeedState, preferred: Id | null): Id {
  if (preferred !== null && seed.principals.some((principal) => principal.userId === preferred)) {
    return preferred
  }
  const founder = seed.principals.find((principal) => principal.roles.includes('founder'))
  return founder?.userId ?? seed.principals[0]?.userId ?? DEFAULT_ACTOR_ID
}

function sanitizeFilters(seed: SeedState, actorId: Id, filters: DemoFilters): DemoFilters {
  const principal = seed.principals.find((candidate) => candidate.userId === actorId)
  const storeId =
    filters.storeId !== null &&
    principal !== undefined &&
    principal.storeIds.includes(filters.storeId)
      ? filters.storeId
      : null
  const businessDate =
    filters.businessDate !== null && DATE_PATTERN.test(filters.businessDate)
      ? filters.businessDate
      : null
  return { storeId, businessDate }
}

function createDefaultSeedState(generation: number): SeedState {
  return createSeedState(DEFAULT_SCENARIO, { generation, clock: INITIAL_SIMULATED_CLOCK })
}

function buildScenarioEntry(scenarioId: SeedScenarioId): ScenarioEntry {
  const definition = getSeedScenarioDefinition(scenarioId)
  const preset = SCENARIO_PRESETS[scenarioId]
  const path = routePathForPageId(definition.pageId)
  const params = new URLSearchParams()
  params.set('scenario', scenarioId)
  if (preset.storeId !== null) params.set('storeId', preset.storeId)
  if (preset.businessDate !== null) params.set('businessDate', preset.businessDate)
  const search = `?${params.toString()}`
  return {
    id: scenarioId,
    path,
    search,
    href: `${path}${search}`,
    actorId: preset.actorId,
    storeId: preset.storeId,
    businessDate: preset.businessDate,
  }
}

const restored = readPersisted()
const initialSeed = restored?.seed ?? createDefaultSeedState(1)
const initialActorId = pickActorId(initialSeed, restored?.actorId ?? DEFAULT_ACTOR_ID)
const initialFilters =
  restored === null ? EMPTY_FILTERS : sanitizeFilters(initialSeed, initialActorId, restored.filters)

const initialDemoState = {
  seed: initialSeed,
  actorId: initialActorId,
  filters: initialFilters,
  confirmedReportSnapshots: restored?.confirmedReportSnapshots ?? [],
  hasUnsavedChanges: false,
  unsavedLabel: null,
  pendingConfirmation: null,
  ephemeral: EMPTY_EPHEMERAL,
} satisfies Pick<
  DemoStoreState,
  | 'seed'
  | 'actorId'
  | 'filters'
  | 'confirmedReportSnapshots'
  | 'hasUnsavedChanges'
  | 'unsavedLabel'
  | 'pendingConfirmation'
  | 'ephemeral'
>

export const useDemoStore = create<DemoStoreState>()((set, get) => {
  const applyScenarioNow = (scenarioId: SeedScenarioId): ConfirmationOutcome => {
    const current = get()
    const entry = buildScenarioEntry(scenarioId)
    const seed = createSeedState(scenarioId, {
      generation: current.seed.generation + 1,
      clock: INITIAL_SIMULATED_CLOCK,
    })
    const actorId = pickActorId(seed, entry.actorId)
    const filters = sanitizeFilters(seed, actorId, {
      storeId: entry.storeId,
      businessDate: entry.businessDate,
    })
    set({
      seed,
      actorId,
      filters,
      confirmedReportSnapshots: [],
      hasUnsavedChanges: false,
      unsavedLabel: null,
      pendingConfirmation: null,
      ephemeral: EMPTY_EPHEMERAL,
    })
    return {
      kind: 'scenario',
      entry: { ...entry, actorId, storeId: filters.storeId, businessDate: filters.businessDate },
    }
  }

  const applyResetNow = (): ConfirmationOutcome => {
    const current = get()
    const scenarioId = current.seed.scenarioId
    const entry = buildScenarioEntry(scenarioId)
    const seed = createSeedState(scenarioId, {
      generation: current.seed.generation + 1,
      clock: INITIAL_SIMULATED_CLOCK,
    })
    const actorId = pickActorId(seed, entry.actorId)
    const filters = sanitizeFilters(seed, actorId, {
      storeId: entry.storeId,
      businessDate: entry.businessDate,
    })
    set({
      seed,
      actorId,
      filters,
      confirmedReportSnapshots: [],
      hasUnsavedChanges: false,
      unsavedLabel: null,
      pendingConfirmation: null,
      ephemeral: EMPTY_EPHEMERAL,
    })
    return {
      kind: 'reset',
      entry: { ...entry, actorId, storeId: filters.storeId, businessDate: filters.businessDate },
    }
  }

  return {
    ...initialDemoState,

    switchIdentity(actorId, currentPath) {
      const state = get()
      const principal = state.seed.principals.find((candidate) => candidate.userId === actorId)
      if (principal === undefined) {
        const session = resolveSessionFromState(state)
        return {
          landingPath: session === null ? '/overview' : roleDefaultLanding(session),
          shouldNavigate: false,
        }
      }
      set({
        actorId,
        filters: sanitizeFilters(state.seed, actorId, state.filters),
        hasUnsavedChanges: false,
        unsavedLabel: null,
        pendingConfirmation: null,
        ephemeral: EMPTY_EPHEMERAL,
      })
      const session = resolveSessionFromState({ seed: state.seed, actorId })
      if (session === null) {
        return { landingPath: '/overview', shouldNavigate: true }
      }
      const route = findShellRoute(currentPath)
      const allowed = route === undefined ? true : evaluateRouteAccess(session, route).allowed
      return { landingPath: roleDefaultLanding(session), shouldNavigate: !allowed }
    },

    requestScenarioSwitch(scenarioId) {
      if (get().hasUnsavedChanges) {
        set({ pendingConfirmation: { kind: 'switch-scenario', scenarioId } })
        return null
      }
      return applyScenarioNow(scenarioId)
    },

    requestScenarioSwitchById(scenarioId) {
      if (!isSeedScenarioId(scenarioId)) return null
      return get().requestScenarioSwitch(scenarioId)
    },

    applyScenarioFromDeepLink(scenarioId, input) {
      if (!isSeedScenarioId(scenarioId)) return
      const current = get()
      if (current.seed.scenarioId === scenarioId) {
        get().applyDeepLinkFilters(input)
        return
      }
      const entry = buildScenarioEntry(scenarioId)
      const seed = createSeedState(scenarioId, {
        generation: current.seed.generation + 1,
        clock: INITIAL_SIMULATED_CLOCK,
      })
      const actorId = pickActorId(seed, entry.actorId)
      const filters = sanitizeFilters(seed, actorId, {
        storeId: input.storeId ?? entry.storeId,
        businessDate: input.businessDate ?? entry.businessDate,
      })
      set({
        seed,
        actorId,
        filters,
        confirmedReportSnapshots: [],
        hasUnsavedChanges: false,
        unsavedLabel: null,
        pendingConfirmation: null,
        ephemeral: EMPTY_EPHEMERAL,
      })
    },

    applyDeepLinkFilters(input) {
      const state = get()
      const next = sanitizeFilters(state.seed, state.actorId, {
        storeId: input.storeId ?? state.filters.storeId,
        businessDate: input.businessDate ?? state.filters.businessDate,
      })
      if (
        next.storeId === state.filters.storeId &&
        next.businessDate === state.filters.businessDate
      ) {
        return
      }
      set({ filters: next })
    },

    requestReset() {
      if (get().hasUnsavedChanges) {
        set({ pendingConfirmation: { kind: 'reset' } })
        return null
      }
      return applyResetNow()
    },

    confirmPending() {
      const pending = get().pendingConfirmation
      if (pending === null) return null
      if (pending.kind === 'switch-scenario') {
        return applyScenarioNow(pending.scenarioId)
      }
      return applyResetNow()
    },

    cancelPending() {
      set({ pendingConfirmation: null })
    },

    advanceClock(days) {
      const current = get().seed
      const nextClock = advanceClockDays(current.clock, days)
      set({ seed: { ...current, clock: nextClock, businessDate: getBusinessDate(nextClock) } })
    },

    setFilters(patch) {
      const state = get()
      const next = sanitizeFilters(state.seed, state.actorId, {
        storeId: patch.storeId === undefined ? state.filters.storeId : patch.storeId,
        businessDate:
          patch.businessDate === undefined ? state.filters.businessDate : patch.businessDate,
      })
      if (
        next.storeId === state.filters.storeId &&
        next.businessDate === state.filters.businessDate
      ) {
        return
      }
      set({ filters: next })
    },

    setUnsavedChanges(has, label = null) {
      set({ hasUnsavedChanges: has, unsavedLabel: has ? label : null })
    },

    clearEphemeral() {
      set({ ephemeral: EMPTY_EPHEMERAL })
    },

    setConfirmedReportSnapshots(snapshots) {
      set({ confirmedReportSnapshots: snapshots })
    },
  }
})

function resolveSessionFromState(state: Pick<DemoStoreState, 'seed' | 'actorId'>): AuthenticatedSession | null {
  const result = demoAppService.session.resolve({
    actorId: state.actorId,
    now: state.seed.clock,
    requestId: 'SESSION-VIEW',
    scenarioGeneration: state.seed.generation,
    sceneId: state.seed.scenarioId,
  })
  return result.ok ? result.data : null
}

const principalDirectory: PrincipalDirectory = {
  getPrincipal(actorId) {
    return useDemoStore.getState().seed.principals.find((principal) => principal.userId === actorId) ?? null
  },
}

const scenarioReader: ScenarioReader = {
  getGeneration() {
    return useDemoStore.getState().seed.generation
  },
  getSceneId() {
    return useDemoStore.getState().seed.scenarioId
  },
}

const auditLog: AuditEntry[] = []

export const demoAppService = createAppService({
  principals: principalDirectory,
  scenario: scenarioReader,
  audit: (entry) => {
    auditLog.push(entry)
    if (auditLog.length > 50) auditLog.shift()
  },
})

useDemoStore.subscribe((state, previous) => {
  if (
    state.seed === previous.seed &&
    state.actorId === previous.actorId &&
    state.filters === previous.filters &&
    state.confirmedReportSnapshots === previous.confirmedReportSnapshots
  ) {
    return
  }
  persistDemoState(state)
})

let requestSequence = 0

export function createDemoRequestContext(overrides: Partial<RequestContext> = {}): RequestContext {
  const state = useDemoStore.getState()
  requestSequence += 1
  return {
    actorId: state.actorId,
    now: state.seed.clock,
    requestId: `REQ-${String(requestSequence).padStart(4, '0')}`,
    scenarioGeneration: state.seed.generation,
    sceneId: state.seed.scenarioId,
    ...overrides,
  }
}

export function useCurrentSession(): AuthenticatedSession | null {
  const seed = useDemoStore((state) => state.seed)
  const actorId = useDemoStore((state) => state.actorId)
  return useMemo(() => resolveSessionFromState({ seed, actorId }), [seed, actorId])
}

export function getCurrentSession(): AuthenticatedSession | null {
  const state = useDemoStore.getState()
  return resolveSessionFromState(state)
}

export function listScenarioOptions(): ScenarioOption[] {
  return listSeedScenarios().map((scenario) => {
    const entry = buildScenarioEntry(scenario.id)
    return {
      id: scenario.id,
      label: SCENARIO_LABELS[scenario.id],
      path: entry.path,
      pageId: scenario.pageId,
      recommendedActorId: entry.actorId,
      storeId: entry.storeId,
      businessDate: entry.businessDate,
    }
  })
}

export function scenarioLabelFor(scenarioId: string): string {
  return isSeedScenarioId(scenarioId) ? SCENARIO_LABELS[scenarioId] : scenarioId
}

export function getAccessDeniedPresentation(): ServiceErrorPresentation {
  return demoAppService.errors.present({
    ok: false,
    error: 'NOT_FOUND',
    message: '记录不存在或当前不可查看',
    requestId: 'ACCESS-GUARD',
  })
}

export function getRecentAuditEntries(): readonly AuditEntry[] {
  return [...auditLog]
}
