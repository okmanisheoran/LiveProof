import {
  MOUTH_ACTIVITY_VARIANCE_THRESHOLD,
  MOUTH_ACTIVITY_WINDOW_SIZE,
} from '../config'
import type { Signals } from '../../types'

export interface MouthActivity {
  active: boolean
  progress: number
  variance: number
}

export function createMouthDetector() {
  const jawSamples: number[] = []
  let active = false

  return {
    reset() {
      jawSamples.length = 0
      active = false
    },

    update(signals: Signals): MouthActivity {
      jawSamples.push(signals.jawOpen)
      if (jawSamples.length > MOUTH_ACTIVITY_WINDOW_SIZE) {
        jawSamples.shift()
      }

      const mean =
        jawSamples.reduce((sum, sample) => sum + sample, 0) / jawSamples.length
      const variance =
        jawSamples.reduce((sum, sample) => sum + (sample - mean) ** 2, 0) /
        jawSamples.length

      if (variance > MOUTH_ACTIVITY_VARIANCE_THRESHOLD) {
        active = true
      }

      return {
        active,
        progress: Math.min(variance / MOUTH_ACTIVITY_VARIANCE_THRESHOLD, 1),
        variance,
      }
    },
  }
}
