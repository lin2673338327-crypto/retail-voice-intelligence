export type DataState = 'insufficient' | 'zero' | 'unknown' | 'stale' | 'failed'

interface DataStateMeta {
  label: string
  glyph: string
  description: string
  badgeClass: string
}

const DATA_STATE_META: Record<DataState, DataStateMeta> = {
  insufficient: {
    label: '不足',
    glyph: '◐',
    description: '现有资料不足，不能据此下结论',
    badgeClass: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  zero: {
    label: '明确为 0',
    glyph: '0',
    description: '已确认结果就是 0，不是缺少数据',
    badgeClass: 'border-stone-400 bg-stone-100 text-stone-800',
  },
  unknown: {
    label: '未知',
    glyph: '?',
    description: '尚未取得数据，不等于 0',
    badgeClass: 'border-dashed border-violet-300 bg-violet-50 text-violet-900',
  },
  stale: {
    label: '陈旧',
    glyph: '◷',
    description: '数据已超过时效，只代表最后一次观测',
    badgeClass: 'border-dashed border-orange-400 bg-orange-50 text-orange-900',
  },
  failed: {
    label: '失败',
    glyph: '✕',
    description: '读取或处理失败，不代表结果为 0',
    badgeClass: 'border-rose-300 bg-rose-50 text-rose-900',
  },
}

export interface DataStateBadgeProps {
  state: DataState
  /** 覆盖默认状态文案；默认文案已区分五种状态 */
  label?: string
  /** 补充信息，如“最后观测 12:04”或“已确认无投诉” */
  detail?: string
  className?: string
}

export function DataStateBadge({ state, label, detail, className }: DataStateBadgeProps) {
  const meta = DATA_STATE_META[state]

  return (
    <span
      data-data-state={state}
      title={meta.description}
      className={[
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium',
        meta.badgeClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span aria-hidden="true" className="text-[11px] leading-none">
        {meta.glyph}
      </span>
      <span>{label ?? meta.label}</span>
      {detail ? (
        <span className="text-[11px] font-normal opacity-75">· {detail}</span>
      ) : null}
    </span>
  )
}
