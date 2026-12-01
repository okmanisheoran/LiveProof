import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  SCORING_CHALLENGE_COMPLETION_WEIGHT,
  SCORING_CONFIDENCE_THRESHOLD,
  SCORING_ENVIRONMENT_WEIGHT,
  SCORING_FACE_CONTINUITY_WEIGHT,
  SCORING_NATURAL_MOTION_WEIGHT,
  SCORING_RESPONSE_LATENCY_WEIGHT,
  SESSION_CHALLENGE_TIMEOUT_MS,
} from '../core/config'
import type {
  AntiSpoofFlag,
  AntiSpoofFlagCode,
} from '../core/antiSpoof'
import type { SessionChallenge } from '../core/challengeEngine'
import type {
  ScoringBreakdown,
  ScoringMetric,
} from '../core/scoring'
import { db, type Attempt, type AttemptInput } from '../store/db'

interface MetricScore {
  challengeCompletion: number
  responseLatency: number
  faceContinuity: number
  naturalMotion: number
  environmentQuality: number
}

type DemoFailureType =
  | 'timeout'
  | 'multiFace'
  | 'noMotion'
  | 'faceLost'
  | 'lowConfidence'

interface FailureData {
  reason: string
  flagCode?: AntiSpoofFlagCode
  flagMessage?: string
}

const DEMO_FAILURES: Record<number, DemoFailureType> = {
  3: 'timeout',
  7: 'multiFace',
  10: 'timeout',
  14: 'noMotion',
  18: 'faceLost',
  21: 'timeout',
  25: 'multiFace',
  28: 'lowConfidence',
}

const FAILURE_DATA: Record<DemoFailureType, FailureData> = {
  timeout: {
    reason: 'Challenge timed out. Please try again.',
  },
  multiFace: {
    reason:
      'Critical anti-spoof flags: More than one face was present for over 0.5 seconds.',
    flagCode: 'MULTI_FACE',
    flagMessage: 'More than one face was present for over 0.5 seconds.',
  },
  noMotion: {
    reason:
      'Critical anti-spoof flags: Face landmarks showed almost no movement for 3 seconds.',
    flagCode: 'NO_MOTION',
    flagMessage:
      'Face landmarks showed almost no movement for 3 seconds.',
  },
  faceLost: {
    reason:
      'Critical anti-spoof flags: No face was detected for at least 1.5 seconds.',
    flagCode: 'FACE_LOST_LONG',
    flagMessage: 'No face was detected for at least 1.5 seconds.',
  },
  lowConfidence: {
    reason: 'Confidence fell below the pass threshold.',
  },
}

const DEMO_CHALLENGE_SETS: SessionChallenge[][] = [
  [
    { type: 'BLINK_2' },
    { type: 'TURN_LEFT' },
    { type: 'READ_DIGITS', targetDigits: '4729' },
  ],
  [
    { type: 'SMILE' },
    { type: 'TURN_RIGHT' },
    { type: 'BLINK_2' },
  ],
  [
    { type: 'READ_DIGITS', targetDigits: '1836' },
    { type: 'TURN_LEFT' },
    { type: 'SMILE' },
  ],
  [
    { type: 'TURN_RIGHT' },
    { type: 'BLINK_2' },
    { type: 'READ_DIGITS', targetDigits: '9051' },
  ],
]

const SCORING_WEIGHTS: Record<ScoringMetric, number> = {
  challengeCompletion: SCORING_CHALLENGE_COMPLETION_WEIGHT,
  responseLatency: SCORING_RESPONSE_LATENCY_WEIGHT,
  faceContinuity: SCORING_FACE_CONTINUITY_WEIGHT,
  naturalMotion: SCORING_NATURAL_MOTION_WEIGHT,
  environmentQuality: SCORING_ENVIRONMENT_WEIGHT,
}

const VERDICT_COLORS = ['#22c55e', '#ef4444']
const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#111827',
  border: '1px solid #334155',
  borderRadius: '12px',
  boxShadow: '0 12px 30px rgba(0, 0, 0, 0.35)',
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10
}

function createBreakdown(scores: MetricScore): ScoringBreakdown {
  function createMetric(metric: ScoringMetric) {
    return {
      score: scores[metric],
      weight: SCORING_WEIGHTS[metric],
      contribution: roundToOneDecimal(
        (scores[metric] * SCORING_WEIGHTS[metric]) / 100,
      ),
    }
  }

  return {
    challengeCompletion: createMetric('challengeCompletion'),
    responseLatency: createMetric('responseLatency'),
    faceContinuity: createMetric('faceContinuity'),
    naturalMotion: createMetric('naturalMotion'),
    environmentQuality: createMetric('environmentQuality'),
  }
}

