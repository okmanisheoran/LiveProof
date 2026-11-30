import { SMILE_HOLD_MS, SMILE_THRESHOLD } from '../config'
import type {
  Detector,
  DetectorChallenge,
  DetectorUpdate,
} from './types'

export function createSmileDetector(): Detector {
  let heldSince: number | null = null
  let passed = false

  return {
    reset(challenge: DetectorChallenge) {
      if (challenge.type !== 'smile') {
        throw new Error('Smile detector requires a smile challenge.')
      }

      heldSince = null
      passed = false
    },

    update(signals): DetectorUpdate {
      if (!passed) {
        if (signals.smile > SMILE_THRESHOLD) {
          heldSince ??= signals.t
          passed = signals.t - heldSince >= SMILE_HOLD_MS
        } else {
          heldSince = null
        }
      }

      const heldDuration =
        heldSince === null ? 0 : Math.max(0, signals.t - heldSince)
      const update: DetectorUpdate = {
        done: passed,
        progress: Math.min(heldDuration / SMILE_HOLD_MS, 1),
        evidence: { smile: signals.smile, heldDurationMs: heldDuration },
      }
      if (passed) {
        update.passed = true
      }
      return update
    },
  }
}
