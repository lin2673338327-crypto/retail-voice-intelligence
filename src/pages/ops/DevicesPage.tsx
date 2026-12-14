import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DataStateBadge, GapExplainer } from '../../components/common'
import {
  loadDevices,
  type DeviceView,
  type DevicesProjection,
  type VoiceprintStageView,
} from '../../service/ops'
import {
  ExplainerPageLayout,
  opsButtonClass,
  opsCardClass,
  opsMutedTextClass,
  opsPillClass,
  opsPrimaryButtonClass,
  opsSectionTitleClass,
  opsSubCardClass,
  OpsStoreFilter,
  useOpsFilters,
  type ExplainerMeta,
} from './ExplainerPageLayout'

const META: ExplainerMeta = {
  pageId: 'P-DEVICES',
  title: '设备与人员归属',
  groupLabel: '现场运维',
  spec: 'Spec 05',
  ticket: '工单 13',
  problem:
    '说明 45 台设备当前归属哪家店、哪个点位、谁负责或谁佩戴，以及绑定变更历史与声纹的持续治理；收银员只看到与本人相关的设备。',
  audience:
    '店长与客服经理核对本店设备；现场运维排查归属；收银员只查看本人前台点位相关设备；总部专项按范围巡检。',
  flow: [
    '确认当前身份与可见范围（全量 / 本店 / 仅本人相关）。',
    '按门店核对设备型号、点位、负责人与佩戴人。',
    '打开绑定历史，区分“当前绑定”和“历史归属”，历史不随当前改写。',
    '查看声纹删除前后对比，理解停用与匹配的边界。',
  ],
  limits: [
    '收银员仅看到前台点位或本人佩戴的设备，不展示其他点位。',
    '历史绑定保留原始门店与时间，不跟随当前归属改写。',
    '休息室不建声纹、包房拒绝固定麦属于规则约束，不是配置问题。',
    '声纹删除后不再参与匹配，但留存与请求仍需按隐私边界处理。',
  ],
  storyRelation:
    'SCN-OPS 的设备状态与 SCN-PRIVACY 的声纹生命周期在本页汇合：设备归属解释“是谁的设备”，声纹对比解释“数据是否还能被用”。',
}

function DeviceCard({ device }: { device: DeviceView }) {
  return (
    <article data-device-id={device.deviceId} className={opsSubCardClass + ' bg-white'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] text-stone-400">{device.deviceId}</p>
          <p className="mt-1 text-sm font-semibold text-stone-900">{device.model}</p>
          <p className="text-[11px] text-stone-500">{device.kindLabel}</p>
        </div>
        <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-600'}>
          {device.locationLabel}
        </span>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] leading-5 text-stone-600">
        <div>
          <dt className="text-stone-400">门店</dt>
          <dd className="font-medium text-stone-800">{device.storeName}</dd>
        </div>
        <div>
          <dt className="text-stone-400">点位</dt>
          <dd className="font-mono text-stone-800">{device.pointId}</dd>
        </div>
        <div>
          <dt className="text-stone-400">负责人</dt>
          <dd className="font-medium text-stone-800">{device.ownerName}</dd>
        </div>
        <div>
          <dt className="text-stone-400">佩戴人</dt>
          <dd className="font-medium text-stone-800">{device.wearerName}</dd>
        </div>
        <div>
          <dt className="text-stone-400">绑定生效</dt>
          <dd className="text-stone-800">{device.bindingEffectiveFromLabel}</dd>
        </div>
        <div>
          <dt className="text-stone-400">序列号</dt>
          <dd className="font-mono text-[10px] text-stone-800">{device.serialNumber}</dd>
        </div>
      </dl>
      <div className="mt-2 flex flex-wrap gap-1">
        <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-600'}>
          {device.supportLabel}
        </span>
        <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-600'}>
          {device.sdkSupportLabel}
        </span>
        {device.accessPathLabels.map((label) => (
          <span key={label} className={opsPillClass + ' border-sky-300 bg-sky-50 text-sky-900'}>
            {label}
          </span>
        ))}
      </div>
    </article>
  )
}

