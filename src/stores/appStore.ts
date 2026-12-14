import { create } from 'zustand'

export const DESKTOP_MIN_WIDTH = 1024

export type Viewport = 'desktop' | 'narrow'

export function resolveViewport(): Viewport {
  if (typeof window === 'undefined') {
    return 'narrow'
  }
  return window.matchMedia(`(min-width: ${DESKTOP_MIN_WIDTH}px)`).matches ? 'desktop' : 'narrow'
}

type AppState = {
  viewport: Viewport
  setViewport: (viewport: Viewport) => void
}

export const useAppStore = create<AppState>((set) => ({
  viewport: resolveViewport(),
  setViewport: (viewport) => set({ viewport }),
}))
