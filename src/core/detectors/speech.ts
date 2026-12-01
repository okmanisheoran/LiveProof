import { SPEECH_MATCH_THRESHOLD_PERCENT } from '../config.ts'
import type {
  KaldiRecognizer,
  VoskClient,
} from '@lichess-org/vosk-browser'

export type SpeechRecognitionStatus =
  | 'idle'
  | 'loading'
  | 'listening'
  | 'matched'
  | 'unavailable'
  | 'denied'

export interface SpeechRecognitionState {
  status: SpeechRecognitionStatus
  transcript: string
  normalizedTranscript: string
  matchPercentage: number
  message?: string
}

export interface SpeechRuntime {
  createAudioContext(): AudioContext
  requestMicrophone(): Promise<MediaStream>
  loadModel(signal: AbortSignal): Promise<VoskClient>
}

type SpeechFailureStage = 'audio' | 'microphone' | 'model' | 'recognizer'

const SPOKEN_DIGITS: Record<string, string> = {
  zero: '0',
  oh: '0',
  o: '0',
  one: '1',
  won: '1',
  two: '2',
  to: '2',
  too: '2',
  three: '3',
  four: '4',
  for: '4',
  fore: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  ate: '8',
  nine: '9',
}

const INITIAL_SPEECH_STATE: SpeechRecognitionState = {
  status: 'idle',
  transcript: '',
  normalizedTranscript: '',
  matchPercentage: 0,
}

const DIGIT_GRAMMAR = JSON.stringify([
  'zero',
  'oh',
  'o',
  'one',
  'won',
  'two',
  'to',
  'too',
  'three',
  'four',
  'for',
  'fore',
  'five',
  'six',
  'seven',
  'eight',
  'ate',
  'nine',
])

export function normalizeSpokenDigits(transcript: string): string {
  const tokens = transcript.toLowerCase().match(/[a-z]+|\d+/g) ?? []
  return tokens
    .map((token) => SPOKEN_DIGITS[token] ?? (/^\d+$/.test(token) ? token : ''))
    .join('')
}

export function calculateMatchPercentage(
  targetDigits: string,
  spokenDigits: string,
): number {
  if (!targetDigits || !spokenDigits) {
    return 0
  }

  const previousRow = Array.from(
    { length: spokenDigits.length + 1 },
    (_, index) => index,
  )

  for (let targetIndex = 1; targetIndex <= targetDigits.length; targetIndex += 1) {
    const currentRow = [targetIndex]
    for (
      let spokenIndex = 1;
      spokenIndex <= spokenDigits.length;
      spokenIndex += 1
    ) {
      const substitutionCost =
        targetDigits[targetIndex - 1] === spokenDigits[spokenIndex - 1] ? 0 : 1
      currentRow[spokenIndex] = Math.min(
        currentRow[spokenIndex - 1] + 1,
        previousRow[spokenIndex] + 1,
        previousRow[spokenIndex - 1] + substitutionCost,
      )
    }
    previousRow.splice(0, previousRow.length, ...currentRow)
  }

  const editDistance = previousRow[spokenDigits.length]
  const comparisonLength = Math.max(targetDigits.length, spokenDigits.length)
  return Math.round((1 - editDistance / comparisonLength) * 100)
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function isPermissionError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'NotAllowedError' || error.name === 'SecurityError')
  )
}

