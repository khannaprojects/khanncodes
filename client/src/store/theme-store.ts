import { create } from 'zustand'

export type Theme = 'light' | 'dark'

export const themeStorageKey = 'client-theme-preference'

const getPreferredTheme = (): Theme => {
  if (typeof window === 'undefined') {
    return 'light'
  }

  const storedTheme = window.localStorage.getItem(themeStorageKey) as Theme | null
  if (storedTheme === 'light' || storedTheme === 'dark') {
    return storedTheme
  }

  if (typeof window.matchMedia === 'function') {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)')
    if (prefersDark.matches) {
      return 'dark'
    }
  }

  return 'light'
}

const persistTheme = (theme: Theme) => {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(themeStorageKey, theme)
  }
}

interface ThemeState {
  theme: Theme
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: getPreferredTheme(),
  setTheme: (theme) => {
    persistTheme(theme)
    set({ theme })
  },
  toggleTheme: () => {
    const nextTheme: Theme = get().theme === 'dark' ? 'light' : 'dark'
    persistTheme(nextTheme)
    set({ theme: nextTheme })
  },
}))

export { getPreferredTheme }
