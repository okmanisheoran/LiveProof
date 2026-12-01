import workerUrl from '@lichess-org/vosk-browser/dist/vosk.worker.js?url'
import wasmUrl from '@lichess-org/vosk-browser/dist/vosk.wasm?url'
import { createSpeechMatcher } from './speech'

const MODEL_URL =
  'https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-in-0.4.tar.gz'

export function createVoskSpeechMatcher() {
  return createSpeechMatcher({
    createAudioContext: () => new AudioContext(),
    requestMicrophone: () =>
      navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      }),
    async loadModel(signal) {
      const { VoskClient } = await import('@lichess-org/vosk-browser')
      if (signal.aborted) {
        throw new DOMException('Speech model loading was cancelled.', 'AbortError')
      }

      const client = new VoskClient({
        modelUrl: MODEL_URL,
        workerUrl,
        wasmUrl,
      })

      return new Promise((resolve, reject) => {
        let settled = false
        const removeAbortListener = () =>
          signal.removeEventListener('abort', handleAbort)
        const terminateClient = () => {
          try {
            client.terminate()
          } catch (error) {
            console.error('Could not terminate the local speech model.', error)
          }
        }
        const handleAbort = () => {
          if (settled) return
          settled = true
          removeAbortListener()
          terminateClient()
          reject(
            new DOMException(
              'Speech model loading was cancelled.',
              'AbortError',
            ),
          )
        }

        const fail = (error: Error) => {
          if (settled) return
          settled = true
          removeAbortListener()
          terminateClient()
          reject(error)
        }

        signal.addEventListener('abort', handleAbort, { once: true })
        if (signal.aborted) {
          handleAbort()
          return
        }

        client.on('load', (message) => {
          if (message.event !== 'load') return
          if (message.result) {
            if (settled) return
            settled = true
            removeAbortListener()
            resolve(client)
          } else {
            fail(new Error('The offline speech model could not be loaded.'))
          }
        })
        client.on('error', (message) => {
          if (message.event !== 'error') return
          fail(new Error(message.error))
        })
      })
    },
  })
}
