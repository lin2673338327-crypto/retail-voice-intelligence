import { Link } from 'react-router-dom'
import { DataStateBadge, type DataState } from '../../components/common'
import type {
  HomeAttentionCard as HomeAttentionCardModel,
  HomeAttentionCardId,
  HomeAttentionDataState,
} from '../../service/home'

const CARD_KICKERS: Record<HomeAttentionCardId, string> = {
  'customer-feedback': '顾客反馈',
  meeting: '门店会议',
  director: '经营建议',
  coverage: '数据采集',
}

const BADGE_STATES: Record<Exclude<HomeAttentionDataState, 'complete'>, DataState> = {
  insufficient: 'insufficient',
  zero: 'zero',
  unknown: 'unknown',
  stale: 'stale',
  failed: 'failed',
}

function formatStoreNames(names: readonly string[]): string {
  if (names.length <= 3) return names.join('、')
  return `${names.slice(0, 3).join('、')} 等 ${names.length} 家`
}

/** 关注卡：一句话问题是视觉主角；资料状态用色条提示轻重；唯一主按钮「去处理」。 */
export function AttentionCard({ card }: { card: HomeAttentionCardModel }) {
  const incomplete = card.completeness.state !== 'complete'
  return (
    <Link
      data-topic={card.id}
      to={card.href}
      className={[
        'group flex flex-col rounded-2xl border-l-4 border-y border-r bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500',
        incomplete ? 'border-l-amber-500 border-stone-200' : 'border-l-emerald-500 border-stone-200',
      ].join(' ')}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-stone-500">{CARD_KICKERS[card.id]}</p>
        {card.completeness.state === 'complete' ? (
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
            {card.completeness.label}
          </span>
        ) : (
          <DataStateBadge
            state={BADGE_STATES[card.completeness.state]}
            label={card.completeness.label}
            detail={card.completeness.detail}
          />
        )}
      </div>

      <h3 className="mt-3 text-2xl font-semibold leading-snug tracking-tight text-stone-900">
        {card.title}
      </h3>
      <p className="mt-2 line-clamp-3 text-sm leading-6 text-stone-600">{card.issue}</p>

      <div className="topic-footer mt-auto flex items-end justify-between gap-3 pt-5">
        <div className="min-w-0 text-xs leading-5 text-stone-400">
          {card.storeNames.length > 0 ? (
            <p className="truncate">{formatStoreNames(card.storeNames)}</p>
          ) : null}
          <p className="whitespace-normal">建议由 {card.verifier} 核实</p>
        </div>
        <span className="shrink-0 rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white group-hover:bg-stone-700">
          {card.targetLabel} →
        </span>
      </div>
    </Link>
  )
}
