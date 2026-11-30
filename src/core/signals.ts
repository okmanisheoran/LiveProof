import type { FaceLandmarkerResult } from '@mediapipe/tasks-vision'
import {
  ANTI_SPOOF_MULTI_FACE_MIN_WIDTH,
  BRIGHTNESS_CANVAS_SIZE,
  BRIGHTNESS_SAMPLE_INTERVAL,
  SIGNAL_SMOOTHING_WINDOW,
} from './config'
import type { Signals } from '../types'
import type { NormalizedLandmark } from '@mediapipe/tasks-vision'

type SmoothedSignal = Exclude<
  keyof Signals,
  | 't'
  | 'brightnessValid'
  | 'eyeBlinkLeft'
  | 'eyeBlinkRight'
  | 'leftEar'
  | 'rightEar'
>

const SIGNAL_KEYS: SmoothedSignal[] = [
  'faceCount',
  'yaw',
  'pitch',
  'roll',
  'blinkScore',
  'jawOpen',
  'smile',
  'brightness',
  'fps',
  'faceCenterX',
  'faceCenterY',
  'faceHeight',
  'landmarkVariance',
]

function getFaceBounds(landmarks: NormalizedLandmark[] | undefined) {
  if (!landmarks?.length) {
    return null
  }

  let minX = landmarks[0].x
  let maxX = landmarks[0].x
  let minY = landmarks[0].y
  let maxY = landmarks[0].y

  for (const landmark of landmarks.slice(1)) {
    minX = Math.min(minX, landmark.x)
    maxX = Math.max(maxX, landmark.x)
    minY = Math.min(minY, landmark.y)
    maxY = Math.max(maxY, landmark.y)
  }

  return {
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
    height: maxY - minY,
    width: maxX - minX,
  }
}

function measureLandmarkVariance(
  result: FaceLandmarkerResult,
  previousLandmarks: Array<{ x: number; y: number }> | null,
  faceIndex: number,
): { variance: number; landmarks: Array<{ x: number; y: number }> | null } {
  const face = result.faceLandmarks[faceIndex]
  if (!face?.length) {
    return { variance: 0, landmarks: null }
  }

  const landmarks = face.map(({ x, y }) => ({ x, y }))
  if (!previousLandmarks || previousLandmarks.length !== landmarks.length) {
    return { variance: 0, landmarks }
  }

  const squaredDisplacement = landmarks.reduce((sum, landmark, index) => {
    const previous = previousLandmarks[index]
    return (
      sum +
      ((landmark.x - previous.x) ** 2 + (landmark.y - previous.y) ** 2) / 2
    )
  }, 0)

  return {
    variance: squaredDisplacement / landmarks.length,
    landmarks,
  }
}

function getBlendshapeScore(
  result: FaceLandmarkerResult,
  faceIndex: number,
  categoryName: string,
): number | undefined {
  const categories = result.faceBlendshapes[faceIndex]?.categories
  return categories?.find((category) => category.categoryName === categoryName)
    ?.score
}

function getEyeAspectRatio(
  landmarks: NormalizedLandmark[] | undefined,
  indexes: [number, number, number, number, number, number],
): number | undefined {
  if (!landmarks || indexes.some((index) => !landmarks[index])) {
    return undefined
  }

  const [p1, p2, p3, p4, p5, p6] = indexes.map((index) => landmarks[index])
  const distance = (first: NormalizedLandmark, second: NormalizedLandmark) =>
    Math.hypot(first.x - second.x, first.y - second.y)
  const horizontal = distance(p1, p4)
  if (horizontal === 0) {
    return undefined
  }

  return (
    (distance(p2, p6) + distance(p3, p5)) /
    (2 * horizontal)
  )
}

function getHeadRotation(result: FaceLandmarkerResult, faceIndex: number) {
  const matrix = result.facialTransformationMatrixes[faceIndex]
  if (!matrix) {
    return { yaw: 0, pitch: 0, roll: 0 }
  }
  if (matrix.rows !== 4 || matrix.columns !== 4 || matrix.data.length !== 16) {
    throw new Error('Expected a 4x4 facial transformation matrix.')
  }

  const valueAt = (row: number, column: number) =>
    matrix.data[column * 4 + row]
  const pitchRadians = Math.asin(
    Math.max(-1, Math.min(1, -valueAt(1, 2))),
  )
  const yawRadians = Math.atan2(valueAt(0, 2), valueAt(2, 2))
  const rollRadians = Math.atan2(valueAt(1, 0), valueAt(1, 1))
  const degreesPerRadian = 180 / Math.PI

  return {
    yaw: yawRadians * degreesPerRadian,
    pitch: pitchRadians * degreesPerRadian,
    roll: rollRadians * degreesPerRadian,
  }
}

function measureBrightness(
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement,
): number {
  context.drawImage(
    video,
    0,
    0,
    BRIGHTNESS_CANVAS_SIZE,
    BRIGHTNESS_CANVAS_SIZE,
  )
  const { data } = context.getImageData(
    0,
    0,
    BRIGHTNESS_CANVAS_SIZE,
    BRIGHTNESS_CANVAS_SIZE,
  )
  let luminanceSum = 0

  for (let index = 0; index < data.length; index += 4) {
    luminanceSum +=
      0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2]
  }

  return luminanceSum / (data.length / 4)
}

