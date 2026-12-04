import { describe, expect, it } from 'vitest'
import {
  PulseAmplitude,
  analyserAmplitude,
  mediaStreamAmplitude,
  silentAmplitude,
  switchAmplitude,
} from '../src/index.ts'
import type { AnalyserLike } from '../src/index.ts'

/** An analyser with fixed bytes, as the Web Audio AnalyserNode gives them. */
function fakeAnalyser(time: number[], frequency: number[]): AnalyserLike {
  return {
    fftSize: time.length,
    frequencyBinCount: frequency.length,
    getByteTimeDomainData: (out: Uint8Array) => out.set(time.slice(0, out.length)),
    getByteFrequencyData: (out: Uint8Array) => out.set(frequency.slice(0, out.length)),
  }
}

describe('analyserAmplitude', () => {
  it('gives 0 for silence (each sample at the middle, 128)', () => {
    const source = analyserAmplitude(fakeAnalyser([128, 128, 128, 128], [0, 0]))
    expect(source.level()).toBe(0)
  })

  it('gives 1 for a full square wave, and stays in 0 to 1', () => {
    const source = analyserAmplitude(fakeAnalyser([255, 0, 255, 0], [0, 0]))
    expect(source.level()).toBeCloseTo(1, 1)
  })

  it('gives the level of a half wave', () => {
    const source = analyserAmplitude(fakeAnalyser([192, 64, 192, 64], [0, 0]))
    expect(source.level()).toBeCloseTo(0.5, 1)
  })

  it('averages the frequency bins into bands from 0 to 1', () => {
    const source = analyserAmplitude(fakeAnalyser([128, 128], [255, 255, 0, 51]))
    expect(source.bands(2)).toEqual([1, 0.1])
  })

  it('samples the wave from -1 to 1', () => {
    const source = analyserAmplitude(fakeAnalyser([128, 255, 128, 0], [0]))
    const wave = source.waveform(4)
    expect(wave[0]).toBe(0)
    expect(wave[1]).toBeCloseTo(1, 1)
    expect(wave[3]).toBe(-1)
  })
})

describe('the other sources', () => {
  it('silentAmplitude gives zeros', () => {
    expect(silentAmplitude.level()).toBe(0)
    expect(silentAmplitude.bands(3)).toEqual([0, 0, 0])
    expect(silentAmplitude.waveform(2)).toEqual([0, 0])
  })

  it('switchAmplitude reads the source that the function picks now', () => {
    let loud = false
    const one = analyserAmplitude(fakeAnalyser([255, 0], [255]))
    const source = switchAmplitude(() => (loud ? one : silentAmplitude))
    expect(source.level()).toBe(0)
    loud = true
    expect(source.level()).toBeCloseTo(1, 1)
    expect(source.bands(1)).toEqual([1])
  })

  it('PulseAmplitude goes up on a pulse and goes down in time', () => {
    let now = 0
    const pulse = new PulseAmplitude({ decayMs: 200, now: () => now })
    expect(pulse.level()).toBe(0)
    pulse.pulse(0.8)
    expect(pulse.level()).toBeCloseTo(0.8)
    now = 100
    expect(pulse.level()).toBeCloseTo(0.4)
    expect(pulse.bands(2)).toHaveLength(2)
    now = 300
    expect(pulse.level()).toBe(0)
  })

  it('mediaStreamAmplitude connects the stream to an analyser and closes it', () => {
    const calls: string[] = []
    const analyser = { ...fakeAnalyser([255, 0], [0]), smoothingTimeConstant: 0 }
    const context = {
      createAnalyser: () => analyser,
      createMediaStreamSource: () => ({
        connect: () => calls.push('connect'),
        disconnect: () => calls.push('disconnect'),
      }),
    }
    const source = mediaStreamAmplitude(context, {} as MediaStream)
    expect(source.level()).toBeCloseTo(1, 1)
    source.close()
    expect(calls).toEqual(['connect', 'disconnect'])
  })
})
