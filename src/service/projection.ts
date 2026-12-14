export interface PageRequest {
  readonly offset?: number
  readonly limit?: number
}

export interface VisiblePage<T> {
  readonly items: T[]
  readonly total: number
  readonly offset: number
  readonly limit: number
}

export interface VisibleQuery<TInput, TOutput> {
  readonly records: readonly TInput[]
  readonly isVisible: (record: TInput) => boolean
  readonly project: (record: TInput) => TOutput
  readonly matches?: (projected: TOutput) => boolean
  readonly page?: PageRequest
}

function normalizeOffset(offset: number | undefined): number {
  return offset !== undefined && Number.isInteger(offset) && offset > 0 ? offset : 0
}

function normalizeLimit(limit: number | undefined, remaining: number): number {
  return limit !== undefined && Number.isInteger(limit) && limit > 0
    ? Math.min(limit, remaining)
    : remaining
}

export function pageVisible<T>(visible: readonly T[], page?: PageRequest): VisiblePage<T> {
  const offset = normalizeOffset(page?.offset)
  const remaining = Math.max(visible.length - offset, 0)
  const limit = normalizeLimit(page?.limit, remaining)
  return {
    items: visible.slice(offset, offset + limit),
    total: visible.length,
    offset,
    limit,
  }
}

export function projectVisible<TInput, TOutput>(
  records: readonly TInput[],
  isVisible: (record: TInput) => boolean,
  project: (record: TInput) => TOutput,
): TOutput[] {
  const projected: TOutput[] = []
  for (const record of records) {
    if (isVisible(record)) {
      projected.push(project(record))
    }
  }
  return projected
}

export function queryVisible<TInput, TOutput>(
  query: VisibleQuery<TInput, TOutput>,
): VisiblePage<TOutput> {
  const projected: TOutput[] = []
  for (const record of query.records) {
    if (!query.isVisible(record)) {
      continue
    }
    const item = query.project(record)
    if (query.matches !== undefined && !query.matches(item)) {
      continue
    }
    projected.push(item)
  }
  return pageVisible(projected, query.page)
}
