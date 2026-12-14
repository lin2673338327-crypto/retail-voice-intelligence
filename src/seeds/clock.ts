import type { BusinessDate } from '../domain/primitives'

export const INITIAL_SIMULATED_CLOCK = '2026-12-04T12:00:00+08:00'
export const TIMEZONE = 'Asia/Shanghai'
export const BUSINESS_DAY_START_HOUR = 6
export const BUSINESS_DAY_STARTS_AT = '06:00'

const CLOCK_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:\d{2})?$/

interface ClockParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
  offset: string
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

function parseClock(clockIso: string): ClockParts {
  const match = CLOCK_PATTERN.exec(clockIso)
  if (!match) {
    throw new TypeError(`Invalid ISO clock value: ${clockIso}`)
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: Number(match[6] ?? '0'),
    offset: match[7] ?? '',
  }
}

function shiftCalendarDate(year: number, month: number, day: number, days: number) {
  const shifted = new Date(Date.UTC(year, month - 1, day + days))
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  }
}

function formatDate(year: number, month: number, day: number): string {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`
}

export function getBusinessDate(clockIso: string): BusinessDate {
  const clock = parseClock(clockIso)
  if (clock.hour >= BUSINESS_DAY_START_HOUR) {
    return formatDate(clock.year, clock.month, clock.day)
  }
  const previous = shiftCalendarDate(clock.year, clock.month, clock.day, -1)
  return formatDate(previous.year, previous.month, previous.day)
}

export function advanceClockDays(clockIso: string, days: number): string {
  const clock = parseClock(clockIso)
  const shifted = shiftCalendarDate(clock.year, clock.month, clock.day, days)
  return `${formatDate(shifted.year, shifted.month, shifted.day)}T${pad(clock.hour)}:${pad(clock.minute)}:${pad(clock.second)}${clock.offset}`
}

export function advanceClockHours(clockIso: string, hours: number): string {
  const clock = parseClock(clockIso)
  const totalMinutes = clock.hour * 60 + clock.minute + hours * 60
  const dayDelta = Math.floor(totalMinutes / 1440)
  const minuteOfDay = ((totalMinutes % 1440) + 1440) % 1440
  const shifted = shiftCalendarDate(clock.year, clock.month, clock.day, dayDelta)
  return `${formatDate(shifted.year, shifted.month, shifted.day)}T${pad(Math.floor(minuteOfDay / 60))}:${pad(minuteOfDay % 60)}:${pad(clock.second)}${clock.offset}`
}

export const CLOCK_PLUS_8_DAYS = advanceClockDays(INITIAL_SIMULATED_CLOCK, 8)
export const CLOCK_PLUS_31_DAYS = advanceClockDays(INITIAL_SIMULATED_CLOCK, 31)
