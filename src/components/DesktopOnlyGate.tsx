import { useEffect, type ReactNode } from 'react'
import { DESKTOP_MIN_WIDTH, resolveViewport, useAppStore } from '../stores/appStore'
import { NarrowScreenNotice } from './NarrowScreenNotice'

export function DesktopOnlyGate({ children }: { children: ReactNode }) {
  const viewport = useAppStore((state) => state.viewport)
  const setViewport = useAppStore((state) => state.setViewport)

  useEffect(() => {
    const query = window.matchMedia(`(min-width: ${DESKTOP_MIN_WIDTH}px)`)
    const sync = () => setViewport(resolveViewport())

    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [setViewport])

  if (viewport !== 'desktop') {
    return <NarrowScreenNotice />
  }

  return <>{children}</>
}
