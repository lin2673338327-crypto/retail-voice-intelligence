import type {
  AccessGrant,
  Device,
  DeviceBinding,
  Employee,
  EmploymentAssignment,
  Principal,
  Store,
} from '../domain/models'
import type { Capability, Role } from '../domain/enums'
import type { SeedOrganization } from './types'

const ALL_STORE_IDS = [
  'S01',
  'S02',
  'S03',
  'S04',
  'S05',
  'S06',
  'S07',
  'S08',
  'S09',
  'S10',
  'S11',
  'S12',
  'S13',
] as const

const PART_A_STORE_IDS = ['S01', 'S02', 'S03', 'S04', 'S05', 'S06']
const REGION_1_STORE_IDS = ['S01', 'S02', 'S03', 'S04', 'S05']
const MEETING_ROOM_STORE_IDS = new Set(['S01', 'S02', 'S03', 'S05', 'S07', 'S09'])
const STAFF_RANGE = '80～130人（业务规模背景，不表示已登记全体人员）'
const SYNTHETIC_VALID_FROM = '2026-12-01T00:00:00+08:00'
const SYNTHETIC_ASSIGNED_FROM = '2026-11-01T00:00:00+08:00'

const STORE_NAMES: ReadonlyArray<readonly [string, string, string, string]> = [
  ['S01', '合成·示例门店 01', 'R1', 'U-PART-A'],
  ['S02', '合成·示例门店 02', 'R1', 'U-PART-A'],
  ['S03', '合成·示例门店 03', 'R1', 'U-PART-A'],
  ['S04', '合成·示例门店 04', 'R1', 'U-PART-A'],
  ['S05', '合成·示例门店 05', 'R1', 'U-PART-A'],
  ['S06', '合成·示例门店 06', 'R2', 'U-PART-A'],
  ['S07', '合成·示例门店 07', 'R2', 'U-PART-B'],
  ['S08', '合成·示例门店 08', 'R2', 'U-PART-B'],
  ['S09', '合成·示例门店 09', 'R2', 'U-PART-B'],
  ['S10', '合成·示例门店 10', 'R3', 'U-PART-B'],
  ['S11', '合成·示例门店 11', 'R3', 'U-PART-B'],
  ['S12', '合成·示例门店 12', 'R3', 'U-PART-B'],
  ['S13', '合成·示例门店 13', 'R3', 'U-PART-B'],
]

const BEAN_WEARERS: Readonly<Record<string, string>> = {
  S01: 'U-MGR-01',
  S02: 'U-MGR-02',
  S03: 'U-CSM-03',
  S04: 'U-MGR-04',
  S05: 'U-MGR-05',
  S06: 'U-MGR-06',
  S07: 'U-MGR-07',
  S08: 'U-MGR-08',
  S09: 'U-MGR-09',
  S10: 'U-MGR-10',
  S11: 'U-MGR-11',
  S12: 'U-MGR-12',
  S13: 'U-MGR-13',
}

interface ActorDefinition {
  userId: string
  displayName: string
  roles: Role[]
  storeIds: string[]
  capabilities: Capability[]
  libraryIds: string[]
  employeeId: string | null
}

function managerCapabilities(): Capability[] {
  return ['report.edit', 'report.confirm', 'report.submit', 'sop.write']
}

function createManagerActor(index: number): ActorDefinition {
  const storeId = `S${String(index).padStart(2, '0')}`
  return {
    userId: `U-MGR-${String(index).padStart(2, '0')}`,
    displayName: `${storeId}店长`,
    roles: ['store_manager'],
    storeIds: [storeId],
    capabilities: managerCapabilities(),
    libraryIds: [],
    employeeId: `${storeId}-EMP-01`,
  }
}

