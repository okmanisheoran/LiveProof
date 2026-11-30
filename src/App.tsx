import { lazy, Suspense } from 'react'
import { ChallengePanel } from './components/ChallengePanel'
import { DetectorTestPage } from './components/DetectorTestPage'
import { AppNavigation } from './components/AppNavigation'

const AttemptLog = lazy(() =>
  import('./components/AttemptLog').then(({ AttemptLog: Page }) => ({
    default: Page,
  })),
)
const DashboardPage = lazy(() =>
  import('./components/DashboardPage').then(({ DashboardPage: Page }) => ({
    default: Page,
  })),
)

function App() {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/'

  return (
    <>
      <AppNavigation pathname={pathname} />
      <Suspense
        fallback={
          <main className="mx-auto w-full max-w-5xl px-4 py-8 text-sm text-slate-600">
            Loading page...
          </main>
        }
      >
        {pathname === '/test-detectors' ? (
          <DetectorTestPage />
        ) : pathname === '/log' ? (
          <AttemptLog />
        ) : pathname === '/dashboard' ? (
          <DashboardPage />
        ) : (
          <ChallengePanel />
        )}
      </Suspense>
    </>
  )
}

export default App
