import { useEffect, useRef, useState } from 'react'

const preference = 'pozy-main-voice'
const correctionDelay = 1500
const correctionGap = 6000
const cueGap = 700

const stagePassed = 'Tahap selesai.'
const posePassed = 'Latihan pose selesai. Bagus!'
export const missingBodyMessage = 'Pastikan seluruh tubuh terlihat di kamera.'

function hasSpeech() {
  return typeof window.speechSynthesis?.speak === 'function' && typeof window.SpeechSynthesisUtterance === 'function'
}

function speak(text: string, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted || !hasSpeech()) return Promise.resolve(false)
  return new Promise(resolve => {
    const voice = new SpeechSynthesisUtterance(text)
    voice.lang = 'id-ID'
    voice.voice = window.speechSynthesis.getVoices().find(item => /^id(?:[-_]|$)/i.test(item.lang)) || null
    function finish(ok: boolean) {
      window.clearTimeout(limit)
      signal.removeEventListener('abort', stop)
      voice.onend = voice.onerror = null
      resolve(ok)
    }
    function stop() {
      finish(false)
      window.speechSynthesis.cancel()
    }
    const limit = window.setTimeout(stop, 20000)
    voice.onend = () => finish(true)
    voice.onerror = () => finish(false)
    signal.addEventListener('abort', stop, { once: true })
    try {
      window.speechSynthesis.speak(voice)
    } catch {
      finish(false)
    }
  })
}

function pause(ms: number, signal: AbortSignal) {
  if (signal.aborted) return Promise.resolve()
  return new Promise<void>(resolve => {
    const timer = window.setTimeout(finish, ms)
    function finish() {
      window.clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    signal.addEventListener('abort', finish, { once: true })
  })
}

export function useTrainingVoice(stepId: string, instruction: string, correction: string) {
  const [enabled, setEnabled] = useState(() => localStorage.getItem(preference) === 'on')
  const supported = hasSpeech()
  const [failed, setFailed] = useState(false)
  const active = enabled && supported && !failed
  const speaking = useRef(false)
  const nextCueAt = useRef(0)
  const lastCorrectionEnd = useRef(-Infinity)
  const lastStep = useRef(stepId)

  useEffect(() => {
    const stepped = lastStep.current !== stepId
    lastStep.current = stepId
    if (!active) return
    const controller = new AbortController()
    const { signal } = controller
    speaking.current = true
    async function announce() {
      if (stepped) {
        const played = await speak(stagePassed, signal)
        if (!played || signal.aborted) {
          if (!signal.aborted) setFailed(true)
          return
        }
        await pause(cueGap, signal)
      }
      if (signal.aborted) return
      const played = await speak(instruction, signal)
      if (!signal.aborted) {
        if (!played) setFailed(true)
        speaking.current = false
        nextCueAt.current = performance.now() + cueGap
      }
    }
    void announce()
    return () => {
      controller.abort()
      speaking.current = false
    }
  }, [active, stepId, instruction])

  useEffect(() => {
    if (!active || !correction) return
    const controller = new AbortController()
    const { signal } = controller
    let timer = 0
    let playing = false
    function tryCorrection() {
      const wait = Math.max(nextCueAt.current, lastCorrectionEnd.current + correctionGap) - performance.now()
      if (speaking.current || wait > 0) {
        timer = window.setTimeout(tryCorrection, Math.max(200, wait))
        return
      }
      speaking.current = true
      playing = true
      void speak(correction, signal).then(played => {
        if (signal.aborted) return
        if (!played) setFailed(true)
        playing = false
        speaking.current = false
        lastCorrectionEnd.current = performance.now()
      })
    }
    timer = window.setTimeout(tryCorrection, correctionDelay)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
      if (playing) {
        speaking.current = false
        lastCorrectionEnd.current = performance.now()
      }
    }
  }, [active, stepId, correction])

  function toggle() {
    const next = failed || !enabled
    localStorage.setItem(preference, next ? 'on' : 'off')
    setFailed(false)
    setEnabled(next)
  }

  return { enabled: active, supported, failed, toggle }
}

export function usePoseCompleteVoice(complete: boolean) {
  useEffect(() => {
    if (!complete || !hasSpeech() || localStorage.getItem(preference) !== 'on') return
    const controller = new AbortController()
    void speak(posePassed, controller.signal)
    return () => controller.abort()
  }, [complete])
}