function createActors(): ActorDefinition[] {
  return [
    {
      userId: 'U-FOUNDER',
      displayName: '老板',
      roles: ['founder'],
      storeIds: [...ALL_STORE_IDS],
      capabilities: ['director.ask'],
      libraryIds: ['LIB-FOUNDER'],
      employeeId: null,
    },
    {
      userId: 'U-PART-A',
      displayName: '合伙人A',
      roles: ['partner'],
      storeIds: [...PART_A_STORE_IDS],
      capabilities: ['director.ask'],
      libraryIds: ['LIB-PART-A'],
      employeeId: null,
    },
    {
      userId: 'U-PART-B',
      displayName: '合伙人B',
      roles: ['partner'],
      storeIds: ['S07', 'S08', 'S09', 'S10', 'S11', 'S12', 'S13'],
      capabilities: ['director.ask'],
      libraryIds: ['LIB-PART-B'],
      employeeId: null,
    },
    createManagerActor(1),
    {
      userId: 'U-CSM-03',
      displayName: 'S03客服经理',
      roles: ['customer_manager'],
      storeIds: ['S03'],
      capabilities: ['sop.write'],
      libraryIds: [],
      employeeId: 'S03-EMP-02',
    },
    {
      userId: 'U-CASH-03',
      displayName: 'S03收银员',
      roles: ['cashier'],
      storeIds: ['S03'],
      capabilities: ['device.view', 'inspection.run', 'metadata.append'],
      libraryIds: [],
      employeeId: 'S03-EMP-03',
    },
    {
      userId: 'U-REG-01',
      displayName: '一区经营管理',
      roles: ['regional_manager'],
      storeIds: [...REGION_1_STORE_IDS],
      capabilities: ['export.summary'],
      libraryIds: [],
      employeeId: null,
    },
    {
      userId: 'U-OPS',
      displayName: '现场运维',
      roles: ['field_ops'],
      storeIds: [...ALL_STORE_IDS],
      capabilities: ['ops.view', 'ops.write', 'binding.manage', 'voiceprint.manage', 'sop.write'],
      libraryIds: [],
      employeeId: null,
    },
    {
      userId: 'U-HQ-Q',
      displayName: '总部质量专项',
      roles: ['hq_reviewer'],
      storeIds: [...ALL_STORE_IDS],
      capabilities: ['review', 'evidence.listen'],
      libraryIds: [],
      employeeId: null,
    },
    {
      userId: 'U-HQ-T',
      displayName: '总部人才专项',
      roles: ['hq_reviewer'],
      storeIds: [...ALL_STORE_IDS],
      capabilities: ['talent.review', 'talent.evidence'],
      libraryIds: [],
      employeeId: null,
    },
    {
      userId: 'U-HRD',
      displayName: 'HRD',
      roles: ['hrd'],
      storeIds: [...ALL_STORE_IDS],
      capabilities: [],
      libraryIds: [],
      employeeId: null,
    },
    {
      userId: 'U-KNOWLEDGE',
      displayName: '委派知识运营',
      roles: ['knowledge_ops'],
      storeIds: [],
      capabilities: ['knowledge.write', 'knowledge.review'],
      libraryIds: ['LIB-FOUNDER'],
      employeeId: null,
    },
    {
      userId: 'U-ADMIN',
      displayName: '系统管理员',
      roles: ['sys_admin'],
      storeIds: [...ALL_STORE_IDS],
      capabilities: [],
      libraryIds: [],
      employeeId: null,
    },
    {
      userId: 'U-BIZ-APPROVER',
      displayName: '合成业务批准人',
      roles: ['scope_approver'],
      storeIds: [...ALL_STORE_IDS],
      capabilities: ['scope.grant'],
      libraryIds: [],
      employeeId: null,
    },
    {
      userId: 'U-COMP-APPROVER',
      displayName: '合成合规批准人',
      roles: ['scope_approver'],
      storeIds: [...ALL_STORE_IDS],
      capabilities: ['scope.grant'],
      libraryIds: [],
      employeeId: null,
    },
    {
      userId: 'U-RULES',
      displayName: '专项规则审核',
      roles: ['rules_reviewer'],
      storeIds: [],
      capabilities: ['values.publish'],
      libraryIds: ['LIB-FOUNDER'],
      employeeId: null,
    },
    {
      userId: 'U-DOWNSTREAM',
      displayName: '下游服务',
      roles: ['downstream_service'],
      storeIds: [...PART_A_STORE_IDS],
      capabilities: ['supply.read', 'receipt.write'],
      libraryIds: [],
      employeeId: null,
    },
    {
      userId: 'U-FOUNDER-HQ',
      displayName: '老板兼总部人才专项（合成授权）',
      roles: ['founder', 'hq_reviewer'],
      storeIds: [...ALL_STORE_IDS],
      capabilities: ['director.ask', 'talent.review', 'talent.evidence'],
      libraryIds: ['LIB-FOUNDER'],
      employeeId: null,
    },
    ...Array.from({ length: 12 }, (_, index) => createManagerActor(index + 2)),
  ]
}

function createStores(): Store[] {
  return STORE_NAMES.map(([storeId, name, regionId, partnerUserId]) => ({
    storeId,
    name,
    regionId,
    partnerUserId,
    managerUserId: `U-MGR-${storeId.slice(1)}`,
    staffRange: STAFF_RANGE,
    hasMeetingRoom: MEETING_ROOM_STORE_IDS.has(storeId),
    synthetic: true,
  }))
}

function createDevice(
  deviceId: string,
  kind: 'fixed_wave' | 'wearable_bean',
): Device {
  return {
    deviceId,
    serialNumber: `SYN-${deviceId}`,
    model: kind === 'wearable_bean' ? '合成·录音豆' : '合成·Wave 固定麦',
    kind,
    ownerOpsUserId: 'U-OPS',
    currentBindingId: `BND-${deviceId}`,
    revision: 1,
    sdkSupported: kind === 'fixed_wave' ? true : null,
    accessPaths: kind === 'fixed_wave' ? ['wave_sdk', 'usb_audio'] : ['feishu_minutes'],
  }
}

