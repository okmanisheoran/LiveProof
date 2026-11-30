const UINT32_RANGE = 0x1_0000_0000

export function secureInt(maxExclusive: number): number {
  if (
    !Number.isSafeInteger(maxExclusive) ||
    maxExclusive < 1 ||
    maxExclusive > UINT32_RANGE
  ) {
    throw new RangeError('maxExclusive must be an integer from 1 to 2^32.')
  }

  const cryptoApi = globalThis.crypto
  if (!cryptoApi?.getRandomValues) {
    throw new Error('Secure browser randomness is unavailable.')
  }

  const rejectionLimit = UINT32_RANGE - (UINT32_RANGE % maxExclusive)
  const randomValue = new Uint32Array(1)

  do {
    cryptoApi.getRandomValues(randomValue)
  } while (randomValue[0] >= rejectionLimit)

  return randomValue[0] % maxExclusive
}

export function secureShuffle<T>(items: readonly T[]): T[] {
  const shuffled = [...items]

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = secureInt(index + 1)
    const currentItem = shuffled[index]
    shuffled[index] = shuffled[swapIndex]
    shuffled[swapIndex] = currentItem
  }

  return shuffled
}

export function secureDigits(length: number): string {
  if (!Number.isSafeInteger(length) || length < 0) {
    throw new RangeError('length must be a non-negative integer.')
  }

  let digits = ''
  for (let index = 0; index < length; index += 1) {
    digits += secureInt(10)
  }

  return digits
}