function createDemoFlag(
  failureType: DemoFailureType | undefined,
  startedAt: number,
): AntiSpoofFlag[] {
  if (!failureType) {
    return []
  }

  const failure = FAILURE_DATA[failureType]
  if (!failure.flagCode || !failure.flagMessage) {
    return []
  }

  return [
    {
      code: failure.flagCode,
      severity: 'critical',
      message: failure.flagMessage,
      detectedAt: startedAt + 5000,
    },
  ]
}

function getDemoMetricScores(
  index: number,
  failureType: DemoFailureType | undefined,
  challengeCompletion: number,
): MetricScore {
  if (failureType === 'timeout') {
    return {
      challengeCompletion,
      responseLatency: 74,
      faceContinuity: 96,
      naturalMotion: 82,
      environmentQuality: 91,
    }
  }

  if (failureType === 'multiFace') {
    return {
      challengeCompletion,
      responseLatency: 89,
      faceContinuity: 66,
      naturalMotion: 84,
      environmentQuality: 92,
    }
  }

  if (failureType === 'noMotion') {
    return {
      challengeCompletion,
      responseLatency: 91,
      faceContinuity: 97,
      naturalMotion: 0,
      environmentQuality: 89,
    }
  }

  if (failureType === 'faceLost') {
    return {
      challengeCompletion,
      responseLatency: 82,
      faceContinuity: 64,
      naturalMotion: 86,
      environmentQuality: 88,
    }
  }

  if (failureType === 'lowConfidence') {
    return {
      challengeCompletion,
      responseLatency: 35,
      faceContinuity: 75,
      naturalMotion: 35,
      environmentQuality: 45,
    }
  }

  return {
    challengeCompletion,
    responseLatency: 78 + ((index * 7) % 20),
    faceContinuity: 91 + ((index * 3) % 10),
    naturalMotion: 62 + ((index * 11) % 34),
    environmentQuality: 74 + ((index * 5) % 26),
  }
}

function createDemoAttempts(): AttemptInput[] {
  return Array.from({ length: 30 }, (_, index) => {
    const failureType = DEMO_FAILURES[index]
    const challenges = DEMO_CHALLENGE_SETS[
      index % DEMO_CHALLENGE_SETS.length
    ].map((challenge): SessionChallenge => ({ ...challenge }))
    const failedChallengeIndex =
      failureType === 'timeout' ? index % challenges.length : -1
    const completedChallengeCount =
      failedChallengeIndex === -1
        ? challenges.length
        : failedChallengeIndex
    const challengeCompletion =
      (completedChallengeCount / challenges.length) * 100
    const started = new Date()
    started.setDate(started.getDate() - (29 - index))
    started.setHours(8 + (index % 10), (index * 13) % 60, 0, 0)
    const startedAt = started.getTime()
    const challengeResults = challenges.map((challenge, challengeIndex) => {
      const passed =
        failedChallengeIndex === -1 || challengeIndex < failedChallengeIndex
      const failed = challengeIndex === failedChallengeIndex
      const latencyMs = passed
        ? 1800 + ((index * 431 + challengeIndex * 613) % 3200)
        : failed
          ? SESSION_CHALLENGE_TIMEOUT_MS
          : null

      return {
        challenge,
        outcome: passed
          ? ('passed' as const)
          : failed
            ? ('failed' as const)
            : ('not completed' as const),
        latencyMs,
      }
    })
    const breakdown = createBreakdown(
      getDemoMetricScores(index, failureType, challengeCompletion),
    )
    const confidence = roundToOneDecimal(
      Object.values(breakdown).reduce(
        (total, metric) => total + metric.contribution,
        0,
      ),
    )
    const failure = failureType ? FAILURE_DATA[failureType] : null
    const failReason =
      failureType === 'lowConfidence'
        ? `Confidence ${confidence}% is below the ${SCORING_CONFIDENCE_THRESHOLD}% pass threshold.`
        : failure?.reason ?? null
    const challengeDurationMs = challengeResults.reduce(
      (total, result) => total + (result.latencyMs ?? 0),
      0,
    )

    return {
      startedAt,
      durationMs: challengeDurationMs + 1100 + ((index * 379) % 2400),
      challenges: challengeResults,
      flags: createDemoFlag(failureType, startedAt),
      confidence,
      breakdown,
      verdict: failureType ? 'FAIL' : 'PASS',
      failReason,
    }
  })
}

