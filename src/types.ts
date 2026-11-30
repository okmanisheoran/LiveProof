export type CameraStatus = 'idle' | 'requesting' | 'ready' | 'error'

export type VisionStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface Signals {
  t: number
  faceCount: number
  yaw: number
  pitch: number
  roll: number
  blinkScore: number
  eyeBlinkLeft?: number
  eyeBlinkRight?: number
  leftEar?: number
  rightEar?: number
  jawOpen: number
  smile: number
  brightness: number
  fps: number
  faceCenterX?: number
  faceCenterY?: number
  faceHeight?: number
  landmarkVariance?: number
  brightnessValid?: boolean
}
