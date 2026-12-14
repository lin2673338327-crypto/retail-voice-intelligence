import type { Capability, Id, Principal, Role, Store } from '../domain'
import { evaluateAccess, type AccessDecision } from './access'
import type { AuthenticatedSession } from './session'

export type NavGroupId = 'business' | 'field' | 'meeting' | 'governance'

export interface NavGroupDefinition {
  readonly id: NavGroupId
  readonly label: string
}

export const NAV_GROUPS: readonly NavGroupDefinition[] = [
  { id: 'business', label: '经营' },
  { id: 'field', label: '门店现场' },
  { id: 'governance', label: '设备与后台' },
]

export interface RouteAccessRule {
  readonly roles?: readonly Role[]
  readonly capabilities?: readonly Capability[]
  readonly talentSensitive?: boolean
}

export interface ShellRouteDefinition {
  readonly path: string
  readonly pageId: string
  readonly title: string
  readonly group: NavGroupId
  readonly spec: string
  readonly ticket: string
  readonly access: RouteAccessRule
}

const MANAGER_ROLES: readonly Role[] = ['founder', 'partner', 'regional_manager', 'store_manager']

const OPERATIONS_ROLES: readonly Role[] = [
  'founder',
  'partner',
  'regional_manager',
  'store_manager',
  'field_ops',
  'hq_reviewer',
]

export const SHELL_ROUTES: readonly ShellRouteDefinition[] = [
  {
    path: '/overview',
    pageId: 'P-HOME',
    title: '今日重点',
    group: 'business',
    spec: 'Spec 01',
    ticket: '工单 08',
    access: { roles: ['founder', 'partner', 'regional_manager'] },
  },
  {
    path: '/ops/overview',
    pageId: 'P-OPS',
    title: '数据采集状况',
    group: 'governance',
    spec: 'Spec 05',
    ticket: '工单 13',
    access: { roles: OPERATIONS_ROLES },
  },
  {
    path: '/ops/devices',
    pageId: 'P-DEVICES',
    title: '设备与人员',
    group: 'governance',
    spec: 'Spec 05',
    ticket: '工单 13',
    access: { roles: ['field_ops', 'hq_reviewer', 'cashier', 'customer_manager'] },
  },
  {
    path: '/ops/inspections',
    pageId: 'P-SOP',
    title: '交接班检查',
    group: 'governance',
    spec: 'Spec 05',
    ticket: '工单 13',
    access: { roles: ['store_manager', 'customer_manager', 'field_ops', 'cashier'] },
  },
  {
    path: '/ops/ingest',
    pageId: 'P-INGEST',
    title: '录音处理进度',
    group: 'governance',
    spec: 'Spec 05',
    ticket: '工单 13',
    access: { roles: ['field_ops', 'hq_reviewer'] },
  },
  {
    path: '/evidence',
    pageId: 'P-EVIDENCE',
    title: '记录与依据',
    group: 'field',
    spec: 'Spec 02',
    ticket: '工单 09',
    access: { roles: MANAGER_ROLES, capabilities: ['review', 'evidence.listen'] },
  },
  {
    path: '/events',
    pageId: 'P-EVENTS',
    title: '顾客反馈',
    group: 'field',
    spec: 'Spec 02',
    ticket: '工单 09',
    access: { roles: MANAGER_ROLES, capabilities: ['review'] },
  },
  {
    path: '/lounge',
    pageId: 'P-LOUNGE',
    title: '员工共性议题',
    group: 'field',
    spec: 'Spec 05',
    ticket: '工单 14',
    access: { roles: MANAGER_ROLES, capabilities: ['review'] },
  },
  {
    path: '/reports/daily',
    pageId: 'P-DAY',
    title: '店长日报',
    group: 'business',
    spec: 'Spec 06',
    ticket: '工单 17',
    access: { roles: ['store_manager'], capabilities: ['report.edit'] },
  },
  {
    path: '/meetings',
    pageId: 'P-MEETINGS',
    title: '门店会议',
    group: 'field',
    spec: 'Spec 03',
    ticket: '工单 10',
    access: { roles: MANAGER_ROLES, capabilities: ['review'] },
  },
  {
    path: '/talent',
    pageId: 'P-TALENT',
    title: '人才复核',
    group: 'field',
    spec: 'Spec 03',
    ticket: '工单 11',
    access: { capabilities: ['talent.review'], talentSensitive: true },
  },
  {
    path: '/knowledge',
    pageId: 'P-KNOWLEDGE',
    title: '方法与知识',
    group: 'governance',
    spec: 'Spec 05',
    ticket: '工单 15',
    access: { roles: ['knowledge_ops'], capabilities: ['knowledge.write', 'knowledge.review'] },
  },
  {
    path: '/director',
    pageId: 'P-DIRECTOR',
    title: '经营问答（独立董事）',
    group: 'business',
    spec: 'Spec 04',
    ticket: '工单 12',
    access: { capabilities: ['director.ask'] },
  },
  {
    path: '/governance',
    pageId: 'P-GOVERNANCE',
    title: '权限与记录',
    group: 'governance',
    spec: 'Spec 05',
    ticket: '工单 14',
    access: {
      roles: [
        'sys_admin',
        'scope_approver',
        'rules_reviewer',
        'hrd',
        'downstream_service',
        'report_adapter',
      ],
      capabilities: ['scope.grant', 'values.publish', 'audit.read'],
    },
  },
]

