import { getBusinessDate, INITIAL_SIMULATED_CLOCK } from './clock'
import { getSeedOrganization } from './organization'
import { getSeedScenarioDefinition, isSeedScenarioId } from './scenarios'
import { createDayScenarioData } from './scenario-day'
import { createDirectorScenarioData } from './scenario-director'
import { createEvolutionScenarioData } from './scenario-evolution'
import { createIngestScenarioData } from './scenario-ingest'
import { createLoungeScenarioData } from './scenario-lounge'
import { createMeetingScenarioData } from './scenario-meeting'
import { createOpsScenarioData } from './scenario-ops'
import { createPermissionScenarioData } from './scenario-permission'
import { createPersistenceScenarioData } from './scenario-persistence'
import { createPrivacyScenarioData } from './scenario-privacy'
import { createS03ScenarioData } from './scenario-s03'
import { createShareScenarioData } from './scenario-share'
import { createTalentScenarioData } from './scenario-talent'
import { createVersionScenarioData } from './scenario-version'
import type {
  CreateSeedStateOptions,
  SeedCounts,
  SeedScenarioDataMap,
  SeedScenarioId,
  SeedState,
} from './types'

export const SEED_VERSION = 'seed-2026-12-04.v1'

const SCENARIO_BUILDERS: { [K in SeedScenarioId]: () => SeedScenarioDataMap[K] } = {
  'SCN-S03': createS03ScenarioData,
  'SCN-MEETING': createMeetingScenarioData,
  'SCN-TALENT': createTalentScenarioData,
  'SCN-DIRECTOR': createDirectorScenarioData,
  'SCN-EVOLUTION': createEvolutionScenarioData,
  'SCN-DAY': createDayScenarioData,
  'SCN-OPS': createOpsScenarioData,
  'SCN-INGEST': createIngestScenarioData,
  'SCN-VERSION': createVersionScenarioData,
  'SCN-LOUNGE': createLoungeScenarioData,
  'SCN-PRIVACY': createPrivacyScenarioData,
  'SCN-SHARE': createShareScenarioData,
  'SCN-PERMISSION': createPermissionScenarioData,
  'SCN-PERSISTENCE': createPersistenceScenarioData,
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function resolveGeneration(options: CreateSeedStateOptions): number {
  const generation = options.generation
  return generation !== undefined && Number.isInteger(generation) && generation > 0 ? generation : 1
}

export function createSeedState<S extends SeedScenarioId>(
  scenarioId: S,
  options: CreateSeedStateOptions = {},
): SeedState<S> {
  if (!isSeedScenarioId(scenarioId)) {
    throw new RangeError(`Unknown scenario: ${String(scenarioId)}`)
  }
  const organization = getSeedOrganization()
  const clock = options.clock ?? INITIAL_SIMULATED_CLOCK
  const state: SeedState<S> = {
    seedVersion: SEED_VERSION,
    scenarioId,
    scenario: getSeedScenarioDefinition(scenarioId),
    generation: resolveGeneration(options),
    clock,
    businessDate: getBusinessDate(clock),
    stores: organization.stores,
    devices: organization.devices,
    deviceBindings: organization.deviceBindings,
    employees: organization.employees,
    employmentAssignments: organization.employmentAssignments,
    principals: organization.principals,
    accessGrants: organization.accessGrants,
    scenarioData: SCENARIO_BUILDERS[scenarioId](),
  }
  return deepClone(state)
}

export function getSeedCounts(): SeedCounts {
  const organization = getSeedOrganization()
  return {
    stores: organization.stores.length,
    devices: organization.devices.length,
    principals: organization.principals.length,
    employees: organization.employees.length,
    scenarios: Object.keys(SCENARIO_BUILDERS).length,
    accessGrants: organization.accessGrants.length,
    deviceBindings: organization.deviceBindings.length,
    employmentAssignments: organization.employmentAssignments.length,
  }
}
