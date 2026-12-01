import { useCallback, useEffect, useRef, useState } from 'react'
import { PRECHECK_HOLD_MS, SESSION_CHALLENGE_TIMEOUT_MS } from '../core/config'
import { getChallengeInstruction } from '../core/challengeEngine'
import type { Signals } from '../types'
import { CameraView } from './CameraView'
import { ResultCard } from './ResultCard'
import { useSession } from '../store/useSession'
import { MacbookPro } from './ui/macbook-pro'
import { WarpCarousel } from './ui/warp-carousel'
import UnicornScene from 'unicornstudio/react'

function formatCountdown(milliseconds: number, precision = 0): string {
  return Math.max(0, milliseconds / 1000).toFixed(precision)
}

export function ChallengePanel() {
  const status = useSession((state) => state.status)
  const challenges = useSession((state) => state.challenges)
  const currentChallengeIndex = useSession(
    (state) => state.currentChallengeIndex,
  )
  const challengeProgress = useSession((state) => state.challengeProgress)
  const precheckElapsedMs = useSession((state) => state.precheckElapsedMs)
  const precheckReady = useSession((state) => state.precheckReady)
  const challengeDeadlineAt = useSession((state) => state.challengeDeadlineAt)
  const results = useSession((state) => state.results)
  const antiSpoofFlags = useSession((state) => state.antiSpoofFlags)
  const scoringResult = useSession((state) => state.scoringResult)
  const attemptSaveStatus = useSession((state) => state.attemptSaveStatus)
  const attemptSaveError = useSession((state) => state.attemptSaveError)
  const speechState = useSession((state) => state.speechState)
  const startSession = useSession((state) => state.startSession)
  const updateSignals = useSession((state) => state.updateSignals)
  const failSession = useSession((state) => state.failSession)
  const [now, setNow] = useState(0)
  const [isHowItWorksOpen, setIsHowItWorksOpen] = useState(false)
  const [isResultToastDismissed, setIsResultToastDismissed] = useState(false)
  const [sceneError, setSceneError] = useState<string | null>(null)
  const howItWorksButtonRef = useRef<HTMLButtonElement>(null)
  const howItWorksCloseRef = useRef<HTMLButtonElement>(null)
  const howItWorksDialogRef = useRef<HTMLElement>(null)
  const isActive = status === 'PRECHECK' || status === 'RUNNING'
  const activeChallenge = challenges[currentChallengeIndex]

  const handleStartSession = useCallback(() => {
    setIsResultToastDismissed(false)
    startSession()
  }, [startSession])

  useEffect(() => {
    if (!isActive) {
      return
    }

    const intervalId = window.setInterval(() => setNow(Date.now()), 100)
    return () => window.clearInterval(intervalId)
  }, [isActive])

  useEffect(
    () => () => {
      const session = useSession.getState()
      if (
        session.status === 'PRECHECK' ||
        session.status === 'RUNNING' ||
        session.status === 'SCORING'
      ) {
        session.failSession(
          'Verification was interrupted because the page was closed or changed.',
        )
      }
    },
    [],
  )

  useEffect(() => {
    if (!isHowItWorksOpen) {
      return
    }

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    howItWorksCloseRef.current?.focus()

    function handleModalKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsHowItWorksOpen(false)
        return
      }

      if (event.key !== 'Tab') {
        return
      }

      const focusableElements =
        howItWorksDialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        )
      if (!focusableElements?.length) {
        return
      }

      const firstElement = focusableElements[0]
      const lastElement = focusableElements[focusableElements.length - 1]
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault()
        lastElement.focus()
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault()
        firstElement.focus()
      }
    }

    window.addEventListener('keydown', handleModalKeyDown)
    return () => {
      window.removeEventListener('keydown', handleModalKeyDown)
      document.body.style.overflow = previousOverflow
      if (previousFocus?.isConnected) {
        previousFocus.focus()
      }
    }
  }, [isHowItWorksOpen])

  const handleSignals = useCallback(
    (signals: Signals) => updateSignals(signals),
    [updateSignals],
  )
  const handleFatalError = useCallback(
    (message: string) => failSession(message),
    [failSession],
  )

  const isPreparingSpeech =
    status === 'RUNNING' &&
    activeChallenge?.type === 'READ_DIGITS' &&
    challengeDeadlineAt === null
  const countdownMs =
    status === 'PRECHECK'
      ? PRECHECK_HOLD_MS - precheckElapsedMs
      : status === 'RUNNING' && challengeDeadlineAt !== null
        ? Math.min(SESSION_CHALLENGE_TIMEOUT_MS, challengeDeadlineAt - now)
        : 0
  const countdown =
    status === 'PRECHECK'
      ? formatCountdown(countdownMs, 1)
      : isPreparingSpeech
        ? '--'
        : formatCountdown(countdownMs)
  const progress =
    status === 'PRECHECK'
      ? Math.min(precheckElapsedMs / PRECHECK_HOLD_MS, 1)
      : challengeProgress
  const instruction =
    status === 'PRECHECK'
      ? 'Center your face in the camera'
      : activeChallenge
        ? activeChallenge.type === 'BLINK_2'
          ? `Blink twice (${Math.round(challengeProgress * 2)}/2)`
          : getChallengeInstruction(activeChallenge)
        : ''
  const ringProgress =
    status === 'PRECHECK'
      ? progress
      : status === 'RUNNING'
        ? isPreparingSpeech
          ? 0
          : 1 -
            Math.max(0, Math.min(countdownMs, SESSION_CHALLENGE_TIMEOUT_MS)) /
              SESSION_CHALLENGE_TIMEOUT_MS
        : 0

  return (
    <main
      className={
        status === 'IDLE'
          ? 'w-full bg-[#090909]'
          : 'mx-auto flex min-h-[calc(100vh-64px)] w-full max-w-7xl flex-col gap-7 px-4 py-8 text-white sm:px-6 sm:py-10'
      }
    >
      {status === 'IDLE' && (
        <section
          aria-label="Start verification"
          className="relative isolate flex h-[calc(100vh-64px)] min-h-[480px] w-full items-center justify-center overflow-hidden bg-[#090909] px-5 py-12 text-center text-white"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0"
          >
            <UnicornScene
              projectId="ICNJIsKspa5kDY3j4Obj"
              width="100%"
              height="100%"
              scale={0.75}
              lazyLoad
              className="h-full w-full"
              style={{ position: 'absolute', inset: 0 }}
              placeholder={<div className="h-full w-full bg-[#090909]" />}
              onLoad={() => setSceneError(null)}
              onError={(error) => setSceneError(error.message)}
            />
          </div>
          <div className="relative z-10 flex max-w-5xl flex-col items-center">
            <h1 className="max-w-4xl text-5xl font-semibold leading-[1.05] tracking-tight text-white drop-shadow-[0_3px_18px_rgba(0,0,0,0.9)] sm:text-6xl md:text-7xl lg:text-8xl">
              Are you really human?
            </h1>
            <div className="mt-6 max-w-2xl text-base leading-relaxed text-[#e2e8f0] drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] sm:text-lg">
              <p>
                Complete a few quick liveness checks to confirm there&apos;s a
                real person behind the screen.{' '}
                Your camera is analyzed on this device only; video never leaves
                your browser.
              </p>
            </div>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleStartSession}
                className="relative inline-flex h-12 overflow-hidden rounded-full p-[1px] focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 focus:ring-offset-slate-50"
              >
                <span className="absolute inset-[-1000%] animate-[spin_2s_linear_infinite] bg-[conic-gradient(from_90deg_at_50%_50%,#E2CBFF_0%,#393BB2_50%,#E2CBFF_100%)]" />
                <span className="inline-flex h-full w-full cursor-pointer items-center justify-center rounded-full bg-[#020617] px-3 py-1 text-sm font-medium text-white backdrop-blur-3xl">
                  Start verification
                </span>
              </button>
              <button
                type="button"
                onClick={() => setIsHowItWorksOpen(true)}
                className="min-h-12 rounded-xl border border-white/40 bg-black/30 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-black/50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                How it works
              </button>
            </div>
            {sceneError && (
              <p
                className="mt-6 max-w-2xl rounded-xl bg-black/75 px-4 py-3 text-sm text-white"
                role="alert"
              >
                The animated background could not be loaded: {sceneError}
              </p>
            )}
          </div>
        </section>
      )}

      {(status === 'PRECHECK' || status === 'RUNNING') && (
        <>
          <section
            key={`banner-${status === 'PRECHECK' ? 'precheck' : currentChallengeIndex}`}
            aria-live="polite"
            className="challenge-transition rounded-3xl border border-[#263244] bg-[#111827] px-5 py-6 text-white shadow-xl shadow-black/20 sm:px-8 sm:py-7"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#7dd3c7]">
              {status === 'PRECHECK'
                ? 'Camera precheck'
                : `Liveness check · ${currentChallengeIndex + 1} of ${challenges.length}`}
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              {instruction}
            </h1>
            <p className="mt-2 text-sm text-[#94a3b8]">
              {status === 'PRECHECK'
                ? 'Center your face in the guide and hold still for a moment.'
                : 'Follow the instruction before the timer runs out.'}
            </p>
          </section>

          <div className="grid items-center gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(300px,0.7fr)]">
            <div className="mx-auto w-full max-w-[820px]">
              <div className="relative aspect-[13/8] w-full">
                <MacbookPro
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full text-[#080b12] drop-shadow-[0_24px_36px_rgba(0,0,0,0.35)]"
                />
                <div className="absolute left-[11.46%] top-[5.33%] h-[80.96%] w-[77.11%] overflow-hidden rounded-[0.8%] bg-black">
                  <CameraView
                    autoStart
                    embedded
                    onSignals={handleSignals}
                    onFatalError={handleFatalError}
                  />
                </div>
              </div>
            </div>

            <section
              key={`progress-${status === 'PRECHECK' ? 'precheck' : currentChallengeIndex}`}
              className="challenge-transition w-full rounded-3xl border border-[#263244] bg-[#111827] p-5 shadow-xl shadow-black/20 sm:p-7"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#7dd3c7]">
                    {status === 'PRECHECK' ? 'Get ready' : 'Verification'}
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-white">
                    {status === 'PRECHECK'
                      ? 'Position your face'
                      : `Challenge ${currentChallengeIndex + 1}`}
                  </h2>
                </div>
                <span className="rounded-full border border-[#14532d] bg-[#10251b] px-3 py-1.5 text-xs font-semibold text-[#86efac]">
                  On device
                </span>
              </div>

              <div className="mt-6 flex flex-col items-center">
                <div
                  role="progressbar"
                  aria-label={
                    status === 'PRECHECK'
                      ? 'Camera precheck timer'
                      : 'Challenge countdown'
                  }
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(ringProgress * 100)}
                  className="relative h-40 w-40"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 120 120"
                    className="h-full w-full -rotate-90"
                  >
                    <circle
                      cx="60"
                      cy="60"
                      r="51"
                      fill="none"
                      stroke="#263244"
                      strokeWidth="7"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="51"
                      fill="none"
                      stroke="#22c55e"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 51}
                      strokeDashoffset={2 * Math.PI * 51 * (1 - ringProgress)}
                      className="transition-[stroke-dashoffset] duration-200"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono text-4xl font-bold tabular-nums text-white">
                      {countdown}
                    </span>
                    <span className="mt-1 text-xs font-medium text-[#94a3b8]">
                      {status === 'PRECHECK'
                        ? 'seconds to center'
                        : isPreparingSpeech
                          ? 'preparing speech'
                          : 'seconds left'}
                    </span>
                  </div>
                </div>

                <div
                  aria-label="Challenge progress"
                  className="mt-6 flex items-center justify-center gap-3"
                >
                  {challenges.map((challenge, index) => {
                    const result = results.find((entry) => entry.index === index)
                    const isCurrent =
                      status === 'RUNNING' && index === currentChallengeIndex
                    const dotClass = result?.result.passed
                      ? 'bg-[#22c55e] ring-4 ring-[#14532d]'
                      : isCurrent
                        ? 'bg-[#7dd3c7] ring-4 ring-[#164e63]'
                        : 'bg-[#334155]'

                    return (
                      <span
                        key={`${challenge.type}-${index}`}
                        title={getChallengeInstruction(challenge)}
                        aria-label={`Challenge ${index + 1}${
                          result?.result.passed
                            ? ' passed'
                            : isCurrent
                              ? ' active'
                              : ''
                        }`}
                        className={`h-3 w-3 rounded-full transition-colors ${dotClass}`}
                      />
                    )
                  })}
                </div>

                {status === 'RUNNING' && (
                  <div className="mt-6 w-full">
                    <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#94a3b8]">
                      <span>Action progress</span>
                      <span>{Math.round(progress * 100)}%</span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label="Current challenge progress"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(progress * 100)}
                      className="h-2 overflow-hidden rounded-full bg-[#263244]"
                    >
                      <div
                        className="h-full rounded-full bg-[#22c55e] transition-[width]"
                        style={{ width: `${Math.round(progress * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {status === 'PRECHECK' && (
                <p
                  className={`mt-6 rounded-2xl px-4 py-3 text-sm ${
                    precheckReady
                      ? 'border border-[#14532d] bg-[#10251b] font-medium text-[#86efac]'
                      : 'border border-[#334155] bg-[#151d2b] text-[#cbd5e1]'
                  }`}
                  role="status"
                >
                  {precheckReady
                    ? 'Face and lighting look good. Hold still.'
                    : 'Center your face and adjust the lighting to continue.'}
                </p>
              )}

              {antiSpoofFlags.length > 0 && (
                <ul
                  aria-label="Anti-spoof warnings"
                  className="mt-5 space-y-2"
                >
                  {antiSpoofFlags.map((flag) => (
                    <li
                      key={flag.code}
                      className={`rounded-xl px-3 py-2 text-sm ${
                        flag.severity === 'critical'
                          ? 'border border-[#7f1d1d] bg-[#2a1418] text-[#fca5a5]'
                          : 'border border-[#78350f] bg-[#2b2114] text-[#fcd34d]'
                      }`}
                    >
                      {flag.severity === 'critical' ? 'Critical' : 'Warning'}:{' '}
                      {flag.message}
                    </li>
                  ))}
                </ul>
              )}

              {speechState?.message && (
                <p
                  className="mt-4 rounded-xl border border-[#78350f] bg-[#2b2114] px-3 py-2 text-sm text-[#fcd34d]"
                  role="status"
                >
                  {speechState.message}
                </p>
              )}
              {speechState?.transcript && (
                <p className="mt-3 text-sm text-[#cbd5e1]" aria-live="polite">
                  Heard: “{speechState.transcript}” (
                  {speechState.matchPercentage}% match)
                </p>
              )}
            </section>
          </div>
        </>
      )}

      {(status === 'DONE' || status === 'FAILED') &&
        !isResultToastDismissed && (
          <div className="fixed right-4 top-20 z-[60] w-[min(90vw,380px)]">
            <section
              role={status === 'DONE' ? 'status' : 'alert'}
              aria-live={status === 'DONE' ? 'polite' : 'assertive'}
              className={`result-card-enter flex items-start gap-3 rounded-2xl border border-l-4 bg-white p-5 text-[#0f172a] shadow-2xl ${
                status === 'DONE'
                  ? 'border-[#bbf7d0] border-l-[#16a34a]'
                  : 'border-[#fecaca] border-l-[#dc2626]'
              }`}
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                  status === 'DONE'
                    ? 'bg-[#dcfce7] text-[#15803d]'
                    : 'bg-[#fee2e2] text-[#b91c1c]'
                }`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-5 w-5"
                >
                {status === 'DONE' ? (
                  <path
                    d="m5 12.5 4.5 4.5L19 7"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : (
                  <path
                    d="m7 7 10 10M17 7 7 17"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                )}
              </svg>
            </span>
            <div className="min-w-0 flex-1">
              <h2
                className={`font-semibold ${
                  status === 'DONE' ? 'text-[#15803d]' : 'text-[#b91c1c]'
                }`}
              >
                {status === 'DONE' ? 'Tests passed' : 'Test failed'}
              </h2>
              <p className="mt-1 text-sm leading-5 text-[#475569]">
                {status === 'DONE'
                  ? `All ${results.length} challenges passed successfully.`
                  : scoringResult?.failReason ??
                    'One or more challenges were not completed.'}
              </p>
            </div>
            <button
              type="button"
              aria-label="Dismiss test result"
              onClick={() => setIsResultToastDismissed(true)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748b] transition hover:bg-[#f1f5f9] hover:text-[#0f172a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#64748b]"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                className="h-4 w-4"
              >
                <path
                  d="m5 5 10 10M15 5 5 15"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </section>
        </div>
      )}

      {status === 'SCORING' && (
        <section className="flex flex-col items-center gap-4 rounded-3xl border border-[#263244] bg-[#111827] p-10 text-center shadow-xl shadow-black/20">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#263244] border-t-[#22c55e]" />
          <h1 className="text-2xl font-bold text-white">
            Scoring verification
          </h1>
          <p className="text-sm text-[#94a3b8]">
            Evaluating your liveness signals locally on this device.
          </p>
        </section>
      )}

      {(status === 'IDLE' || status === 'DONE' || status === 'FAILED') &&
        scoringResult && (
          <div className="flex flex-col gap-4">
            {attemptSaveStatus === 'saving' && (
              <p role="status" className="text-sm text-[#94a3b8]">
                Saving this attempt to local browser storage...
              </p>
            )}
            {attemptSaveStatus === 'saved' && (
              <p role="status" className="text-sm font-medium text-[#86efac]">
                Attempt saved on this device.
              </p>
            )}
            {attemptSaveStatus === 'error' && (
              <p role="alert" className="text-sm text-[#fca5a5]">
                {attemptSaveError}
              </p>
            )}
          </div>
        )}

      {scoringResult && (
        <ResultCard
          challenges={challenges}
          results={results}
          scoringResult={scoringResult}
          onRetry={handleStartSession}
        />
      )}

      <section
        aria-labelledby="honest-limitations-heading"
        className="mx-auto w-full max-w-6xl px-4 pb-8"
      >
        <div className="rounded-3xl border border-[#263244] bg-[#111827] p-5 shadow-lg shadow-black/20 sm:p-7">
        <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#7dd3c7]">
              Transparency first
            </p>
            <h2
              id="honest-limitations-heading"
              className="mt-1 text-lg font-bold text-white"
            >
              Honest limitations
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#94a3b8]">
              LiveProof is a liveness demo, not identity proof or a guarantee
              against every spoof. Camera quality, lighting, and browser support
              can affect results; sophisticated replay or synthetic media may
              still fool basic checks.
            </p>
            <p className="mt-2 text-sm leading-6 text-[#94a3b8]">
              Speech recognition is browser-provided and may vary. This
              prototype is not a substitute for high-assurance verification.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-3 sm:flex-row md:flex-col">
            {status !== 'IDLE' && (
              <button
                ref={howItWorksButtonRef}
                type="button"
                onClick={() => setIsHowItWorksOpen(true)}
                className="min-h-11 rounded-xl border border-[#334155] px-4 py-2.5 text-sm font-semibold text-[#cbd5e1] transition hover:bg-[#1b2636] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7dd3c7]"
              >
                How it works
              </button>
            )}
            <a
              href="/test-detectors"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#334155] px-4 py-2.5 text-sm font-semibold text-[#7dd3c7] transition hover:bg-[#1b2636] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7dd3c7]"
            >
              Test detectors
            </a>
          </div>
        </div>
        </div>
      </section>

      <section
        aria-label="Liveness test criteria"
        className="w-full overflow-hidden bg-[#090909]"
      >
        <div className="mx-auto flex min-h-[min(100vh,760px)] w-full max-w-6xl items-center justify-center px-4 py-10 sm:px-6">
          <div className="w-full overflow-hidden rounded-3xl border border-white/10 bg-[#090909] p-2 shadow-2xl shadow-black/30 sm:p-5">
            <WarpCarousel
              ariaLabel="Liveness test criteria"
              background="#090909"
              style={{ height: 'min(70vh, 640px)' }}
            />
          </div>
        </div>
      </section>

      <footer className="border-t border-[#263244] bg-[#111827]">
        <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:py-16">
          <div className="grid gap-10 sm:grid-cols-3">
            <div>
              <p className="text-xl font-bold text-white">LiveProof</p>
              <p className="mt-3 max-w-xs text-sm leading-6 text-[#94a3b8]">
                Private, browser-based liveness checks designed to keep video
                on your device.
              </p>
            </div>
            <section id="about-us" aria-labelledby="about-us-heading">
              <h2
                id="about-us-heading"
                className="text-sm font-semibold uppercase tracking-wide text-white"
              >
                About us
              </h2>
              <p className="mt-3 text-sm leading-6 text-[#94a3b8]">
                LiveProof is a liveness demo that explores how simple,
                interactive challenges can help confirm a real person is
                present, while processing camera frames locally.
              </p>
            </section>
            <section id="feedback" aria-labelledby="feedback-heading">
              <h2
                id="feedback-heading"
                className="text-sm font-semibold uppercase tracking-wide text-white"
              >
                Feedback
              </h2>
              <p className="mt-3 text-sm leading-6 text-[#94a3b8]">
                Feedback helps improve the clarity of challenges, accessibility,
                and browser compatibility. We welcome ideas for making this
                prototype easier to use.
              </p>
            </section>
          </div>
          <div className="mt-10 flex flex-col gap-4 border-t border-[#263244] pt-5 text-sm text-[#94a3b8] sm:flex-row sm:items-center sm:justify-between">
            <p>© LiveProof</p>
            <nav aria-label="Footer" className="flex gap-6">
              <a className="transition hover:text-white" href="#about-us">
                About us
              </a>
              <a className="transition hover:text-white" href="#feedback">
                Feedback
              </a>
            </nav>
          </div>
        </div>
      </footer>

      {isHowItWorksOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setIsHowItWorksOpen(false)
            }
          }}
        >
          <section
            ref={howItWorksDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="how-it-works-heading"
            aria-describedby="how-it-works-description"
            tabIndex={-1}
            className="max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#263244] bg-[#111827] p-5 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#7dd3c7]">
                  Private by design
                </p>
                <h2
                  id="how-it-works-heading"
                  className="mt-1 text-2xl font-bold text-white"
                >
                  How it works
                </h2>
              </div>
              <button
                ref={howItWorksCloseRef}
                type="button"
                onClick={() => setIsHowItWorksOpen(false)}
                aria-label="Close How it works"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#334155] text-[#cbd5e1] transition hover:bg-[#1b2636] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7dd3c7]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  fill="none"
                  className="h-5 w-5"
                >
                  <path
                    d="m5 5 10 10M15 5 5 15"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
            <p
              id="how-it-works-description"
              className="mt-3 text-sm leading-6 text-[#94a3b8]"
            >
              LiveProof uses your camera to check for a live face. Video frames
              are processed in this browser and are never uploaded.
            </p>
            <ol className="mt-5 space-y-3">
              {[
                {
                  title: 'Center your face',
                  text: 'The camera checks framing and lighting before the session.',
                },
                {
                  title: 'Follow the prompts',
                  text: 'Complete a short random set of blink, turn, smile, or read-aloud challenges.',
                },
                {
                  title: 'See your result',
                  text: 'A local score combines challenge completion with face, motion, and environment signals.',
                },
              ].map(({ title, text }, index) => (
                <li
                  key={title}
                  className="flex gap-3 rounded-2xl border border-[#263244] bg-[#151d2b] p-4"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#10251b] text-sm font-bold text-[#86efac]">
                    {index + 1}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-white">
                      {title}
                    </span>
                    <span className="mt-1 block text-sm leading-5 text-[#94a3b8]">
                      {text}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-4 rounded-xl border border-[#14532d] bg-[#10251b] px-4 py-3 text-xs leading-5 text-[#86efac]">
              This is a liveness prototype, not a guarantee of identity or
              protection against every spoof.
            </p>
          </section>
        </div>
      )}
    </main>
  )
}
