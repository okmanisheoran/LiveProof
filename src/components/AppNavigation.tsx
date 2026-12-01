import { FlowButton } from './ui/flow-button'

interface AppNavigationProps {
  pathname: string
}

const LINKS = [
  { href: '/', label: 'Verify', path: '/' },
  { href: '/log', label: 'Log', path: '/log' },
  { href: '/dashboard', label: 'Dashboard', path: '/dashboard' },
]

export function AppNavigation({ pathname }: AppNavigationProps) {
  const activePath = pathname === '/test-detectors' ? '/' : pathname

  return (
    <nav
      aria-label="Main navigation"
      className="border-b border-white/10 bg-slate-100 px-4 py-3 text-white shadow-lg shadow-slate-950/5"
    >
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
        <a
          href="/"
          aria-label="LiveProof home"
          className="flex shrink-0 items-center gap-2.5 tracking-tight"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 64 64"
            fill="none"
            className="h-9 w-9 sm:h-10 sm:w-10"
          >
            <path
              d="M24.8 7.7a26 26 0 1 0 14.4 0"
              stroke="white"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <circle cx="32" cy="32" r="8" fill="#12B8A6" />
          </svg>
          <span className="text-xl font-bold text-white sm:text-2xl">
            LiveProof
          </span>
        </a>
        <ul className="flex flex-wrap gap-2 text-sm">
          {LINKS.map(({ href, label, path }) => {
            const isActive = activePath === path
            return (
              <li key={path}>
                <FlowButton
                  as="a"
                  href={href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`rounded-lg px-3 py-2 font-medium transition-colors ${
                    isActive
                      ? 'bg-white/10 text-slate-800'
                      : 'text-slate-700 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {label}
                </FlowButton>
              </li>
            )
          })}
        </ul>
      </div>
    </nav>
  )
}
