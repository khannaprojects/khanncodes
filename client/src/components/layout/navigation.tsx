import { ChevronDown, LogOut, Menu, Settings } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { useAuth } from '@/providers/auth-provider'
import { cn } from '@/lib/utils'

const navigationLinks = [
  { to: '/', label: 'Dashboard' },
  { to: '/settings', label: 'Settings' },
]

interface NavLinksProps {
  className?: string
  onNavigate?: () => void
}

function NavLinks({ className, onNavigate }: NavLinksProps) {
  return (
    <div className={cn('flex items-center gap-1', className)}>
      {navigationLinks.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
              isActive ? 'bg-accent text-accent-foreground shadow-sm' : 'hover:bg-accent hover:text-accent-foreground',
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </div>
  )
}

function getInitials(name?: string | null, email?: string | null) {
  if (name && name.trim().length > 0) {
    const segments = name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
    if (segments.length > 0) {
      return segments
        .map((segment) => segment[0]?.toUpperCase() ?? '')
        .join('')
        .slice(0, 2)
    }
  }

  if (email && email.length > 0) {
    return email[0]?.toUpperCase() ?? 'U'
  }

  return 'U'
}

function ProfileDropdown() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  if (!user) {
    return null
  }

  const initials = getInitials(user.name, user.email)

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        className="flex items-center gap-2 rounded-full border border-input bg-background px-2 py-1 text-sm font-medium shadow-sm transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((previous) => !previous)}
      >
        <span className="sr-only">Open user menu</span>
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-semibold uppercase text-primary-foreground">
          {initials}
        </span>
        <span className="hidden text-left leading-tight sm:block">
          <span className="block max-w-[8rem] truncate text-xs text-muted-foreground">{user.email}</span>
          <span className="block max-w-[8rem] truncate text-sm font-semibold text-foreground">{user.name}</span>
        </span>
        <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-2 w-56 rounded-lg border bg-popover p-2 text-sm shadow-lg"
          aria-label="User menu"
        >
          <div className="mb-2 rounded-md bg-muted/40 p-2">
            <p className="font-semibold leading-tight">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            onClick={() => {
              setOpen(false)
              navigate('/settings')
            }}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            Account settings
          </button>
          <button
            type="button"
            className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-destructive transition hover:bg-destructive hover:text-destructive-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2"
            onClick={() => {
              setOpen(false)
              navigate('/logout')
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  )
}

export function Navigation() {
  const [open, setOpen] = useState(false)

  return (
    <header className="border-b bg-background">
      <div className="container flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            to="/"
            className="flex items-center gap-2 text-lg font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground">CT</span>
            <span className="hidden text-base font-semibold sm:inline">Client Toolkit</span>
          </Link>
          <nav aria-label="Primary" className="hidden md:flex">
            <NavLinks />
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <ProfileDropdown />
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden">
                <Menu className="h-5 w-5" aria-hidden="true" />
                <span className="sr-only">Open navigation menu</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-sm">
              <div className="space-y-4">
                <h2 className="text-lg font-semibold">Navigation</h2>
                <nav aria-label="Mobile">
                  <NavLinks className="flex flex-col" onNavigate={() => setOpen(false)} />
                </nav>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </header>
  )
}

export { navigationLinks }
