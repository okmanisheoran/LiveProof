import Dexie, { type Table } from 'dexie'
import type { AntiSpoofFlag } from '../core/antiSpoof'
import type { SessionChallenge } from '../core/challengeEngine'
import type { ScoringBreakdown } from '../core/scoring'

export type AttemptChallengeOutcome = 'passed' | 'failed' | 'not completed'

export interface AttemptChallenge {
  challenge: SessionChallenge
  outcome: AttemptChallengeOutcome
  latencyMs: number | null
}

export interface AttemptInput {
  startedAt: number
  durationMs: number
  challenges: AttemptChallenge[]
  flags: AntiSpoofFlag[]
  confidence: number
  breakdown: ScoringBreakdown
  verdict: 'PASS' | 'FAIL'
  failReason: string | null
}

export interface Attempt extends AttemptInput {
  id: number
}

class LiveProofDatabase extends Dexie {
  attempts!: Table<Attempt, number, AttemptInput>

  constructor() {
    super('liveproof-local')
    this.version(1).stores({
      attempts: '++id, startedAt, verdict',
    })
  }
}

export const db = new LiveProofDatabase()
