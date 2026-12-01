import { useEffect, useState } from 'react'
import type { AntiSpoofFlag } from '../core/antiSpoof'
import {
  getChallengeInstruction,
  type SessionChallenge,
} from '../core/challengeEngine'
import type { SessionScore, ScoringMetric } from '../core/scoring'

interface ResultCardProps {
  challenges: readonly SessionChallenge[]
  results: readonly {
    index: number
    latencyMs: number
    result: { passed?: boolean }
  }[]
  scoringResult: SessionScore
  onRetry: () => void
}

const METRIC_LABELS: Record<ScoringMetric, string> = {
  challengeCompletion: 'Challenge completion',
  responseLatency: 'Response latency quality',
  faceContinuity: 'Face continuity',
  naturalMotion: 'Natural motion',
  environmentQuality: 'Environment quality',
}

const SCORING_METRICS: ScoringMetric[] = [
  'challengeCompletion',
  'responseLatency',
  'faceContinuity',
  'naturalMotion',
  'environmentQuality',
]

const GAUGE_RADIUS = 50
const GAUGE_CIRCUMFERENCE = 2 * Math.PI * GAUGE_RADIUS

function getFlagClassName(flag: AntiSpoofFlag): string {
  return flag.severity === 'critical' ? 'text-[#fca5a5]' : 'text-[#fcd34d]'
}