function getFailureReason(attempt: Attempt): string {
  const criticalFlag = attempt.flags.find(
    (flag) => flag.severity === 'critical',
  )

  if (criticalFlag) {
    switch (criticalFlag.code) {
      case 'MULTI_FACE':
        return 'Multiple faces'
      case 'FACE_LOST_LONG':
        return 'Face lost'
      case 'NO_MOTION':
        return 'No facial motion'
      default:
        return criticalFlag.code.replaceAll('_', ' ').toLowerCase()
    }
  }

  const reason = attempt.failReason?.toLowerCase() ?? ''
  if (reason.includes('timeout') || reason.includes('timed out')) {
    return 'Challenge timeout'
  }
  if (reason.includes('confidence')) {
    return 'Low confidence'
  }
  if (reason.includes('challenge')) {
    return 'Challenge incomplete'
  }
  if (reason.includes('camera') || reason.includes('face')) {
    return 'Camera or face issue'
  }
  return 'Other'
}

function formatDay(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: '2-digit',
  })
}

export function DashboardPage() {
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isAddingDemoData, setIsAddingDemoData] = useState(false)

  useEffect(() => {
    let isCurrent = true
    void db.attempts
      .orderBy('startedAt')
      .reverse()
      .toArray()
      .then((storedAttempts) => {
        if (isCurrent) {
          setAttempts(storedAttempts)
        }
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setErrorMessage(
            `Local dashboard data could not be loaded: ${
              error instanceof Error ? error.message : String(error)
            }`,
          )
        }
      })
      .finally(() => {
        if (isCurrent) {
          setIsLoading(false)
        }
      })

    return () => {
      isCurrent = false
    }
  }, [])

  const passCount = attempts.filter((attempt) => attempt.verdict === 'PASS').length
  const failCount = attempts.length - passCount
  const passRate =
    attempts.length === 0 ? 0 : (passCount / attempts.length) * 100
  const averageConfidence =
    attempts.length === 0
      ? 0
      : attempts.reduce((total, attempt) => total + attempt.confidence, 0) /
        attempts.length
  const latestAttempt = attempts[0]

  const attemptsByDay = useMemo(() => {
    const days = new Map<
      string,
      { date: string; attempts: number; passed: number; failed: number }
    >()

    for (const attempt of attempts) {
      const date = new Date(attempt.startedAt).toISOString().slice(0, 10)
      const day = days.get(date) ?? {
        date: formatDay(attempt.startedAt),
        attempts: 0,
        passed: 0,
        failed: 0,
      }
      day.attempts += 1
      if (attempt.verdict === 'PASS') {
        day.passed += 1
      } else {
        day.failed += 1
      }
      days.set(date, day)
    }

    return [...days.entries()]
      .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
      .map(([, day]) => day)
  }, [attempts])

  const failureReasons = useMemo(() => {
    const reasons = new Map<string, number>()

    for (const attempt of attempts) {
      if (attempt.verdict !== 'FAIL') {
        continue
      }
      const reason = getFailureReason(attempt)
      reasons.set(reason, (reasons.get(reason) ?? 0) + 1)
    }

    return [...reasons.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason))
      .slice(0, 5)
  }, [attempts])

  const verdictData = [
    { name: 'Pass', value: passCount },
    { name: 'Fail', value: failCount },
  ]
  const visibleVerdictData = verdictData.filter((verdict) => verdict.value > 0)
  const metricCards = [
    {
      label: 'Total attempts',
      value: attempts.length,
      detail: `${passCount} passed · ${failCount} failed`,
      accent: 'border-t-[#60a5fa]',
    },
    {
      label: 'Pass rate',
      value: `${passRate.toFixed(1)}%`,
      detail: `${passCount} successful verifications`,
      accent: 'border-t-[#22c55e]',
    },
    {
      label: 'Average confidence',
      value: `${averageConfidence.toFixed(1)}%`,
      detail: 'Across all recorded attempts',
      accent: 'border-t-[#a78bfa]',
    },
    {
      label: 'Failed attempts',
      value: failCount,
      detail:
        attempts.length > 0
          ? `${((failCount / attempts.length) * 100).toFixed(1)}% of total attempts`
          : 'No failed attempts',
      accent: 'border-t-[#ef4444]',
    },
  ]

  async function loadDemoData() {
    setIsAddingDemoData(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      await db.attempts.bulkAdd(createDemoAttempts())
      const storedAttempts = await db.attempts
        .orderBy('startedAt')
        .reverse()
        .toArray()
      setAttempts(storedAttempts)
      setSuccessMessage('Added 30 demo attempts to this browser.')
    } catch (error) {
      setErrorMessage(
        `Demo attempts could not be added locally: ${
          error instanceof Error ? error.message : String(error)
        }`,
      )
    } finally {
      setIsAddingDemoData(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-7 px-4 py-8 text-white sm:px-6 lg:py-10">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#7dd3c7]">
            Verification analytics
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Dashboard
          </h1>
          <p className="mt-2 text-sm text-[#94a3b8]">
            A statistical overview of attempts stored on this device.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDemoData()}
          disabled={isAddingDemoData}
          className="min-h-10 rounded-lg border border-[#334155] bg-[#151d2b] px-4 py-2 text-sm font-semibold text-[#e2e8f0] transition hover:border-[#52647e] hover:bg-[#1b2636] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7dd3c7] disabled:cursor-wait disabled:opacity-60"
        >
          {isAddingDemoData ? 'Adding demo data...' : 'Load demo data'}
        </button>
      </header>

      {errorMessage && (
        <p
          role="alert"
          className="rounded-xl border border-[#7f1d1d] bg-[#2a1418] px-4 py-3 text-sm text-[#fca5a5]"
        >
          {errorMessage}
        </p>
      )}
      {successMessage && (
        <p
          role="status"
          className="rounded-xl border border-[#14532d] bg-[#10251b] px-4 py-3 text-sm text-[#86efac]"
        >
          {successMessage}
        </p>
      )}
      {isLoading ? (
        <p role="status" className="text-sm text-[#94a3b8]">
          Loading dashboard...
        </p>
      ) : (
        <>
          <section
            aria-label="Attempt totals"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            {metricCards.map(({ label, value, detail, accent }) => (
              <article
                key={label}
                className={`rounded-xl border border-[#263244] border-t-2 bg-[#111827] p-5 shadow-sm transition hover:border-[#3b4b63] ${accent}`}
              >
                <h2 className="text-sm font-medium text-[#94a3b8]">{label}</h2>
                <p className="mt-3 text-3xl font-semibold tracking-tight text-white">
                  {value}
                </p>
                <p className="mt-2 text-xs text-[#94a3b8]">{detail}</p>
              </article>
            ))}
          </section>

          <section
            aria-label="Daily verification outcomes"
            className="rounded-2xl border border-[#263244] bg-[#111827] p-5 shadow-sm sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-white">Daily outcomes</h2>
                <p className="mt-1 text-sm text-[#94a3b8]">
                  Passed and failed verification attempts over time
                </p>
              </div>
              <span className="rounded-full border border-[#334155] px-3 py-1 text-xs font-medium text-[#94a3b8]">
                {attempts.length} total
              </span>
            </div>
            {attemptsByDay.length > 0 ? (
              <div className="mt-5 h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={attemptsByDay}
                    margin={{ top: 12, right: 18, bottom: 4, left: -16 }}
                  >
                    <CartesianGrid
                      stroke="#263244"
                      strokeDasharray="3 6"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="date"
                      minTickGap={24}
                      tick={{ fill: '#94a3b8', fontSize: 12 }}
                      axisLine={{ stroke: '#334155' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#94a3b8', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      labelStyle={{ color: '#e2e8f0', marginBottom: 4 }}
                      cursor={{ stroke: '#475569', strokeDasharray: '4 4' }}
                    />
                    <Legend
                      wrapperStyle={{ color: '#cbd5e1', fontSize: 12 }}
                      iconType="circle"
                    />
                    <Line
                      type="monotone"
                      dataKey="passed"
                      name="Passed"
                      stroke="#22c55e"
                      strokeWidth={2.5}
                      strokeDasharray="5 5"
                      dot={{ r: 3, fill: '#22c55e', strokeWidth: 0 }}
                      activeDot={{ r: 5, fill: '#22c55e', stroke: '#dcfce7' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="failed"
                      name="Failed"
                      stroke="#ef4444"
                      strokeWidth={2.5}
                      strokeDasharray="5 5"
                      dot={{ r: 3, fill: '#ef4444', strokeWidth: 0 }}
                      activeDot={{ r: 5, fill: '#ef4444', stroke: '#fee2e2' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-16 text-center text-sm text-[#94a3b8]">
                No attempts yet. Load demo data or complete a verification.
              </p>
            )}
          </section>

          <div className="grid gap-5 xl:grid-cols-2">
            <section
              aria-label="Verdict distribution"
              className="rounded-2xl border border-[#263244] bg-[#111827] p-5 shadow-sm sm:p-6"
            >
              <h2 className="font-semibold text-white">Verdict distribution</h2>
              <p className="mt-1 text-sm text-[#94a3b8]">
                Share of passed and failed attempts
              </p>
              {attempts.length > 0 ? (
                <div className="relative mt-3 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={visibleVerdictData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={62}
                        outerRadius={94}
                        paddingAngle={3}
                      >
                        {visibleVerdictData.map((entry) => (
                          <Cell
                            key={entry.name}
                            fill={entry.name === 'Pass' ? VERDICT_COLORS[0] : VERDICT_COLORS[1]}
                            stroke="none"
                          />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-8">
                    <span className="text-2xl font-semibold text-white">
                      {attempts.length}
                    </span>
                    <span className="text-xs text-[#94a3b8]">attempts</span>
                  </div>
                  <ul
                    aria-label="Verdict counts"
                    className="absolute bottom-1 left-1/2 flex -translate-x-1/2 items-center gap-5 whitespace-nowrap text-xs text-[#cbd5e1]"
                  >
                    {verdictData.map(({ name, value }) => (
                      <li key={name} className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={`h-2.5 w-2.5 rounded-full ${
                            name === 'Pass' ? 'bg-[#22c55e]' : 'bg-[#ef4444]'
                          }`}
                        />
                        {name}: {value}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="py-16 text-center text-sm text-[#94a3b8]">
                  Verdict data will appear after the first attempt.
                </p>
              )}
            </section>

            <section
              aria-label="Leading failure reasons"
              className="rounded-2xl border border-[#263244] bg-[#111827] p-5 shadow-sm sm:p-6"
            >
              <h2 className="font-semibold text-white">Leading failure reasons</h2>
              <p className="mt-1 text-sm text-[#94a3b8]">
                Most common causes across failed attempts
              </p>
              {failureReasons.length > 0 ? (
                <div className="mt-3 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={failureReasons}
                      layout="vertical"
                      margin={{ top: 8, right: 20, bottom: 4, left: 8 }}
                    >
                      <CartesianGrid
                        stroke="#263244"
                        strokeDasharray="3 6"
                        horizontal={false}
                      />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fill: '#94a3b8', fontSize: 12 }}
                        axisLine={{ stroke: '#334155' }}
                        tickLine={false}
                      />
                      <YAxis
                        dataKey="reason"
                        type="category"
                        width={132}
                        tick={{ fill: '#cbd5e1', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={CHART_TOOLTIP_STYLE}
                        cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                      />
                      <Bar
                        dataKey="count"
                        name="Failed attempts"
                        fill="#ef4444"
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="py-16 text-center text-sm text-[#94a3b8]">
                  Failure reasons will appear when an attempt fails.
                </p>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-[#263244] bg-[#111827] p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-white">Latest attempt</h2>
                <p className="mt-1 text-sm text-[#94a3b8]">
                  Most recent verification result
                </p>
              </div>
            {latestAttempt ? (
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <time
                    dateTime={new Date(latestAttempt.startedAt).toISOString()}
                    className="text-[#94a3b8]"
                  >
                    {new Date(latestAttempt.startedAt).toLocaleString()}
                  </time>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      latestAttempt.verdict === 'PASS'
                        ? 'border-[#14532d] bg-[#10251b] text-[#86efac]'
                        : 'border-[#7f1d1d] bg-[#2a1418] text-[#fca5a5]'
                    }`}
                  >
                    {latestAttempt.verdict}
                  </span>
                  <span className="font-medium text-white">
                    {latestAttempt.confidence.toFixed(1)}% confidence
                  </span>
                </div>
            ) : (
                <p className="text-sm text-[#94a3b8]">
                  No attempts have been recorded yet.
                </p>
            )}
            </div>
          </section>
        </>
      )}
    </main>
  )
}
