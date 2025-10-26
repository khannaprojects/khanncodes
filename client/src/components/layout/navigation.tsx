import { Menu } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { ThemeToggle } from '@/components/ui/theme-toggle'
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