export function findShellRoute(path: string): ShellRouteDefinition | undefined {
  return SHELL_ROUTES.find((route) => route.path === path)
}

export function routePathForPageId(pageId: string): string {
  return SHELL_ROUTES.find((route) => route.pageId === pageId)?.path ?? '/overview'
}

export function evaluateRouteAccess(
  session: AuthenticatedSession,
  route: ShellRouteDefinition,
): AccessDecision {
  const rule = route.access
  if (rule.talentSensitive === true && session.hrHardDeny) {
    return { allowed: false, code: 'FORBIDDEN', reason: 'hr-hard-deny' }
  }
  const roleAllowed =
    rule.roles !== undefined && rule.roles.some((role) => session.roles.includes(role))
  const capabilityAllowed =
    rule.capabilities !== undefined &&
    rule.capabilities.some((capability) => evaluateAccess(session, { capability }).allowed)
  if (roleAllowed || capabilityAllowed) {
    return { allowed: true }
  }
  return { allowed: false, code: 'FORBIDDEN', reason: 'capability-missing' }
}

export interface NavigationItem {
  readonly path: string
  readonly pageId: string
  readonly title: string
  readonly group: NavGroupId
  readonly spec: string
  readonly ticket: string
}

export interface NavigationGroup {
  readonly id: NavGroupId
  readonly label: string
  readonly items: NavigationItem[]
}

export function projectNavigation(session: AuthenticatedSession): NavigationGroup[] {
  return NAV_GROUPS.map((group) => ({
    id: group.id,
    label: group.label,
    items: SHELL_ROUTES.filter(
      (route) => route.group === group.id && evaluateRouteAccess(session, route).allowed,
    ).map((route) => ({
      path: route.path,
      pageId: route.pageId,
      title: route.title,
      group: route.group,
      spec: route.spec,
      ticket: route.ticket,
    })),
  }))
}

export function roleDefaultLanding(session: AuthenticatedSession): string {
  const roles = session.roles
  const capabilities = session.capabilities
  if (roles.includes('hr') || roles.includes('hrd')) return '/governance'
  if (roles.includes('sys_admin')) return '/governance'
  if (roles.includes('field_ops')) return '/ops/overview'
  if (roles.includes('knowledge_ops')) return '/knowledge'
  if (roles.includes('cashier')) return '/ops/devices'
  if (roles.includes('customer_manager')) return '/ops/inspections'
  if (roles.includes('store_manager')) return '/reports/daily'
  if (roles.includes('founder') || roles.includes('partner') || roles.includes('regional_manager')) {
    return '/overview'
  }
  if (capabilities.includes('talent.review')) return '/talent'
  if (capabilities.includes('review')) return '/evidence'
  if (capabilities.includes('director.ask')) return '/director'
  return '/governance'
}

