import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DataStateBadge, PrototypeTag } from '../../components/common'
import {
  loadGovernance,
  type GovernanceDemoView,
  type GovernanceMatrixRow,
  type GovernanceProjection,
} from '../../service/ops'
import { useCurrentSession } from '../../stores/useDemoStore'
import {
  ExplainerPageLayout,
  opsButtonClass,
  opsCardClass,
  opsMutedTextClass,
  opsPillClass,
  opsPrimaryButtonClass,
  opsSectionTitleClass,
  opsSubCardClass,
  type ExplainerMeta,
} from './ExplainerPageLayout'

const META: ExplainerMeta = {
  pageId: 'P-GOVERNANCE',
  title: '权限与协作记录',
  groupLabel: '治理与协作',
  spec: 'Spec 05',
  ticket: '工单 14',
  problem:
    '管理员在此核对角色能力矩阵、授权有效期、拒绝演示、审计样本、留存与撤回链；页面只展示授权元数据，不泄露任何业务正文。',
  audience:
    '系统管理员、授权审批人、规则审核、HRD、下游服务与日报适配；管理员落点在本页，业务对象入口按左侧导航的权限逐个进入。',
  flow: [
    '先看权限矩阵：角色、能力、门店范围与有效期共同决定是否允许。',
    '运行拒绝演示：越店统一按不存在、过期与撤销立即失效、禁止自授。',
    '查看审计样本，确认只记录对象、动作、结果与版本。',
    '核对留存期、撤回链与三条协作方向，明确没有对外 API 契约。',
  ],
  limits: [
    '路由可见不等于能力授予；矩阵按能力而非页面判断。',
    '越店统一按不存在处理，不泄露对象存在性。',
    'HR／HRD 在敏感能力上为硬拒绝，复合角色也不能绕过。',
    '审计不记录正文、凭据与音频；音频、人才、逐字稿导出本期关闭。',
  ],
  storyRelation:
    '本页把 SCN-PERMISSION 的授权矩阵与 SCN-PRIVACY 的留存、撤回、法律保全汇合；它解释其他业务页为何可见或不可见，但不承载任何业务结论。',
}

const CAP_BADGE_ALLOWED = 'border-emerald-300 bg-emerald-50 text-emerald-900'
const CAP_BADGE_DENIED = 'border-stone-300 bg-stone-100 text-stone-500'

function MatrixRowView({ row }: { row: GovernanceMatrixRow }) {
  return (
    <tr data-governance-row={row.rowId} className={row.isHr ? 'bg-rose-50/60' : undefined}>
      <th scope="row" className="min-w-48 border-b border-stone-200 px-2 py-2 text-left align-top">
        <p className="text-xs font-semibold text-stone-900">{row.principalName}</p>
        <p className="mt-0.5 text-[10px] text-stone-500">{row.roleLabel}</p>
        <p className="mt-0.5 text-[10px] text-stone-500">
          范围：{row.scopeLabel} · 有效期：{row.validityLabel}
        </p>
        {row.isHr ? (
          <span className={opsPillClass + ' mt-1 border-rose-300 bg-rose-100 text-rose-900'}>
            HR 硬拒绝
          </span>
        ) : null}
      </th>
      {row.cells.map((cell) => (
        <td
          key={cell.capability}
          className="border-b border-stone-200 px-2 py-2 text-center align-top"
        >
          <span className={opsPillClass + ' ' + (cell.allowed ? CAP_BADGE_ALLOWED : CAP_BADGE_DENIED)}>
            <span aria-hidden="true">{cell.allowed ? '✓' : '⊘'}</span>
            <span className="sr-only">
              {row.principalName} {cell.label} {cell.allowed ? '允许' : '拒绝'}
            </span>
          </span>
        </td>
      ))}
    </tr>
  )
}