export function createSpeechMatcher(runtime: SpeechRuntime) {
  let generation = 0
  let model: VoskClient | null = null
  let recognizer: KaldiRecognizer | null = null
  let stream: MediaStream | null = null
  let audioContext: AudioContext | null = null
  let modelLoadController: AbortController | null = null
  let source: MediaStreamAudioSourceNode | null = null
  let processor: ScriptProcessorNode | null = null
  let silentOutput: GainNode | null = null

  function disconnect(node: AudioNode | null) {
    if (!node) return
    try {
      node.disconnect()
    } catch (error) {
      console.error('Could not disconnect the speech audio node.', error)
    }
  }

  function dispose() {
    const activeLoadController = modelLoadController
    modelLoadController = null
    activeLoadController?.abort()

    if (processor) processor.onaudioprocess = null
    disconnect(source)
    disconnect(processor)
    disconnect(silentOutput)

    const activeRecognizer = recognizer
    recognizer = null
    if (activeRecognizer) {
      try {
        activeRecognizer.remove()
      } catch (error) {
        console.error('Could not remove the speech recognizer.', error)
      }
    }

    const activeModel = model
    model = null
    if (activeModel) {
      try {
        activeModel.terminate()
      } catch (error) {
        console.error('Could not terminate the local speech model.', error)
      }
    }

    const activeStream = stream
    stream = null
    if (activeStream) {
      try {
        activeStream.getTracks().forEach((track) => track.stop())
      } catch (error) {
        console.error('Could not stop the speech microphone stream.', error)
      }
    }

    const activeContext = audioContext
    audioContext = null
    if (activeContext && activeContext.state !== 'closed') {
      void activeContext.close().catch((error: unknown) => {
        console.error('Could not close the speech audio context.', error)
      })
    }

    source = null
    processor = null
    silentOutput = null
  }

  function stop() {
    generation += 1
    dispose()
  }

  function start(
    targetDigits: string,
    onStateChange: (state: SpeechRecognitionState) => void,
  ) {
    stop()
    const activeGeneration = generation
    const normalizedTarget = normalizeSpokenDigits(targetDigits)
    if (!/^\d+$/.test(normalizedTarget)) {
      throw new Error('The read-digits challenge must contain digits.')
    }

    onStateChange({
      ...INITIAL_SPEECH_STATE,
      status: 'loading',
      message:
        'Loading the bundled offline speech model (about 38 MB). It is cached on this device after the first use; microphone audio stays on this device.',
    })

    try {
      audioContext = runtime.createAudioContext()
      const context = audioContext
      const contextReady = context.resume().then(
        () => ({ error: null }),
        (error: unknown) => ({ error }),
      )
      void initialize(
        activeGeneration,
        normalizedTarget,
        context,
        contextReady,
        onStateChange,
      )
    } catch (error) {
      reportFailure(
        activeGeneration,
        error,
        'audio',
        '',
        '',
        0,
        onStateChange,
      )
    }
  }

  function reportFailure(
    activeGeneration: number,
    error: unknown,
    stage: SpeechFailureStage,
    transcript: string,
    normalizedTranscript: string,
    matchPercentage: number,
    onStateChange: (state: SpeechRecognitionState) => void,
  ) {
    if (activeGeneration !== generation) return

    generation += 1
    dispose()
    const denied = stage === 'microphone' && isPermissionError(error)
    const reason = getErrorMessage(error)
    onStateChange({
      status: denied ? 'denied' : 'unavailable',
      transcript,
      normalizedTranscript,
      matchPercentage,
      message: denied
        ? 'Microphone permission was denied. Allow microphone access and retry; without it, speech cannot be checked.'
        : stage === 'microphone'
          ? `Microphone could not be started: ${reason}. Check microphone access and retry.`
          : stage === 'model'
            ? `The bundled offline speech model could not be loaded: ${reason}. Check your connection to LiveProof and retry.`
            : `Offline speech recognition could not start: ${reason}. Check browser audio support and retry.`,
    })
  }

  async function initialize(
    activeGeneration: number,
    normalizedTarget: string,
    context: AudioContext,
    contextReady: Promise<{ error: unknown | null }>,
    onStateChange: (state: SpeechRecognitionState) => void,
  ) {
    let latestTranscript = ''
    let latestNormalizedTranscript = ''
    let latestMatchPercentage = 0
    let finalizedTranscript = ''
    let failureStage: SpeechFailureStage = 'microphone'

    try {
      const nextStream = await runtime.requestMicrophone()
      if (activeGeneration !== generation) {
        nextStream.getTracks().forEach((track) => track.stop())
        return
      }
      stream = nextStream

      failureStage = 'audio'
      const contextResult = await contextReady
      if (contextResult.error !== null) {
        throw contextResult.error
      }

      failureStage = 'model'
      const loadController = new AbortController()
      modelLoadController = loadController
      const nextModel = await runtime.loadModel(loadController.signal)
      if (modelLoadController === loadController) {
        modelLoadController = null
      }
      if (activeGeneration !== generation) {
        nextModel.terminate()
        return
      }
      model = nextModel

      failureStage = 'recognizer'
      const nextRecognizer = new nextModel.KaldiRecognizer(
        context.sampleRate,
        DIGIT_GRAMMAR,
      )
      recognizer = nextRecognizer
      nextRecognizer.on('partialresult', (message) => {
        if (
          activeGeneration !== generation ||
          message.event !== 'partialresult'
        ) {
          return
        }

        updateTranscript(
          [finalizedTranscript, message.result.partial].filter(Boolean).join(' '),
        )
      })
      nextRecognizer.on('result', (message) => {
        if (activeGeneration !== generation || message.event !== 'result') {
          return
        }

        const finalPart = message.result.text.trim()
        if (finalPart) {
          finalizedTranscript = [finalizedTranscript, finalPart]
            .filter(Boolean)
            .join(' ')
        }
        updateTranscript(finalizedTranscript)
      })
      nextRecognizer.on('error', (message) => {
        if (message.event === 'error') {
          reportFailure(
            activeGeneration,
            new Error(message.error),
            'recognizer',
            latestTranscript,
            latestNormalizedTranscript,
            latestMatchPercentage,
            onStateChange,
          )
        }
      })

      failureStage = 'audio'
      const nextSource = context.createMediaStreamSource(nextStream)
      const nextProcessor = context.createScriptProcessor(4096, 1, 1)
      const nextSilentOutput = context.createGain()
      nextSilentOutput.gain.value = 0
      source = nextSource
      processor = nextProcessor
      silentOutput = nextSilentOutput

      nextProcessor.onaudioprocess = (event) => {
        if (
          activeGeneration !== generation ||
          recognizer !== nextRecognizer
        ) {
          return
        }
        try {
          nextRecognizer.acceptWaveform(event.inputBuffer)
        } catch (error) {
          reportFailure(
            activeGeneration,
            error,
            'recognizer',
            latestTranscript,
            latestNormalizedTranscript,
            latestMatchPercentage,
            onStateChange,
          )
        }
      }
      nextSource.connect(nextProcessor)
      nextProcessor.connect(nextSilentOutput)
      nextSilentOutput.connect(context.destination)

      if (activeGeneration !== generation) return

      onStateChange({
        ...INITIAL_SPEECH_STATE,
        status: 'listening',
      })
    } catch (error) {
      reportFailure(
        activeGeneration,
        error,
        failureStage,
        latestTranscript,
        latestNormalizedTranscript,
        latestMatchPercentage,
        onStateChange,
      )
    }

    function updateTranscript(transcript: string) {
      latestTranscript = transcript.trim()
      latestNormalizedTranscript = normalizeSpokenDigits(latestTranscript)
      latestMatchPercentage = calculateMatchPercentage(
        normalizedTarget,
        latestNormalizedTranscript,
      )
      onStateChange({
        status:
          latestMatchPercentage >= SPEECH_MATCH_THRESHOLD_PERCENT
            ? 'matched'
            : 'listening',
        transcript: latestTranscript,
        normalizedTranscript: latestNormalizedTranscript,
        matchPercentage: latestMatchPercentage,
      })
    }
  }

  return { start, stop }
}