export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  founder: '老板',
  partner: '合伙人',
  store_manager: '店长',
  customer_manager: '客服经理',
  cashier: '收银员',
  regional_manager: '区域经营',
  hq_reviewer: '总部专项',
  hr: 'HR',
  hrd: 'HRD',
  field_ops: '现场运维',
  knowledge_ops: '知识运营',
  sys_admin: '系统管理员',
  scope_approver: '授权审批人',
  rules_reviewer: '规则审核',
  downstream_service: '下游服务',
  report_adapter: '日报适配',
}

interface IdentityGroupSeed {
  readonly id: string
  readonly label: string
  readonly roles: readonly Role[]
}

const IDENTITY_GROUP_SEEDS: readonly IdentityGroupSeed[] = [
  { id: 'leadership', label: '老板与合伙', roles: ['founder', 'partner'] },
  { id: 'composite', label: '复合身份', roles: [] },
  { id: 'store_manager', label: '店长', roles: ['store_manager'] },
  { id: 'store_staff', label: '门店岗位', roles: ['customer_manager', 'cashier'] },
  { id: 'regional', label: '区域经营', roles: ['regional_manager'] },
  { id: 'hq', label: '总部专项', roles: ['hq_reviewer'] },
  { id: 'hr', label: 'HR', roles: ['hr', 'hrd'] },
  { id: 'ops', label: '现场运维', roles: ['field_ops'] },
  { id: 'knowledge', label: '知识运营', roles: ['knowledge_ops'] },
  { id: 'admin', label: '系统管理', roles: ['sys_admin'] },
  { id: 'approval', label: '授权审批', roles: ['scope_approver'] },
  { id: 'rules', label: '规则审核', roles: ['rules_reviewer'] },
  { id: 'service', label: '服务协作', roles: ['downstream_service', 'report_adapter'] },
]

function identityGroupFor(principal: Principal): IdentityGroupSeed {
  if (principal.roles.length > 1) {
    return (
      IDENTITY_GROUP_SEEDS.find((group) => group.id === 'composite') ?? IDENTITY_GROUP_SEEDS[0]
    )
  }
  const match = IDENTITY_GROUP_SEEDS.find(
    (group) => group.roles.length > 0 && group.roles.some((role) => principal.roles.includes(role)),
  )
  return match ?? { id: 'other', label: '其他服务身份', roles: [] }
}

export interface IdentityOption {
  readonly userId: Id
  readonly displayName: string
  readonly roles: readonly Role[]
  readonly capabilities: readonly Capability[]
  readonly grantIds: readonly Id[]
  readonly groupId: string
  readonly groupLabel: string
}

export interface IdentityGroup {
  readonly id: string
  readonly label: string
  readonly options: readonly IdentityOption[]
}

export function groupIdentities(principals: readonly Principal[]): IdentityGroup[] {
  const buckets = new Map<string, IdentityOption[]>()
  for (const principal of principals) {
    const group = identityGroupFor(principal)
    const options = buckets.get(group.id) ?? []
    options.push({
      userId: principal.userId,
      displayName: principal.displayName,
      roles: principal.roles,
      capabilities: principal.capabilities,
      grantIds: principal.grantIds,
      groupId: group.id,
      groupLabel: group.label,
    })
    buckets.set(group.id, options)
  }

  const groups: IdentityGroup[] = []
  for (const seed of IDENTITY_GROUP_SEEDS) {
    const options = buckets.get(seed.id)
    if (options === undefined || options.length === 0) continue
    groups.push({
      id: seed.id,
      label: seed.label,
      options: [...options].sort((a, b) =>
        a.displayName.localeCompare(b.displayName, 'zh-Hans-CN'),
      ),
    })
  }
  const otherOptions = buckets.get('other')
  if (otherOptions !== undefined && otherOptions.length > 0) {
    groups.push({ id: 'other', label: '其他服务身份', options: otherOptions })
  }
  return groups
}

export function describeStoreScope(principal: Principal, stores: readonly Store[]): string {
  if (principal.storeIds.length === 0) return '无门店范围'
  if (stores.length > 0 && principal.storeIds.length >= stores.length) {
    return `全部 ${stores.length} 家门店`
  }
  const names = principal.storeIds.map(
    (storeId) =>
      stores.find((store) => store.storeId === storeId)?.name.replace('合成·', '') ?? storeId,
  )
  if (names.length <= 2) return names.join('、')
  return `${names.slice(0, 2).join('、')} 等 ${names.length} 家`
}