function createBinding(
  deviceId: string,
  storeId: string,
  sourceLocation: 'front_desk' | 'lounge' | 'meeting_room' | 'mobile',
  wearerUserId: string | null,
): DeviceBinding {
  return {
    bindingId: `BND-${deviceId}`,
    deviceId,
    storeId,
    pointId: `PT-${deviceId}`,
    sourceLocation,
    wearerUserId,
    connectionId: null,
    effectiveFrom: SYNTHETIC_ASSIGNED_FROM,
    effectiveTo: null,
    reason: '合成基础绑定',
    revision: 1,
  }
}

function createDevicesAndBindings(): { devices: Device[]; bindings: DeviceBinding[] } {
  const devices: Device[] = []
  const bindings: DeviceBinding[] = []
  for (const [storeId] of STORE_NAMES) {
    const fixedPoints = [
      ['FRONT', 'front_desk'],
      ['LOUNGE', 'lounge'],
    ] as const
    for (const [suffix, location] of fixedPoints) {
      const deviceId = `${storeId}-${suffix}-01`
      devices.push(createDevice(deviceId, 'fixed_wave'))
      bindings.push(createBinding(deviceId, storeId, location, null))
    }
    if (MEETING_ROOM_STORE_IDS.has(storeId)) {
      const deviceId = `${storeId}-MEETING-01`
      devices.push(createDevice(deviceId, 'fixed_wave'))
      bindings.push(createBinding(deviceId, storeId, 'meeting_room', null))
    }
    const beanId = `${storeId}-BEAN-01`
    devices.push(createDevice(beanId, 'wearable_bean'))
    bindings.push(createBinding(beanId, storeId, 'mobile', BEAN_WEARERS[storeId] ?? null))
  }
  return { devices, bindings }
}

function createEmployeesAndAssignments(): {
  employees: Employee[]
  assignments: EmploymentAssignment[]
} {
  const employees: Employee[] = []
  const assignments: EmploymentAssignment[] = []
  STORE_NAMES.forEach(([storeId], storeIndex) => {
    const storeNumber = String(storeIndex + 1).padStart(2, '0')
    const roleBands = ['manager', 'key_staff', 'key_staff'] as const
    roleBands.forEach((roleBand, employeeIndex) => {
      const employeeId = `${storeId}-EMP-${String(employeeIndex + 1).padStart(2, '0')}`
      employees.push({
        employeeId,
        displayName: `合成员工${storeNumber}-${String(employeeIndex + 1).padStart(2, '0')}`,
        employmentActive: true,
        synthetic: true,
      })
      assignments.push({
        assignmentId: `ASG-${employeeId}`,
        employeeId,
        storeId,
        roleBand,
        effectiveFrom: SYNTHETIC_ASSIGNED_FROM,
        effectiveTo: null,
      })
    })
  })
  return { employees, assignments }
}

function createPrincipals(actors: ActorDefinition[]): Principal[] {
  return actors.map((actor) => ({
    userId: actor.userId,
    displayName: actor.displayName,
    roles: [...actor.roles],
    storeIds: [...actor.storeIds],
    libraryIds: [...actor.libraryIds],
    capabilities: [...actor.capabilities],
    grantIds: principalGrantIds(actor.userId),
    validFrom: SYNTHETIC_VALID_FROM,
    validUntil: null,
    employeeId: actor.employeeId,
  }))
}

function principalGrantIds(userId: string): string[] {
  switch (userId) {
    case 'U-HQ-Q':
      return ['GRANT-U-HQ-Q']
    case 'U-HQ-T':
      return ['GRANT-U-HQ-T']
    case 'U-FOUNDER-HQ':
      return ['GRANT-U-FOUNDER-HQ']
    default:
      return []
  }
}

function createAccessGrants(): AccessGrant[] {
  const grant = (
    grantId: string,
    granteeUserId: string,
    capabilities: Capability[],
  ): AccessGrant => ({
    grantId,
    granteeUserId,
    capabilities,
    storeIds: [...ALL_STORE_IDS],
    libraryIds: [],
    resourceIds: [],
    purpose: '合成专项授权演示',
    approvalActorIds: ['U-BIZ-APPROVER', 'U-COMP-APPROVER'],
    grantedBy: 'U-BIZ-APPROVER',
    validFrom: SYNTHETIC_VALID_FROM,
    expiresAt: '2027-03-01T00:00:00+08:00',
    status: 'active',
    revision: 1,
  })
  return [
    grant('GRANT-U-HQ-Q', 'U-HQ-Q', ['review', 'evidence.listen']),
    grant('GRANT-U-HQ-T', 'U-HQ-T', ['talent.review', 'talent.evidence']),
    grant('GRANT-U-FOUNDER-HQ', 'U-FOUNDER-HQ', ['talent.review', 'talent.evidence']),
  ]
}

export function getSeedOrganization(): SeedOrganization {
  const actors = createActors()
  const { devices, bindings } = createDevicesAndBindings()
  const { employees, assignments } = createEmployeesAndAssignments()
  return {
    stores: createStores(),
    devices,
    deviceBindings: bindings,
    employees,
    employmentAssignments: assignments,
    principals: createPrincipals(actors),
    accessGrants: createAccessGrants(),
  }
}
