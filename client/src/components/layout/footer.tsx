export function Footer() {
  return (
    <footer className="border-t bg-background">
      <div className="container flex flex-col items-center justify-between gap-2 py-6 text-sm text-muted-foreground md:flex-row">
        <p>&copy; {new Date().getFullYear()} Client Toolkit. All rights reserved.</p>
        <div className="flex gap-4">
          <a href="https://github.com" target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
            GitHub
          </a>
          <a href="https://ctonew.dev" target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
            Docs
          </a>
        </div>
      </div>
    </footer>
  )
}