function MatrixSection({ data }: { data: GovernanceProjection }) {
  return (
    <section className={opsCardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={opsSectionTitleClass}>权限矩阵</h2>
        <div className="flex flex-wrap items-center gap-2">
          <DataStateBadge
            state={data.matrix.hrSensitiveDeny ? 'zero' : 'insufficient'}
            label={data.matrix.hrSensitiveDeny ? 'HR 敏感能力全部拒绝' : 'HR 行存在允许项'}
            detail="硬拒绝优先"
          />
          <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-600'}>
            {data.matrix.rows.length} 个演示身份 × {data.matrix.columns.length} 项能力
          </span>
        </div>
      </div>
      <p className="mt-2 text-xs leading-5 text-stone-600">{data.matrix.note}</p>
      <div className="mt-3 overflow-x-auto rounded-lg border border-stone-200">
        <table className="w-full min-w-[980px] border-collapse text-left text-xs">
          <caption className="sr-only">角色能力矩阵：行头包含门店范围与授权有效期</caption>
          <thead>
            <tr className="bg-stone-100 text-[11px] text-stone-600">
              <th scope="col" className="border-b border-stone-200 px-2 py-2 text-left">
                身份 / 角色 / 范围 / 有效期
              </th>
              {data.matrix.columns.map((column) => (
                <th
                  key={column.capability}
                  scope="col"
                  className="border-b border-stone-200 px-2 py-2 text-center font-medium"
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.matrix.rows.map((row) => (
              <MatrixRowView key={row.rowId} row={row} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function DemoResult({ demo }: { demo: GovernanceDemoView }) {
  return (
    <div
      data-governance-demo={demo.id}
      className={[
        'rounded-lg border p-3',
        demo.allowed
          ? 'border-emerald-300 bg-emerald-50/60'
          : 'border-rose-300 bg-rose-50/60',
      ].join(' ')}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-stone-900">{demo.label}</p>
        <span
          className={
            opsPillClass +
            (demo.allowed
              ? ' border-emerald-400 bg-emerald-100 text-emerald-900'
              : ' border-rose-400 bg-rose-100 text-rose-900')
          }
        >
          判定：{demo.decisionLabel}
        </span>
      </div>
      <p className="mt-1 text-xs leading-5 text-stone-700">{demo.description}</p>
      <dl className="mt-2 grid gap-x-3 gap-y-1 text-[11px] leading-5 text-stone-600 sm:grid-cols-2">
        <div>执行身份：{demo.actorName}（{demo.roleLabel}）</div>
        <div>能力：{demo.capabilityLabel}</div>
        <div>门店：{demo.storeLabel}</div>
        <div>预期：{demo.expectedLabel}</div>
        <div>实际：{demo.decisionLabel}</div>
        <div>错误码：{demo.errorCode ?? '无'}</div>
      </dl>
      <p className="mt-1 text-[11px] leading-5 text-stone-700">原因：{demo.reason}</p>
      <div className="mt-2 rounded border border-stone-200 bg-white p-2">
        <p className="text-[11px] font-semibold text-stone-800">审计记录（仅元数据）</p>
        <dl className="mt-1 grid gap-x-3 gap-y-0.5 text-[10px] leading-5 text-stone-600 sm:grid-cols-2">
          <div className="font-mono">{demo.audit.auditId}</div>
          <div>对象：{demo.audit.object}</div>
          <div>动作：{demo.audit.action}</div>
          <div>结果：{demo.audit.resultLabel}</div>
          <div>版本：{demo.audit.beforeVersion} → {demo.audit.afterVersion}</div>
          <div>
            <span
              className={
                demo.matchesSeed
                  ? 'text-emerald-800'
                  : 'text-rose-800'
              }
            >
              {demo.matchesSeed ? '与种子预期一致' : '与种子预期不一致'}
            </span>
          </div>
        </dl>
      </div>
      <p className="mt-1 text-[11px] leading-5 text-stone-500">{demo.note}</p>
    </div>
  )
}

function DemoSection({ data }: { data: GovernanceProjection }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected =
    data.demos.find((demo) => demo.id === selectedId) ?? data.demos[0] ?? null
  return (
    <section className={opsCardClass}>
      <h2 className={opsSectionTitleClass}>拒绝演示</h2>
      <p className="mt-1 text-xs leading-5 text-stone-600">
        四个预置案例：越店、授权过期、授权撤销、自授能力。点击查看判定与审计元数据；按钮本身不修改任何权限。
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {data.demos.map((demo) => (
          <button
            key={demo.id}
            type="button"
            aria-pressed={selected?.id === demo.id}
            className={selected?.id === demo.id ? opsPrimaryButtonClass : opsButtonClass}
            onClick={() => setSelectedId(demo.id)}
          >
            {demo.label}
          </button>
        ))}
      </div>
      <div className="mt-3">
        {selected === null ? (
          <p className="text-xs leading-5 text-stone-600">当前没有可演示的授权案例。</p>
        ) : (
          <DemoResult demo={selected} />
        )}
      </div>
    </section>
  )
}

function AuditSection({ data }: { data: GovernanceProjection }) {
  return (
    <section className={opsCardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={opsSectionTitleClass}>审计样本</h2>
        <span className={opsPillClass + ' border-violet-300 bg-violet-50 text-violet-900'}>
          仅元数据
        </span>
      </div>
      <p className="mt-1 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs leading-5 text-violet-900">
        {data.auditBoundary}
      </p>
      <ul className="mt-2 space-y-1">
        {data.audits.map((audit) => (
          <li
            key={audit.auditId}
            className="grid gap-x-3 gap-y-0.5 rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-[11px] leading-5 text-stone-600 sm:grid-cols-4"
          >
            <span className="font-mono text-[10px] text-stone-400">{audit.auditId}</span>
            <span>对象：{audit.object}</span>
            <span>动作：{audit.action}</span>
            <span>
              结果：
              <span className={audit.result === 'allowed' ? 'text-emerald-800' : 'text-rose-800'}>
                {audit.resultLabel}
              </span>{' '}
              · {audit.beforeVersion} → {audit.afterVersion}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] leading-5 text-stone-500">
        审计样本不含正文、凭据与音频；列表只用于核对记录边界，不是业务内容导出。
      </p>
    </section>
  )
}

function RetentionSection({ data }: { data: GovernanceProjection }) {
  return (
    <section className="grid gap-3 lg:grid-cols-2">
      <div className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>留存期</h2>
        <ul className="mt-2 space-y-2">
          {data.retention.map((line) => (
            <li key={line.key} className={opsSubCardClass}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-stone-900">{line.label}</p>
                <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-700'}>
                  {line.windowLabel}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-5 text-stone-600">{line.basis}</p>
              <p className="mt-0.5 text-[11px] leading-5 text-stone-500">{line.checkpoint}</p>
            </li>
          ))}
        </ul>
        <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-amber-900">
              {data.legalHold.label} · {data.legalHold.state}
            </p>
            <DataStateBadge state="unknown" label="待生产核验" detail="不做真实删除或保全" />
          </div>
          <p className="mt-1 text-[11px] leading-5 text-amber-900">{data.legalHold.note}</p>
        </div>
      </div>

      <div className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>撤回链</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-6 text-stone-700">
          {data.withdrawalChain.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-stone-900">三条协作方向</h3>
          <PrototypeTag kind="unexpanded" />
        </div>
        <div className="mt-2 space-y-2">
          {data.sandbox.map((direction) => (
            <div key={direction.key} className={opsSubCardClass}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-stone-900">{direction.label}</p>
                <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-600'}>
                  {direction.directionLabel}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-5 text-stone-600">
                负责：{direction.owner} · 能力：{direction.capabilityLabel}
              </p>
              <p className="mt-0.5 text-[11px] leading-5 text-stone-500">{direction.note}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-xs leading-5 text-stone-700">
          {data.noApiContract}
        </p>
      </div>
    </section>
  )
}

function ExportSection({ data }: { data: GovernanceProjection }) {
  return (
    <section className={opsCardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={opsSectionTitleClass}>导出边界</h2>
        <PrototypeTag kind="unexpanded" />
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {data.exportRules.map((rule) => (
          <div key={rule.key} className={opsSubCardClass}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-stone-900">{rule.label}</p>
              <span
                className={
                  opsPillClass +
                  (rule.available
                    ? ' border-emerald-300 bg-emerald-50 text-emerald-900'
                    : ' border-stone-300 bg-stone-100 text-stone-500')
                }
              >
                {rule.available ? '可用' : '本期关闭'}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-5 text-stone-600">{rule.note}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-5 text-stone-500">
        关闭项不放置可点击的导出按钮，避免暗示未实现的能力可用。
      </p>
    </section>
  )
}

interface NextLink {
  readonly to: string
  readonly label: string
}

function NextSteps() {
  const session = useCurrentSession()
  const links = useMemo<NextLink[]>(() => {
    if (session === null) return []
    const result: NextLink[] = []
    const roles = session.roles
    const capabilities = session.capabilities
    if (capabilities.includes('talent.review')) result.push({ to: '/talent', label: '人才专项复核' })
    if (capabilities.includes('evidence.listen')) result.push({ to: '/evidence', label: '查看记录与依据' })
    if (capabilities.includes('director.ask')) result.push({ to: '/director', label: '向独立董事提问' })
    if (roles.includes('store_manager')) result.push({ to: '/reports/daily', label: '店长日报' })
    if (roles.includes('field_ops')) result.push({ to: '/ops/overview', label: '采集覆盖摘要' })
    if (roles.includes('cashier')) result.push({ to: '/ops/devices', label: '设备与人员归属' })
    if (roles.includes('knowledge_ops')) result.push({ to: '/knowledge', label: '知识库共享边界' })
    return result
  }, [session])
  return (
    <section className={opsCardClass}>
      <h2 className={opsSectionTitleClass}>按权限进入业务对象</h2>
      {links.length === 0 ? (
        <p className="mt-2 text-xs leading-5 text-stone-600">
          当前身份没有可进入的业务对象入口；请先在权限矩阵中确认所需能力与门店范围。
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {links.map((link) => (
            <Link key={link.to} className={opsButtonClass} to={link.to}>
              {link.label}
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}

function GovernanceContent({ data }: { data: GovernanceProjection }) {
  return (
    <div className="space-y-6">
      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>页面边界</h2>
        <p className="mt-2 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm leading-6 text-stone-700">
          本页只展示授权、审计与边界元数据，不展示任何业务正文。需要查看具体业务对象时，请按左侧导航的权限逐个进入。
        </p>
      </section>
      <MatrixSection data={data} />
      <DemoSection data={data} />
      <AuditSection data={data} />
      <RetentionSection data={data} />
      <ExportSection data={data} />
      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>说明</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-stone-700">
          {data.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
        <p className={opsMutedTextClass + ' mt-2'}>
          管理员落点在本页；业务对象入口按左侧导航的权限逐个进入。
        </p>
      </section>
      <NextSteps />
    </div>
  )
}

export function GovernancePage() {
  const query = useMemo(() => ({ storeId: null, businessDate: null }), [])
  return (
    <ExplainerPageLayout meta={META} load={loadGovernance} query={query}>
      {(data) => <GovernanceContent data={data} />}
    </ExplainerPageLayout>
  )
}

export default GovernancePage
