import assert from 'node:assert/strict'
import test from 'node:test'
import {
  calculateMatchPercentage,
  createSpeechMatcher,
  normalizeSpokenDigits,
} from './speech.ts'

class FakeRecognizer {
  static instances = []

  constructor(sampleRate, grammar) {
    this.sampleRate = sampleRate
    this.grammar = grammar
    this.listeners = new Map()
    this.removed = false
    FakeRecognizer.instances.push(this)
  }

  on(event, listener) {
    this.listeners.set(event, listener)
  }

  acceptWaveform() {}

  remove() {
    this.removed = true
  }

  emit(event, message) {
    this.listeners.get(event)?.(message)
  }
}

class FakeAudioContext {
  sampleRate = 48_000
  state = 'running'
  destination = {}
  closed = false

  resume() {
    return Promise.resolve()
  }

  createMediaStreamSource() {
    return createFakeNode()
  }

  createScriptProcessor() {
    return { ...createFakeNode(), onaudioprocess: null }
  }

  createGain() {
    return { ...createFakeNode(), gain: { value: 1 } }
  }

  close() {
    this.closed = true
    this.state = 'closed'
    return Promise.resolve()
  }
}

function createFakeNode() {
  return {
    connect() {},
    disconnect() {},
  }
}

function createFakeRuntime({ requestMicrophone, loadModel } = {}) {
  const tracks = [{ stopped: false, stop() { this.stopped = true } }]
  const stream = { getTracks: () => tracks }
  const audioContext = new FakeAudioContext()
  const model = {
    KaldiRecognizer: FakeRecognizer,
    terminated: false,
    terminate() {
      this.terminated = true
    },
  }
  return {
    audioContext,
    model,
    stream,
    tracks,
    runtime: {
      createAudioContext: () => audioContext,
      requestMicrophone:
        requestMicrophone ?? (() => Promise.resolve(stream)),
      loadModel: loadModel ?? (() => Promise.resolve(model)),
    },
  }
}

test('normalizes spoken digits and calculates a transcription match', () => {
  assert.equal(normalizeSpokenDigits('One, two, oh, nine'), '1209')
  assert.equal(calculateMatchPercentage('1209', '1209'), 100)
  assert.equal(calculateMatchPercentage('1209', '129'), 75)
})

test('loads local speech recognition, transcribes, and releases microphone resources', async () => {
  FakeRecognizer.instances = []
  const { audioContext, model, tracks, runtime } = createFakeRuntime()
  const matcher = createSpeechMatcher(runtime)
  const states = []

  matcher.start('1234', (state) => states.push(state))
  assert.equal(states[0].status, 'loading')
  await new Promise((resolve) => setImmediate(resolve))

  const recognizer = FakeRecognizer.instances[0]
  assert.equal(states.at(-1).status, 'listening')
  assert.equal(recognizer.sampleRate, 48_000)
  assert.ok(JSON.parse(recognizer.grammar).includes('four'))

  recognizer.emit('partialresult', {
    event: 'partialresult',
    result: { partial: 'one two three four', partial_result: [] },
  })
  assert.equal(states.at(-1).status, 'matched')
  assert.equal(states.at(-1).normalizedTranscript, '1234')
  assert.equal(states.at(-1).matchPercentage, 100)

  matcher.stop()
  assert.equal(recognizer.removed, true)
  assert.equal(model.terminated, true)
  assert.equal(tracks[0].stopped, true)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(audioContext.closed, true)
})

test('reports microphone permission errors without loading the model', async () => {
  const error = new Error('Permission denied')
  error.name = 'NotAllowedError'
  let modelRequested = false
  const { runtime } = createFakeRuntime({
    requestMicrophone: () => Promise.reject(error),
    loadModel: () => {
      modelRequested = true
      return Promise.reject(new Error('Should not load'))
    },
  })
  const matcher = createSpeechMatcher(runtime)
  const states = []

  matcher.start('1234', (state) => states.push(state))
  await new Promise((resolve) => setImmediate(resolve))

  assert.equal(states.at(-1).status, 'denied')
  assert.match(states.at(-1).message, /Microphone permission was denied/)
  assert.equal(modelRequested, false)
  matcher.stop()
})

test('reports local model load failures and releases the microphone', async () => {
  const { audioContext, tracks, runtime } = createFakeRuntime({
    loadModel: () => Promise.reject(new Error('Model fetch failed')),
  })
  const matcher = createSpeechMatcher(runtime)
  const states = []

  matcher.start('1234', (state) => states.push(state))
  await new Promise((resolve) => setImmediate(resolve))

  assert.equal(states.at(-1).status, 'unavailable')
  assert.match(states.at(-1).message, /Model fetch failed/)
  assert.equal(tracks[0].stopped, true)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(audioContext.closed, true)
})

test('cancels a pending local model load when recognition stops', async () => {
  let modelLoadSignal
  const { audioContext, tracks, runtime } = createFakeRuntime({
    loadModel: (signal) => {
      modelLoadSignal = signal
      return new Promise((resolve, reject) => {
        signal.addEventListener(
          'abort',
          () => reject(new DOMException('Cancelled', 'AbortError')),
          { once: true },
        )
      })
    },
  })
  const matcher = createSpeechMatcher(runtime)
  matcher.start('1234', () => {})
  await new Promise((resolve) => setImmediate(resolve))

  assert.ok(modelLoadSignal)
  matcher.stop()

  assert.equal(modelLoadSignal.aborted, true)
  assert.equal(tracks[0].stopped, true)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(audioContext.closed, true)
})
