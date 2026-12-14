import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { DataStateBadge } from '../../components/common'
import {
  loadSop,
  type SopInspectionView,
  type SopProjection,
} from '../../service/ops'
import {
  ExplainerPageLayout,
  opsButtonClass,
  opsCardClass,
  opsMutedTextClass,
  opsPillClass,
  opsSectionTitleClass,
  opsSubCardClass,
  OpsStoreFilter,
  useOpsFilters,
  type ExplainerMeta,
} from './ExplainerPageLayout'

const META: ExplainerMeta = {
  pageId: 'P-SOP',
  title: '交接班检查',
  groupLabel: '现场运维',
  spec: 'Spec 05',
  ticket: '工单 13',
  problem:
    '交接班时由人工核对电源、USB、采集指示灯与同步文件；看不到文件时只记“同步未知”，不能据此断言“未录”。',
  audience:
    '店长、客服经理、收银员与现场运维在交接班时提交检查记录；总部可据此判断现场是否完成人工核验。',
  flow: [
    '按模板逐项检查电源、USB 接线、采集指示灯与同步文件。',
    '明确填写检查人、提交时间与人工来源三个字段。',
    '看不到同步文件时，只选择“同步未知”，不要写成“未录”。',
    '提交后由店长或现场运维复核缺口与后续处理。',
  ],
  limits: [
    '检查记录来自人工提交，不是自动遥测。',
    '同步未知不等于未录；两者不能互相替代。',
    '本页只展示最近 6 条记录，其余记录需按门店与日期另行查询。',
    '人工检查不能替代采集故障诊断，设备与进程状态仍需在运维诊断中确认。',
  ],
  storyRelation:
    'SCN-OPS 的采集缺口由本页的交接班人工检查补充现场信息；检查结果不改变 SCN-S03 的业务结论，也不伪造缺失录音。',
}

function CheckIcon({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={[
        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px]',
        checked
          ? 'border-stone-900 bg-stone-900 text-white'
          : 'border-stone-300 bg-white text-stone-400',
      ].join(' ')}
    >
      {checked ? '✓' : '·'}
    </span>
  )
}

function InspectionCard({ record }: { record: SopInspectionView }) {
  return (
    <article data-sop-inspection={record.inspectionId} className={opsCardClass}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] text-stone-400">{record.inspectionId}</p>
          <p className="mt-1 text-sm font-semibold text-stone-900">
            {record.storeName} · {record.businessDate}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500">
            {record.inspectorName} · 提交于 {record.submittedAtLabel}
          </p>
        </div>
        <DataStateBadge
          state={record.sync.state}
          label={record.sync.label}
          detail="不等于未录"
        />
      </div>

      <dl className="mt-2 grid gap-2 text-[11px] leading-5 text-stone-600 sm:grid-cols-3">
        <div className={opsSubCardClass + ' bg-white'}>
          <dt className="text-stone-400">检查人</dt>
          <dd className="font-medium text-stone-800">{record.inspectorName}</dd>
        </div>
        <div className={opsSubCardClass + ' bg-white'}>
          <dt className="text-stone-400">提交时间</dt>
          <dd className="font-medium text-stone-800">{record.submittedAtLabel}</dd>
        </div>
        <div className={opsSubCardClass + ' bg-white'}>
          <dt className="text-stone-400">人工来源</dt>
          <dd className="font-medium text-stone-800">{record.sourceLabel}</dd>
        </div>
      </dl>

      <ul className="mt-3 space-y-1.5">
        {record.items.map((item) => (
          <li key={item.key} className="flex items-start gap-2 text-xs leading-5 text-stone-700">
            <CheckIcon checked={item.checked} />
            <span>
              <span className="font-medium text-stone-800">{item.label}</span>
              {item.note === null ? null : (
                <span className="block text-[11px] text-stone-500">{item.note}</span>
              )}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span
          className={
            opsPillClass +
            (record.powerChecked
              ? ' border-emerald-300 bg-emerald-50 text-emerald-900'
              : ' border-rose-300 bg-rose-50 text-rose-900')
          }
        >
          电源 {record.powerChecked ? '已检查' : '未检查'}
        </span>
        <span
          className={
            opsPillClass +
            (record.usbChecked
              ? ' border-emerald-300 bg-emerald-50 text-emerald-900'
              : ' border-rose-300 bg-rose-50 text-rose-900')
          }
        >
          USB {record.usbChecked ? '已检查' : '未检查'}
        </span>
        <span className={opsPillClass + ' border-violet-300 bg-violet-50 text-violet-900'}>
          同步文件：未知
        </span>
        <span className={opsMutedTextClass}>{record.sync.note}</span>
      </div>
    </article>
  )
}

function SopContent({ data }: { data: SopProjection }) {
  const stats = useMemo(
    () => [
      { label: '本场景记录', value: data.totalRecordCount, note: '人工提交' },
      { label: '本页展示', value: data.records.length, note: '最多 6 条' },
      { label: '未展开', value: data.truncatedCount, note: '需按条件另查' },
    ],
    [data],
  )
  return (
    <div className="space-y-6">
      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>检查模板与提交字段</h2>
        <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-4">
          {data.template.map((item) => (
            <div key={item.key} className={opsSubCardClass}>
              <p className="text-sm font-medium text-stone-900">{item.label}</p>
              <p className="mt-1 text-[11px] leading-5 text-stone-600">{item.hint}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-stone-700">必填提交字段</span>
          {data.submissionFields.map((field) => (
            <span key={field} className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-700'}>
              {field}
            </span>
          ))}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {stats.map((stat) => (
            <div key={stat.label} className={opsSubCardClass}>
              <p className="text-[11px] text-stone-500">{stat.label}</p>
              <p className="mt-1 text-xl font-semibold text-stone-900">{stat.value}</p>
              <p className="mt-0.5 text-[10px] text-stone-400">{stat.note}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-stone-900">交接班检查记录</h2>
        {data.records.length === 0 ? (
          <div className={opsCardClass}>
            <DataStateBadge state="unknown" label="当前范围暂无检查记录" />
            <p className="mt-2 text-xs leading-5 text-stone-600">
              暂无记录不等于已完成检查；请现场按模板提交，或切换门店范围查看。
            </p>
          </div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {data.records.map((record) => (
              <InspectionCard key={record.inspectionId} record={record} />
            ))}
          </div>
        )}
        {data.truncatedCount > 0 ? (
          <p className="rounded-lg border border-dashed border-stone-300 bg-stone-50 px-3 py-2 text-xs leading-5 text-stone-600">
            本页只展开最近 {data.records.length} 条，另有 {data.truncatedCount} 条记录未展开；不是没有记录，需按门店与日期另行查询。
          </p>
        ) : null}
      </section>

      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>边界说明</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-stone-700">
          {data.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link className={opsButtonClass} to="/ops/ingest">
            查看资料处理进度
          </Link>
          <Link className={opsButtonClass} to="/ops/devices">
            查看设备归属
          </Link>
          <Link className={opsButtonClass} to="/ops/overview">
            回到采集覆盖摘要
          </Link>
        </div>
      </section>
    </div>
  )
}

export function SopPage() {
  const { storeId, businessDate } = useOpsFilters()
  const query = useMemo(() => ({ storeId, businessDate }), [storeId, businessDate])
  return (
    <ExplainerPageLayout
      meta={META}
      load={loadSop}
      query={query}
      filterSlot={<OpsStoreFilter />}
    >
      {(data) => <SopContent data={data} />}
    </ExplainerPageLayout>
  )
}

export default SopPage
