export type PrototypeTagKind = 'preset' | 'replay' | 'unexpanded'

interface PrototypeTagMeta {
  label: string
  description: string
}

const PROTOTYPE_TAG_META: Record<PrototypeTagKind, PrototypeTagMeta> = {
  preset: {
    label: '预置结果',
    description: '本处展示预先准备的结果，不是本次实时计算',
  },
  replay: {
    label: '模拟回放',
    description: '回放过程为模拟，无真实音频播放或下载',
  },
  unexpanded: {
    label: '原型未展开',
    description: '该能力不在本期原型范围内',
  },
}

export interface PrototypeTagProps {
  kind: PrototypeTagKind
  className?: string
}

// 三种角标共用同一形态，且不提供关闭入口；视觉权重刻意低于业务正文。
export function PrototypeTag({ kind, className }: PrototypeTagProps) {
  const meta = PROTOTYPE_TAG_META[kind]

  return (
    <span
      data-prototype-tag={kind}
      title={meta.description}
      className={[
        'inline-flex items-center gap-1.5 rounded-full border border-dashed border-stone-300 bg-stone-50 px-2 py-0.5 text-[11px] font-normal text-stone-500',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span aria-hidden="true" className="h-1 w-1 rounded-full bg-stone-400" />
      {meta.label}
    </span>
  )
}