export function createSignalProcessor() {
  const canvas = document.createElement('canvas')
  canvas.width = BRIGHTNESS_CANVAS_SIZE
  canvas.height = BRIGHTNESS_CANVAS_SIZE
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) {
    throw new Error('Could not create the brightness sampling canvas.')
  }
  const brightnessContext = context

  const history: Record<SmoothedSignal, number[]> = {
    faceCount: [],
    yaw: [],
    pitch: [],
    roll: [],
    blinkScore: [],
    jawOpen: [],
    smile: [],
    brightness: [],
    fps: [],
    faceCenterX: [],
    faceCenterY: [],
    faceHeight: [],
    landmarkVariance: [],
  }
  let frameNumber = 0
  let brightness = 0
  let brightnessHasSample = false
  let previousLandmarks: Array<{ x: number; y: number }> | null = null
  let previousFaceIndex = -1

  function smooth(key: SmoothedSignal, value: number): number {
    const samples = history[key]
    samples.push(value)
    if (samples.length > SIGNAL_SMOOTHING_WINDOW) {
      samples.shift()
    }

    return samples.reduce((sum, sample) => sum + sample, 0) / samples.length
  }

  function process(
    result: FaceLandmarkerResult,
    video: HTMLVideoElement,
    timestamp: number,
    fps: number,
  ): Signals {
    frameNumber += 1
    if (frameNumber % BRIGHTNESS_SAMPLE_INTERVAL === 0) {
      brightness = measureBrightness(brightnessContext, video)
      if (!brightnessHasSample) {
        history.brightness.length = 0
      }
      brightnessHasSample = true
    }

    const faceBoundsByIndex = result.faceLandmarks.map(getFaceBounds)
    const largestFaceIndex = faceBoundsByIndex.reduce(
      (largestIndex, bounds, index) =>
        bounds &&
        (largestIndex < 0 ||
          bounds.width >
            (faceBoundsByIndex[largestIndex]?.width ?? Number.NEGATIVE_INFINITY))
          ? index
          : largestIndex,
      -1,
    )
    const faceBounds =
      largestFaceIndex >= 0 ? faceBoundsByIndex[largestFaceIndex] : null
    const eligibleFaceCount = faceBoundsByIndex.filter(
      (bounds) => bounds && bounds.width >= ANTI_SPOOF_MULTI_FACE_MIN_WIDTH,
    ).length
    const faceCount =
      largestFaceIndex < 0
        ? 0
        : Math.max(1, eligibleFaceCount)
    const faceLandmarks =
      largestFaceIndex >= 0
        ? result.faceLandmarks[largestFaceIndex]
        : undefined
    const rotation =
      largestFaceIndex >= 0
        ? getHeadRotation(result, largestFaceIndex)
        : { yaw: 0, pitch: 0, roll: 0 }
    const landmarkMotion =
      largestFaceIndex >= 0
        ? measureLandmarkVariance(
            result,
            previousFaceIndex === largestFaceIndex ? previousLandmarks : null,
            largestFaceIndex,
          )
        : { variance: 0, landmarks: null }
    previousLandmarks = landmarkMotion.landmarks
    previousFaceIndex = largestFaceIndex
    const leftBlendshape =
      largestFaceIndex >= 0
        ? getBlendshapeScore(result, largestFaceIndex, 'eyeBlinkLeft')
        : undefined
    const rightBlendshape =
      largestFaceIndex >= 0
        ? getBlendshapeScore(result, largestFaceIndex, 'eyeBlinkRight')
        : undefined
    const leftEar = getEyeAspectRatio(faceLandmarks, [33, 160, 158, 133, 153, 144])
    const rightEar = getEyeAspectRatio(faceLandmarks, [362, 385, 387, 263, 373, 380])
    const blinkScore =
      leftBlendshape !== undefined && rightBlendshape !== undefined
        ? (leftBlendshape + rightBlendshape) / 2
        : 0
    const signals: Signals = {
      t: timestamp,
      faceCount: Math.round(smooth('faceCount', faceCount)),
      yaw: smooth('yaw', rotation.yaw),
      pitch: smooth('pitch', rotation.pitch),
      roll: smooth('roll', rotation.roll),
      blinkScore: smooth('blinkScore', blinkScore),
      eyeBlinkLeft: leftBlendshape,
      eyeBlinkRight: rightBlendshape,
      leftEar,
      rightEar,
      jawOpen: smooth(
        'jawOpen',
        largestFaceIndex >= 0
          ? getBlendshapeScore(result, largestFaceIndex, 'jawOpen') ?? 0
          : 0,
      ),
      smile: smooth(
        'smile',
        largestFaceIndex >= 0
          ? ((getBlendshapeScore(result, largestFaceIndex, 'mouthSmileLeft') ??
              0) +
              (getBlendshapeScore(result, largestFaceIndex, 'mouthSmileRight') ??
                0)) /
              2
          : 0,
      ),
      brightness: smooth('brightness', brightness),
      fps: smooth('fps', fps),
      faceCenterX: smooth('faceCenterX', faceBounds?.centerX ?? 0.5),
      faceCenterY: smooth('faceCenterY', faceBounds?.centerY ?? 0.5),
      faceHeight: smooth('faceHeight', faceBounds?.height ?? 0),
      landmarkVariance: smooth('landmarkVariance', landmarkMotion.variance),
      brightnessValid: brightnessHasSample,
    }

    return signals
  }

  function reset() {
    frameNumber = 0
    brightness = 0
    brightnessHasSample = false
    previousLandmarks = null
    previousFaceIndex = -1
    for (const key of SIGNAL_KEYS) {
      history[key].length = 0
    }
  }

  return { process, reset }
}
