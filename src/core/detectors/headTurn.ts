import {
  HEAD_TURN_HOLD_MS,
  HEAD_TURN_THRESHOLD_DEGREES,
} from '../config'
import type {
  Detector,
  DetectorChallenge,
  DetectorUpdate,
  HeadTurnDirection,
} from './types'

export function createHeadTurnDetector(): Detector {
  let direction: HeadTurnDirection = 'left'
  let heldSince: number | null = null
  let passed = false

  return {
    reset(challenge: DetectorChallenge) {
      if (challenge.type !== 'headTurn') {
        throw new Error('Head-turn detector requires a head-turn challenge.')
      }

      direction = challenge.direction
      heldSince = null
      passed = false
    },

    update(signals): DetectorUpdate {
      const directionalYaw =
        direction === 'left' ? -signals.yaw : signals.yaw
      const isTurned =
        directionalYaw > HEAD_TURN_THRESHOLD_DEGREES

      if (!passed) {
        if (isTurned) {
          heldSince ??= signals.t
          passed = signals.t - heldSince >= HEAD_TURN_HOLD_MS
        } else {
          heldSince = null
        }
      }

      const progress = Math.min(
        Math.abs(signals.yaw) / HEAD_TURN_THRESHOLD_DEGREES,
        1,
      )
      const heldDuration =
        heldSince === null ? 0 : Math.max(0, signals.t - heldSince)
      const update: DetectorUpdate = {
        done: passed,
        progress,
        evidence: { yaw: signals.yaw, heldDurationMs: heldDuration },
      }
      if (passed) {
        update.passed = true
      }
      return update
    },
  }
}