export function ResultCard({
  challenges,
  results,
  scoringResult,
  onRetry,
}: ResultCardProps) {
  const isPass = scoringResult.verdict === 'PASS'
  const [hasAnimated, setHasAnimated] = useState(false)

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setHasAnimated(true))
    return () => window.cancelAnimationFrame(frame)
  }, [scoringResult.confidence])

  const displayedConfidence = hasAnimated ? scoringResult.confidence : 0
  const gaugeOffset =
    GAUGE_CIRCUMFERENCE * (1 - displayedConfidence / 100)

  return (
    <section
      aria-label="Verification result"
      className={`result-card-enter w-full overflow-hidden rounded-3xl border bg-[#111827] shadow-xl shadow-black/20 ${
        isPass
          ? 'result-pass border-[#14532d]'
          : 'result-fail border-[#7f1d1d]'
      }`}
    >
      <header className="grid gap-6 bg-[#151d2b] p-5 text-white sm:p-8 md:grid-cols-[1fr_auto] md:items-center md:p-10">
        <div>
          <div
            className={`result-badge-icon inline-flex items-center gap-3 rounded-2xl border px-4 py-3 ${
              isPass
                ? 'border-[#22c55e]/30 bg-[#22c55e]/10 text-[#86efac]'
                : 'border-[#ef4444]/30 bg-[#ef4444]/10 text-[#fca5a5]'
            }`}
          >
            <span
              className={`flex h-11 w-11 items-center justify-center rounded-full ${
                isPass
                  ? 'bg-[#22c55e] text-[#052e16]'
                  : 'bg-[#ef4444] text-white'
              }`}
            >
              {isPass ? (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-6 w-6"
                >
                  <path
                    d="m5 12.5 4.5 4.5L19 7"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-6 w-6"
                >
                  <path
                    d="m7 7 10 10M17 7 7 17"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </span>
            <span>
              <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] opacity-80">
                Liveness result
              </span>
              <span className="block text-3xl font-extrabold tracking-wide sm:text-4xl">
                {scoringResult.verdict}
              </span>
            </span>
          </div>

          <h2 className="mt-5 text-xl font-bold sm:text-2xl">
            {isPass ? 'You’re verified.' : 'Verification not passed'}
          </h2>
          <p
            className="mt-2 max-w-xl text-sm leading-6 text-[#cbd5e1]"
            role={isPass ? undefined : 'alert'}
          >
            {scoringResult.failReason ??
              'Your liveness checks were completed successfully on this device.'}
          </p>
        </div>

        <div className="flex items-center justify-start gap-4 md:justify-end">
          <div
            role="progressbar"
            aria-label="Confidence score"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={displayedConfidence}
            aria-valuetext={`${displayedConfidence.toFixed(1)} percent`}
            className="relative h-36 w-36 shrink-0 sm:h-40 sm:w-40"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 120 120"
              className="h-full w-full -rotate-90"
            >
              <circle
                cx="60"
                cy="60"
                r={GAUGE_RADIUS}
                fill="none"
                stroke="#263244"
                strokeWidth="8"
              />
              <circle
                cx="60"
                cy="60"
                r={GAUGE_RADIUS}
                fill="none"
                stroke={isPass ? '#22c55e' : '#ef4444'}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={GAUGE_CIRCUMFERENCE}
                strokeDashoffset={gaugeOffset}
                className="transition-[stroke-dashoffset] duration-1000 ease-out motion-reduce:transition-none"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-3xl font-bold tabular-nums text-white sm:text-4xl">
                {displayedConfidence.toFixed(1)}
              </span>
              <span className="mt-0.5 text-xs font-medium text-[#94a3b8]">
                confidence
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="space-y-8 p-5 sm:p-8">
        <section aria-label="Confidence breakdown">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#7dd3c7]">
                Score details
              </p>
              <h3 className="mt-1 text-lg font-bold text-white">
                Confidence breakdown
              </h3>
            </div>
            <span className="text-xs text-[#94a3b8]">
              Weighted contribution to final score
            </span>
          </div>
          <dl className="mt-5 space-y-4">
            {SCORING_METRICS.map((metric) => {
              const details = scoringResult.breakdown[metric]
              return (
                <div key={metric}>
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
                    <dt className="font-semibold text-[#cbd5e1]">
                      {METRIC_LABELS[metric]}
                    </dt>
                    <dd className="font-mono text-xs text-[#94a3b8] sm:text-sm">
                      {details.score}% score · {details.weight}% weight ·{' '}
                      {details.contribution}% added
                    </dd>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`${METRIC_LABELS[metric]} score`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={details.score}
                    className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#263244]"
                  >
                    <div
                      className="h-full rounded-full bg-[#60a5fa] transition-[width] duration-700 ease-out motion-reduce:transition-none"
                      style={{
                        width: `${hasAnimated ? details.score : 0}%`,
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </dl>
        </section>

        <section aria-label="Challenge checklist">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#7dd3c7]">
              Session steps
            </p>
            <h3 className="mt-1 text-lg font-bold text-white">
              Challenge checklist
            </h3>
          </div>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {challenges.map((challenge, index) => {
              const result = results.find((entry) => entry.index === index)
              const passed = result?.result.passed === true

              return (
                <li
                  key={`${challenge.type}-${index}`}
                  className={`flex min-w-0 items-center gap-3 rounded-2xl border p-4 ${
                    passed
                      ? 'border-[#14532d] bg-[#10251b]'
                      : result
                        ? 'border-[#7f1d1d] bg-[#2a1418]'
                        : 'border-[#334155] bg-[#151d2b]'
                  }`}
                >
                  <span
                    aria-label={
                      passed
                        ? 'Passed'
                        : result
                          ? 'Failed'
                          : 'Not completed'
                    }
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                      passed
                        ? 'bg-[#22c55e] text-[#052e16]'
                        : result
                          ? 'bg-[#fee2e2] text-[#b91c1c]'
                          : 'bg-[#263244] text-[#94a3b8]'
                    }`}
                  >
                    {passed ? '✓' : result ? '×' : '–'}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-white">
                      {getChallengeInstruction(challenge)}
                    </span>
                    <span className="mt-1 block text-xs text-[#94a3b8]">
                      {passed
                        ? `Passed in ${(result.latencyMs / 1000).toFixed(1)}s`
                        : result
                          ? 'Not completed'
                          : 'Not reached'}
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>

        {scoringResult.flags.length > 0 && (
          <section aria-label="Anti-spoof flags">
            <h3 className="text-lg font-bold text-white">
              Signals noted
            </h3>
            <ul className="mt-3 space-y-2">
              {scoringResult.flags.map((flag) => (
                <li
                  key={flag.code}
                  className={`rounded-xl px-4 py-3 text-sm ${
                    flag.severity === 'critical'
                      ? 'border border-[#7f1d1d] bg-[#2a1418]'
                      : 'border border-[#78350f] bg-[#2b2114]'
                  } ${getFlagClassName(flag)}`}
                >
                  {flag.severity === 'critical' ? 'Critical' : 'Warning'}:{' '}
                  {flag.message}
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="flex flex-col-reverse gap-3 border-t border-[#263244] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-5 text-[#94a3b8]">
            Your verification result was calculated locally in this browser.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#22c55e] px-6 py-3 font-bold text-[#052e16] shadow-md shadow-black/10 transition-colors hover:bg-[#4ade80] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#22c55e]"
          >
            Retry verification
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="none"
              className="h-4 w-4"
            >
              <path
                d="M16.5 10a6.5 6.5 0 1 1-1.8-4.5M16.5 3.5v4h-4"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </section>
  )
}
