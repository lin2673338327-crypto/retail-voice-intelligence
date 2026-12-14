import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DataStateBadge, GapExplainer } from '../../components/common'
import type { Id } from '../../domain'
import {
  loadOpsOverview,
  type OpsAlertView,
  type OpsCaseView,
  type OpsCoverageStoreView,
  type OpsOverviewProjection,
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
  pageId: 'P-OPS',
  title: '哪些店的数据不完整',
  groupLabel: '现场运维',
  spec: 'Spec 05',
  ticket: '工单 13',
  problem:
    '回答“当前范围内哪些门店的采集数据可能不完整”，并明确静音待机不是故障、满盘缺口不可恢复、认领告警不等于恢复。',
  audience:
    '现场运维与总部专项使用技术诊断定位故障；店长与区域经营只看覆盖摘要，不展开采集原始观测。',
  flow: [
    '确认当前身份与可见门店范围。',
    '先看经营覆盖摘要：哪些店数据不完整、哪些只是静音待机。',
    '需要技术细节时切到运维诊断，逐项查看七类独立观测。',
    '对告警先认领再等待新观测；只有晚于故障的新证据才能关闭。',
  ],
  limits: [
    '连续静音帧表示现场无人说话，是待机，不是断流故障。',
    '满盘造成的音频缺口不可恢复，只登记缺口，不伪造录音，也不提供补传按钮。',
    '认领告警只进入“处理中”，不等于恢复，也不能直接关闭。',
    '未观测不等于健康：没有本场景观测的门店不能据此判定正常。',
  ],
  storyRelation:
    'SCN-OPS 提供六类独立故障与三条告警；本页只做运行治理说明，不替代 SCN-S03 的顾客反馈核实与日报业务结论。',
}

const TONE_CLASS: Readonly<Record<string, string>> = {
  usb: 'border-rose-300 bg-rose-50/50',
  silence: 'border-stone-300 bg-stone-50',
  process: 'border-orange-300 bg-orange-50/50',
  offline: 'border-amber-300 bg-amber-50/50',
  disk: 'border-rose-400 bg-rose-100/40',
  partial: 'border-sky-300 bg-sky-50/50',
}

const TONE_HEADLINE: Readonly<Record<string, string>> = {
  silence: 'text-stone-800',
  disk: 'text-rose-900',
  usb: 'text-rose-900',
  process: 'text-orange-900',
  offline: 'text-amber-900',
  partial: 'text-sky-900',
}

