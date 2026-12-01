import {
  READ_DIGITS_FALLBACK_EVIDENCE_WEIGHT,
  SPEECH_MATCH_THRESHOLD_PERCENT,
} from '../config'
import type { Signals } from '../../types'
import { createMouthDetector } from './mouth'
import { createVoskSpeechMatcher } from './voskSpeech'
import type { SpeechRecognitionState } from './speech'
import type {
  Detector,
  DetectorChallenge,
  DetectorUpdate,
} from './types'

const INITIAL_SPEECH_STATE: SpeechRecognitionState = {
  status: 'idle',
  transcript: '',
  normalizedTranscript: '',
  matchPercentage: 0,
}

export function createReadDigitsDetector(
  onSpeechStateChange?: (state: SpeechRecognitionState) => void,
  options: { startSpeechRecognitionOnReset?: boolean } = {},
): Detector {
  const mouthDetector = createMouthDetector()
  const speechMatcher = createVoskSpeechMatcher()
  let speechState = INITIAL_SPEECH_STATE
  let targetDigits: string | null = null
  let passed = false

  function startSpeechRecognition() {
    if (!targetDigits) return

    speechState = INITIAL_SPEECH_STATE
    onSpeechStateChange?.(speechState)
    speechMatcher.start(targetDigits, (nextState) => {
      speechState = nextState
      onSpeechStateChange?.(nextState)
    })
  }

  return {
    reset(challenge: DetectorChallenge) {
      if (challenge.type !== 'readDigits') {
        throw new Error('Read-digits detector requires a read-digits challenge.')
      }

      speechMatcher.stop()
      mouthDetector.reset()
      passed = false
      targetDigits = challenge.targetDigits
      speechState = INITIAL_SPEECH_STATE
      onSpeechStateChange?.(speechState)
      if (options.startSpeechRecognitionOnReset !== false) {
        startSpeechRecognition()
      }
    },

    startSpeechRecognition,

    update(signals: Signals): DetectorUpdate {
      const mouthActivity = mouthDetector.update(signals)
      const speechUnavailable =
        speechState.status === 'unavailable' || speechState.status === 'denied'
      const speechMatched =
        speechState.matchPercentage >= SPEECH_MATCH_THRESHOLD_PERCENT

      if (mouthActivity.active && (speechMatched || speechUnavailable)) {
        passed = true
      }

      const speechProgress = speechUnavailable
        ? 1
        : Math.min(
            speechState.matchPercentage / SPEECH_MATCH_THRESHOLD_PERCENT,
            1,
          )
      const update: DetectorUpdate = {
        done: passed,
        progress: Math.min(mouthActivity.progress, speechProgress),
        evidence: {
          mouthVariance: mouthActivity.variance,
          mouthActivity: mouthActivity.active ? 1 : 0,
          speechMatchPercent: speechState.matchPercentage,
          evidenceWeight: speechUnavailable
            ? READ_DIGITS_FALLBACK_EVIDENCE_WEIGHT
            : 1,
        },
      }

      if (speechUnavailable) {
        update.flags = ['SPEECH_UNAVAILABLE']
      }
      if (passed) {
        update.passed = true
        update.progress = 1
      }
      return update
    },

    dispose() {
      speechMatcher.stop()
    },
  }
}