function StagePanel({ stage }: { stage: VoiceprintStageView }) {
  return (
    <div className={opsSubCardClass + ' bg-white'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-stone-900">{stage.statusLabel}</p>
        <span
          className={
            opsPillClass +
            (stage.active
              ? ' border-amber-300 bg-amber-50 text-amber-900'
              : ' border-emerald-300 bg-emerald-50 text-emerald-900')
          }
        >
          {stage.markerLabel}
        </span>
      </div>
      <dl className="mt-2 space-y-1 text-[11px] leading-5 text-stone-600">
        <div>
          <dt className="text-stone-400">授权状态</dt>
          <dd className="text-stone-800">{stage.consentLabel}</dd>
        </div>
        <div>
          <dt className="text-stone-400">匹配能力</dt>
          <dd className={stage.active ? 'font-medium text-amber-900' : 'font-medium text-emerald-900'}>
            {stage.matchingLabel}
          </dd>
        </div>
        <div>
          <dt className="text-stone-400">模板版本 / 样本</dt>
          <dd className="text-stone-800">
            v{stage.templateVersion} · {stage.sampleCount} 段样本
          </dd>
        </div>
      </dl>
    </div>
  )
}

function VoiceprintSection({ data }: { data: DevicesProjection }) {
  const [stage, setStage] = useState<'before' | 'after'>('before')
  if (data.voiceprint === null) {
    return data.voiceprintGap === null ? null : (
      <GapExplainer gap={data.voiceprintGap} title="声纹生命周期缺口说明" />
    )
  }
  const voiceprint = data.voiceprint
  return (
    <section className={opsCardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={opsSectionTitleClass}>声纹持续运营：删除前后对比</h2>
        <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-600'}>
          {voiceprint.employeeId} · {voiceprint.storeName}
        </span>
      </div>
      <p className="mt-2 text-sm leading-6 text-stone-700">{voiceprint.note}</p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="声纹阶段切换">
        <button
          type="button"
          aria-pressed={stage === 'before'}
          className={stage === 'before' ? opsPrimaryButtonClass : opsButtonClass}
          onClick={() => setStage('before')}
        >
          查看删除前
        </button>
        <button
          type="button"
          aria-pressed={stage === 'after'}
          className={stage === 'after' ? opsPrimaryButtonClass : opsButtonClass}
          onClick={() => setStage('after')}
        >
          查看删除后
        </button>
        <span className={opsMutedTextClass}>
          两个阶段都需要显式切换查看，避免把“已停用”误读为“仍可匹配”。
        </span>
      </div>
      <div className="mt-3">
        <StagePanel stage={stage === 'before' ? voiceprint.before : voiceprint.after} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span
          className={
            opsPillClass +
            (voiceprint.qualityPassed
              ? ' border-stone-300 bg-stone-50 text-stone-600'
              : ' border-amber-300 bg-amber-50 text-amber-900')
          }
        >
          {voiceprint.qualityPassed ? '质量校验曾通过' : '质量校验未通过'}
        </span>
        <span className={opsMutedTextClass}>
          {voiceprint.qualityPassed
            ? '质量校验通过不代表仍处于启用状态。'
            : '需重新采集或复检后才能启用。'}
        </span>
        <Link
          className={opsButtonClass}
          to={`/ops/devices?storeId=${encodeURIComponent(voiceprint.storeId)}`}
        >
          在本店范围内继续核对
        </Link>
      </div>
    </section>
  )
}

function DevicesContent({ data }: { data: DevicesProjection }) {
  const stats = useMemo(
    () => [
      { label: '种子设备总数', value: data.totalDeviceCount, note: '13 店 × 通道 + 会议麦' },
      { label: '当前身份可见', value: data.visibleDeviceCount, note: data.viewerScopeLabel },
      { label: '当前绑定数', value: data.bindingCount, note: '均带当前绑定' },
    ],
    [data],
  )
  return (
    <div className="space-y-6">
      <section className={opsCardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={opsSectionTitleClass}>可见范围</h2>
          <span
            className={
              opsPillClass +
              (data.viewerScope === 'self'
                ? ' border-amber-300 bg-amber-50 text-amber-900'
                : ' border-stone-300 bg-stone-50 text-stone-600')
            }
          >
            {data.viewerScopeLabel}
          </span>
        </div>
        {data.viewerScope === 'self' ? (
          <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
            当前为收银员视角：只展示前台点位或你本人佩戴的设备。其他点位的设备不展示，避免越权查看。
          </p>
        ) : null}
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
        <h2 className="text-lg font-semibold text-stone-900">设备与当前归属</h2>
        {data.devices.length === 0 ? (
          <div className={opsCardClass}>
            <DataStateBadge state="insufficient" label="当前范围无可见设备" />
            <p className="mt-2 text-xs leading-5 text-stone-600">
              这不代表种子中不存在设备，只代表当前身份与门店范围下没有可展示的绑定。
            </p>
          </div>
        ) : (
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {data.devices.map((device) => (
              <DeviceCard key={device.deviceId} device={device} />
            ))}
          </div>
        )}
      </section>

      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>绑定变更历史</h2>
        {data.history === null ? (
          data.historyGap === null ? (
            <p className="mt-2 text-xs leading-5 text-stone-600">当前范围没有可展示的绑定历史。</p>
          ) : (
            <div className="mt-3">
              <GapExplainer gap={data.historyGap} title="绑定历史缺口说明" />
            </div>
          )
        ) : (
          <div className="mt-3">
            <p className="text-xs leading-5 text-stone-600">{data.history.note}</p>
            <p className="mt-1 font-mono text-[10px] text-stone-400">
              {data.history.deviceId} · {data.history.deviceLabel}
            </p>
            <ol className="mt-2 space-y-2 border-l border-stone-200 pl-4">
              {data.history.entries.map((entry) => (
                <li key={entry.bindingId} className="relative">
                  <span
                    aria-hidden="true"
                    className={[
                      'absolute -left-[21px] top-2 h-2 w-2 rounded-full ring-2 ring-white',
                      entry.current ? 'bg-stone-900' : 'bg-stone-300',
                    ].join(' ')}
                  />
                  <div className={opsSubCardClass + ' bg-white'}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-stone-900">
                        {entry.storeName} · {entry.locationLabel}
                      </span>
                      {entry.current ? (
                        <span
                          className={opsPillClass + ' border-stone-900 bg-stone-900 text-white'}
                        >
                          当前绑定
                        </span>
                      ) : (
                        <span
                          className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-600'}
                        >
                          历史
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-5 text-stone-600">
                      {entry.effectiveFromLabel} → {entry.effectiveToLabel ?? '至今'} · 佩戴人{' '}
                      {entry.wearerName}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-5 text-stone-500">{entry.reason}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-stone-400">
                      {entry.bindingId} · 点位 {entry.pointId}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <VoiceprintSection data={data} />

      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>规则与约束</h2>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          {data.rules.map((rule) => (
            <div key={rule.key} className={opsSubCardClass}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-stone-900">{rule.label}</p>
                <span
                  className={
                    opsPillClass +
                    (rule.kind === 'constraint'
                      ? ' border-violet-300 bg-violet-50 text-violet-900'
                      : ' border-stone-300 bg-stone-50 text-stone-600')
                  }
                >
                  {rule.kindLabel}
                </span>
              </div>
              <p className="mt-1 text-xs leading-5 text-stone-600">{rule.note}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>说明</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-stone-700">
          {data.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link className={opsButtonClass} to="/ops/ingest">
            查看资料处理进度
          </Link>
          <Link className={opsButtonClass} to="/ops/inspections">
            查看交接班检查
          </Link>
          <Link className={opsButtonClass} to="/ops/overview">
            回到采集覆盖摘要
          </Link>
        </div>
      </section>
    </div>
  )
}

export function DevicesPage() {
  const { storeId, businessDate } = useOpsFilters()
  const query = useMemo(() => ({ storeId, businessDate }), [storeId, businessDate])
  return (
    <ExplainerPageLayout
      meta={META}
      load={loadDevices}
      query={query}
      filterSlot={<OpsStoreFilter />}
    >
      {(data) => <DevicesContent data={data} />}
    </ExplainerPageLayout>
  )
}

export default DevicesPage