function CoverageCard({ store }: { store: OpsCoverageStoreView }) {
  const standby = store.status === 'standby'
  return (
    <article className={opsSubCardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-stone-900">{store.storeName}</p>
        {standby ? (
          <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-700'}>
            {store.statusLabel}
          </span>
        ) : (
          <DataStateBadge
            state="insufficient"
            label={store.statusLabel}
            detail={`缺口 ${store.gapCount}`}
          />
        )}
      </div>
      <p className="mt-2 text-xs leading-5 text-stone-600">{store.note}</p>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-stone-600">
        <div>
          <dt className="text-stone-400">缺口</dt>
          <dd className="font-medium text-stone-800">{store.gapCount}</dd>
        </div>
        <div>
          <dt className="text-stone-400">不可恢复</dt>
          <dd className={store.unrecoverableCount > 0 ? 'font-medium text-rose-800' : 'font-medium text-stone-800'}>
            {store.unrecoverableCount}
          </dd>
        </div>
        <div>
          <dt className="text-stone-400">积压</dt>
          <dd className="font-medium text-stone-800">
            {store.backlogCount === null ? '无' : `${store.backlogCount} 条`}
          </dd>
        </div>
      </dl>
    </article>
  )
}

function ObservationRow({ caseData }: { caseData: OpsCaseView }) {
  return (
    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
      {caseData.observations.map((observation) => (
        <li
          key={observation.key}
          className="rounded-lg border border-stone-200 bg-white/80 px-2.5 py-2 text-[11px] leading-5 text-stone-600"
        >
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="font-medium text-stone-800">{observation.label}</span>
            {observation.badgeState === null ? (
              <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-600'}>
                {observation.stateLabel}
              </span>
            ) : (
              <DataStateBadge
                state={observation.badgeState}
                label={observation.stateLabel}
                detail={observation.stale ? '超过 5 分钟' : undefined}
              />
            )}
          </div>
          <p className="mt-1">
            来源 {observation.sourceLabel}
            {observation.observedAtLabel === null
              ? ' · 尚未取得观测时间'
              : ` · 最后观测 ${observation.observedAtLabel}`}
          </p>
          {observation.valueLabel === null ? null : <p>读数：{observation.valueLabel}</p>}
          {observation.reasonCode === null ? null : (
            <p className="font-mono text-[10px] text-stone-400">{observation.reasonCode}</p>
          )}
        </li>
      ))}
    </ul>
  )
}

function CaseCard({ caseData, businessDate }: { caseData: OpsCaseView; businessDate: string | null }) {
  const standby = !caseData.isFault
  const hasUnrecoverable = caseData.unrecoverableGapCount > 0
  return (
    <article
      data-ops-case={caseData.caseId}
      className={[
        'rounded-xl border p-4',
        TONE_CLASS[caseData.tone] ?? 'border-stone-300 bg-stone-50/50',
      ].join(' ')}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded border border-current/30 bg-white/70 px-1.5 py-0.5 font-mono text-[10px] text-stone-600">
              {caseData.caseId}
            </span>
            <span
              className={
                opsPillClass +
                (standby
                  ? ' border-stone-300 bg-white text-stone-700'
                  : ' border-rose-300 bg-white text-rose-800')
              }
            >
              {caseData.isFault ? '需要处理' : '待机 · 不计故障'}
            </span>
            {hasUnrecoverable ? (
              <span className={opsPillClass + ' border-rose-400 bg-rose-100 text-rose-900'}>
                含不可恢复缺口
              </span>
            ) : null}
            {caseData.observations.some((observation) => observation.stale) ? (
              <DataStateBadge state="stale" label="存在陈旧观测" detail="仅代表最后一次观测" />
            ) : null}
          </div>
          <p className="mt-2 text-xs text-stone-600">
            {caseData.storeName} · <span className="font-mono">{caseData.deviceId}</span> ·{' '}
            {caseData.failureLabel}
          </p>
          <p
            className={[
              'mt-1 text-sm font-semibold leading-6',
              TONE_HEADLINE[caseData.tone] ?? 'text-stone-900',
            ].join(' ')}
          >
            {caseData.headline}
          </p>
        </div>
        <Link
          className={opsButtonClass}
          to={`/ops/devices?storeId=${encodeURIComponent(caseData.storeId)}`}
        >
          查看设备归属
        </Link>
      </div>

      <p className="mt-2 text-sm leading-6 text-stone-700">{caseData.note}</p>
      {standby ? (
        <p className="mt-2 rounded-lg border border-stone-300 bg-white/80 px-3 py-2 text-xs leading-5 text-stone-700">
          静音帧连续到达，说明采集链路仍在工作；连续静音是待机，不是断流。本卡不计入采集故障，也不提供“重试恢复”动作。
        </p>
      ) : null}
      {caseData.failureKind === 'disk_full' ? (
        <p className="mt-2 rounded-lg border border-rose-400 bg-white/80 px-3 py-2 text-xs leading-5 text-rose-900">
          不可恢复：满盘期间的音频缺口无法补回，只登记缺口，不提供重试、补传或伪造录音的按钮。
        </p>
      ) : null}

      <ObservationRow caseData={caseData} />

      <dl className="mt-3 grid gap-2 text-[11px] text-stone-600 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-stone-400">缓存可用</dt>
          <dd className="font-medium text-stone-800">{caseData.cacheFreeLabel ?? '未知'}</dd>
        </div>
        <div>
          <dt className="text-stone-400">音频帧</dt>
          <dd className="font-medium text-stone-800">
            {caseData.frameCount === null ? '未取得' : `${caseData.frameCount} 帧`}
          </dd>
        </div>
        <div>
          <dt className="text-stone-400">最后帧</dt>
          <dd className="font-medium text-stone-800">{caseData.lastFrameAtLabel ?? '无'}</dd>
        </div>
        <div>
          <dt className="text-stone-400">VAD</dt>
          <dd className="font-medium text-stone-800">{caseData.vadLabel}</dd>
        </div>
      </dl>

      <div className="mt-3 grid gap-2 lg:grid-cols-2">
        <div className={opsSubCardClass + ' bg-white/80'}>
          <p className="text-xs font-semibold text-stone-800">缺口登记</p>
          {caseData.gaps.length === 0 ? (
            <p className="mt-1 text-[11px] leading-5 text-stone-600">
              本案例没有登记数据缺口；静音待机不产生缺口。
            </p>
          ) : (
            <ul className="mt-1 space-y-1 text-[11px] leading-5 text-stone-600">
              {caseData.gaps.map((gap) => (
                <li key={gap.gapId}>
                  <span className="font-mono text-[10px] text-stone-400">{gap.gapId}</span>{' '}
                  {gap.domainLabel} / {gap.reasonLabel} ·{' '}
                  <span className={gap.recoverable ? 'text-amber-800' : 'text-rose-800'}>
                    {gap.recoverable ? '可恢复' : '不可恢复'}
                  </span>
                  {gap.backlog ? ' · 计入积压' : ''}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={opsSubCardClass + ' bg-white/80'}>
          <p className="text-xs font-semibold text-stone-800">预期信号与访问路径</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] leading-5 text-stone-600">
            {caseData.expectedSignals.map((signal) => (
              <li key={signal}>{signal}</li>
            ))}
          </ul>
          <p className="mt-1 text-[11px] text-stone-600">
            当前访问路径：{caseData.activeAccessPathLabel ?? '未选择 / 不可用'}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Link className={opsButtonClass} to="/ops/ingest">
          查看资料处理进度
        </Link>
        <Link className={opsButtonClass} to="/ops/inspections">
          查看交接班检查
        </Link>
        {businessDate === null || caseData.isFault === false ? null : (
          <Link
            className={opsButtonClass}
            to={`/events?storeId=${encodeURIComponent(caseData.storeId)}&businessDate=${encodeURIComponent(businessDate)}`}
          >
            查看相关事件
          </Link>
        )}
      </div>
    </article>
  )
}

interface AlertCardProps {
  alert: OpsAlertView
  claimed: boolean
  evidence: boolean
  resolved: boolean
  onClaim: () => void
  onEvidence: () => void
  onResolve: () => void
}

function AlertCard({ alert, claimed, evidence, resolved, onClaim, onEvidence, onResolve }: AlertCardProps) {
  const acknowledged = alert.state === 'acknowledged' || claimed
  const effectiveState = resolved ? 'resolved' : acknowledged ? 'acknowledged' : alert.state
  const canClose = !resolved && acknowledged && (alert.canResolve || evidence)
  const blockedReason = resolved || canClose
    ? null
    : acknowledged
      ? '处理中，但还没有收到晚于故障时间的新观测，不能关闭。'
      : alert.closeBlockedReason
  return (
    <article
      data-ops-alert={alert.alertId}
      className={[
        'rounded-xl border p-4',
        resolved
          ? 'border-emerald-300 bg-emerald-50/50'
          : acknowledged
            ? 'border-amber-300 bg-amber-50/50'
            : 'border-rose-300 bg-rose-50/50',
      ].join(' ')}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] text-stone-500">{alert.alertId}</p>
          <p className="mt-1 text-sm font-semibold text-stone-900">
            {alert.storeName} · {alert.domainLabel}告警
          </p>
          <p className="mt-1 text-xs text-stone-600">
            发生 {alert.occurrences} 次 · 首次 {alert.firstSeenAtLabel ?? '—'} · 最近{' '}
            {alert.lastSeenAtLabel ?? '—'}
          </p>
        </div>
        <span
          className={
            opsPillClass +
            (resolved
              ? ' border-emerald-400 bg-emerald-100 text-emerald-900'
              : acknowledged
                ? ' border-amber-400 bg-amber-100 text-amber-900'
                : ' border-rose-400 bg-rose-100 text-rose-900')
          }
        >
          {resolved ? '已关闭' : acknowledged ? '处理中' : alert.stateLabel}
        </span>
      </div>

      <dl className="mt-2 grid gap-1 text-[11px] leading-5 text-stone-600 sm:grid-cols-2">
        <div>
          <dt className="text-stone-400">当前状态</dt>
          <dd className="font-medium text-stone-800">
            {effectiveState === 'resolved'
              ? '已关闭'
              : effectiveState === 'acknowledged'
                ? '处理中（已认领）'
                : '未处理'}
          </dd>
        </div>
        <div>
          <dt className="text-stone-400">认领人</dt>
          <dd className="font-medium text-stone-800">
            {acknowledged ? alert.acknowledgedByName ?? '本次演示认领' : '未认领'}
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-xs leading-5 text-stone-700">{alert.closingRule}</p>
      {blockedReason === null ? null : (
        <p className="mt-1 text-xs leading-5 text-amber-900">{blockedReason}</p>
      )}
      {evidence && !resolved ? (
        <p className="mt-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] leading-5 text-emerald-900">
          演示模拟：已收到一条晚于故障最后一次出现的新观测，此时才允许关闭。
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        {!acknowledged && !resolved ? (
          <button type="button" className={opsPrimaryButtonClass} onClick={onClaim}>
            认领告警（进入处理中）
          </button>
        ) : null}
        {acknowledged && !resolved && !canClose ? (
          <button type="button" className={opsButtonClass} onClick={onEvidence}>
            模拟收到新观测（演示）
          </button>
        ) : null}
        {acknowledged && !resolved ? (
          <button
            type="button"
            className={opsPrimaryButtonClass}
            disabled={!canClose}
            title={canClose ? '新观测晚于故障最后一次出现，允许关闭' : '还没有晚于故障的新观测'}
            onClick={onResolve}
          >
            关闭告警
          </button>
        ) : null}
        {resolved ? (
          <span className={opsMutedTextClass}>已关闭；如故障再次出现，会以新告警重新进入未处理。</span>
        ) : null}
      </div>
    </article>
  )
}

function StatsRow({ coverage }: { coverage: OpsOverviewProjection['coverage'] }) {
  const items: readonly { readonly label: string; readonly value: number; readonly note: string }[] = [
    { label: '可见门店', value: coverage.scopeStoreCount, note: '当前身份范围' },
    { label: '有采集观测', value: coverage.observedStoreCount, note: '本场景有观测' },
    { label: '数据不完整', value: coverage.affectedStoreCount, note: '含真实故障' },
    { label: '静音待机', value: coverage.standbyStoreCount, note: '不算故障' },
    { label: '未观测', value: coverage.unobservedStoreCount, note: '不等于健康' },
  ]
  return (
    <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((item) => (
        <div key={item.label} className={opsSubCardClass}>
          <p className="text-[11px] text-stone-500">{item.label}</p>
          <p className="mt-1 text-xl font-semibold text-stone-900">{item.value}</p>
          <p className="mt-0.5 text-[10px] text-stone-400">{item.note}</p>
        </div>
      ))}
    </div>
  )
}

function OpsOverviewContent({ data }: { data: OpsOverviewProjection }) {
  const [mode, setMode] = useState<'business' | 'diagnostic' | 'alerts'>('business')
  const [claimedAlerts, setClaimedAlerts] = useState<Record<Id, boolean>>({})
  const [evidenceAlerts, setEvidenceAlerts] = useState<Record<Id, boolean>>({})
  const [resolvedAlerts, setResolvedAlerts] = useState<Record<Id, boolean>>({})
  const { businessDate } = useOpsFilters()
  const effectiveMode = data.canViewDiagnostics ? mode : 'business'
  const diagnostics = data.diagnostics

  return (
    <div className="space-y-6">
      {data.canViewDiagnostics ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="视图模式">
          <button
            type="button"
            aria-pressed={effectiveMode === 'business'}
            className={effectiveMode === 'business' ? opsPrimaryButtonClass : opsButtonClass}
            onClick={() => setMode('business')}
          >
            经营视角 · 覆盖摘要
          </button>
          <button
            type="button"
            aria-pressed={effectiveMode === 'diagnostic'}
            className={effectiveMode === 'diagnostic' ? opsPrimaryButtonClass : opsButtonClass}
            onClick={() => setMode('diagnostic')}
          >
            运维技术诊断
          </button>
          {diagnostics === null ? null : (
            <button
              type="button"
              aria-pressed={effectiveMode === 'alerts'}
              className={effectiveMode === 'alerts' ? opsPrimaryButtonClass : opsButtonClass}
              onClick={() => setMode('alerts')}
            >
              告警处理
            </button>
          )}
        </div>
      ) : null}

      {effectiveMode === 'alerts' ? null : (
        <section className={opsCardClass}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={opsSectionTitleClass}>经营覆盖摘要</h2>
            <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-600'}>
              范围 {data.coverage.scopeStoreCount} 家
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-stone-700">{data.coverage.summary}</p>
          <div className="mt-3">
            <StatsRow coverage={data.coverage} />
          </div>
          <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {data.coverage.stores.map((store) => (
              <CoverageCard key={store.storeId} store={store} />
            ))}
          </div>
          {data.coverage.stores.length === 0 ? (
            <p className="mt-3 rounded-lg border border-dashed border-stone-300 bg-stone-50 px-3 py-2 text-xs leading-5 text-stone-600">
              当前范围内没有可展示的已登记采集缺口；未观测门店仍需以现场检查补齐，不能判为健康。
            </p>
          ) : null}
        </section>
      )}

      {data.diagnosticsGap === null ? null : (
        <GapExplainer gap={data.diagnosticsGap} title="技术诊断缺口说明" />
      )}

      {effectiveMode === 'diagnostic' && diagnostics !== null ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-stone-900">运维技术诊断</h2>
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className={opsPillClass + ' border-orange-300 bg-orange-50 text-orange-900'}>
                陈旧观测 {diagnostics.staleObservationCount}
              </span>
              <span className={opsPillClass + ' border-amber-300 bg-amber-50 text-amber-900'}>
                积压合计 {diagnostics.backlogTotal} 条
              </span>
              <span className={opsPillClass + ' border-sky-300 bg-sky-50 text-sky-900'}>
                可恢复缺口 {diagnostics.recoverableGapCount}
              </span>
              <span className={opsPillClass + ' border-rose-300 bg-rose-50 text-rose-900'}>
                不可恢复缺口 {diagnostics.unrecoverableGapCount}
              </span>
            </div>
          </div>
          <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs leading-5 text-sky-900">
            {diagnostics.silenceNote}
          </p>
          <div className="space-y-3">
            {diagnostics.cases.map((caseData) => (
              <CaseCard
                key={caseData.caseId}
                caseData={caseData}
                businessDate={businessDate}
              />
            ))}
          </div>
        </section>
      ) : null}

      {effectiveMode !== 'business' && diagnostics !== null ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">告警处理</h2>
            <p className="mt-1 text-xs leading-5 text-stone-500">
              认领只进入“处理中”；必须收到晚于故障最后一次出现的新观测，才允许关闭。下方的“模拟新观测”仅用于演示该约束。
            </p>
          </div>
          {diagnostics.alerts.length === 0 ? (
            <p className={opsCardClass + ' text-xs leading-5 text-stone-600'}>
              当前范围内没有登记告警；这不代表其他门店没有故障，未观测门店仍需现场检查。
            </p>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {diagnostics.alerts.map((alert) => {
                const resolved = resolvedAlerts[alert.alertId] === true || alert.state === 'resolved'
                return (
                  <AlertCard
                    key={alert.alertId}
                    alert={alert}
                    claimed={claimedAlerts[alert.alertId] === true}
                    evidence={evidenceAlerts[alert.alertId] === true}
                    resolved={resolved}
                    onClaim={() =>
                      setClaimedAlerts((previous) => ({ ...previous, [alert.alertId]: true }))
                    }
                    onEvidence={() =>
                      setEvidenceAlerts((previous) => ({ ...previous, [alert.alertId]: true }))
                    }
                    onResolve={() =>
                      setResolvedAlerts((previous) => ({ ...previous, [alert.alertId]: true }))
                    }
                  />
                )
              })}
            </div>
          )}
        </section>
      ) : null}

      {effectiveMode === 'diagnostic' && diagnostics !== null ? (
        <section className={opsCardClass}>
          <h2 className={opsSectionTitleClass}>诊断说明</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-stone-700">
            {diagnostics.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
          {data.notes.length === 0 ? null : (
            <ul className="mt-2 list-disc space-y-1 border-t border-stone-200 pl-5 text-xs leading-5 text-stone-500">
              {data.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>下一步</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link className={opsButtonClass} to="/ops/devices">
            设备与人员归属
          </Link>
          <Link className={opsButtonClass} to="/ops/ingest">
            录音资料处理进度
          </Link>
          <Link className={opsButtonClass} to="/ops/inspections">
            交接班检查
          </Link>
        </div>
      </section>
    </div>
  )
}

export function OpsOverviewPage() {
  const { storeId, businessDate } = useOpsFilters()
  const query = useMemo(() => ({ storeId, businessDate }), [storeId, businessDate])
  return (
    <ExplainerPageLayout
      meta={META}
      load={loadOpsOverview}
      query={query}
      filterSlot={<OpsStoreFilter />}
    >
      {(data) => <OpsOverviewContent data={data} />}
    </ExplainerPageLayout>
  )
}

export default OpsOverviewPage
