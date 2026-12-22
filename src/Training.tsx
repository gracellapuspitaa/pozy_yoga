import { ArrowLeft, Camera as CameraIcon, Check, Clock3, ScanLine, TriangleAlert, Volume2, VolumeX } from 'lucide-react'
import { useRef, useState } from 'react'
import { Camera } from './Camera'
import { PoseImage } from './PoseImage'
import { missingBodyMessage, useTrainingVoice } from './voice'
import { advanceHold } from './hold'
import type { Hold } from './hold'
import { assessStage, cameraHint } from './pose'
import type { Assessment, Exercise, Point } from './pose'

type Props = { exercise: Exercise; onBack: () => void; onComplete: () => void }

export function Training({ exercise, onBack, onComplete }: Props) {
  const [index, setIndex] = useState(0)
  const step = exercise.steps[index]
  const [assessment, setAssessment] = useState<Assessment>({ kind: 'waiting' })
  const correction = assessment.kind === 'adjust' ? assessment.feedback
    : assessment.kind === 'missing' ? missingBodyMessage : ''
  const voice = useTrainingVoice(step.id, step.instruction, correction)
  const [remaining, setRemaining] = useState(step.holdMs)
  const hold = useRef<Hold>({ remaining: step.holdMs, previous: null })
  const activeIndex = useRef(0)
  const lastAssessment = useRef('')

  function onAssessment(value: Assessment, timestamp: number) {
    if (activeIndex.current !== index) return
    const key = value.kind === 'adjust' ? `adjust:${value.feedback}` : value.kind
    if (key !== lastAssessment.current) {
      lastAssessment.current = key
      setAssessment(value)
    }
    hold.current = advanceHold(hold.current, value.kind === 'match', timestamp)
    if (hold.current.remaining > 0) {
      setRemaining(hold.current.remaining)
      return
    }
    const next = index + 1
    activeIndex.current = next
    if (next === exercise.steps.length) {
      onComplete()
      return
    }
    hold.current = { remaining: exercise.steps[next].holdMs, previous: null }
    lastAssessment.current = ''
    setRemaining(hold.current.remaining)
    setAssessment({ kind: 'waiting' })
    setIndex(next)
  }

  function onFrame(world: Point[], image: Point[], timestamp: number) {
    onAssessment(assessStage(step, world, image, exercise.minVisibility), timestamp)
  }

  const seconds = Math.ceil(remaining / 1000)
  const progress = Math.round((1 - remaining / step.holdMs) * 100)
  const matched = assessment.kind === 'match'
  const statusText = matched
    ? 'Posisi sesuai. Pertahankan.'
    : assessment.kind === 'adjust'
      ? assessment.feedback
      : assessment.kind === 'missing'
        ? missingBodyMessage
        : 'Ikuti instruksi untuk memulai hitung mundur.'

  return (
    <main className="training">
      <header className="training-header">
        <button className="button secondary" onClick={onBack}><ArrowLeft size={16} /> Keluar latihan</button>
        <h1>{exercise.name}</h1>
        <div className="training-actions">
          <span className="mono">{index + 1} / {exercise.steps.length}</span>
          <button type="button" className="button secondary voice-toggle" aria-pressed={voice.enabled} disabled={!voice.supported} onClick={voice.toggle}>
            {voice.enabled ? <Volume2 size={16} /> : <VolumeX size={16} />} {!voice.supported ? 'Suara tidak tersedia' : voice.failed ? 'Coba suara lagi' : voice.enabled ? 'Suara aktif' : 'Suara mati'}
          </button>
        </div>
      </header>
      <div className="training-grid">
        <Camera stageNumber={index + 1} onFrame={onFrame} onPause={() => onAssessment({ kind: 'waiting' }, performance.now())} />
        <aside className="training-guide" aria-label="Panduan tahap">
          {(!voice.supported || voice.failed) && <p className="voice-notice" role="status">
            {!voice.supported ? 'Browser ini tidak mendukung panduan suara. Ikuti instruksi teks.'
              : 'Panduan suara gagal dibacakan. Ikuti instruksi teks atau coba aktifkan suara lagi.'}
          </p>}
          <div className="guide-progress">
            <div className="guide-heading">
              <div><h2>Langkah {index + 1}</h2><span>{step.label}</span></div>
              <div className={'timer ' + (matched ? 'timer-running' : '')} aria-label={'Sisa waktu ' + seconds + ' detik'}>
                <Clock3 size={16} /><strong>{seconds}</strong> dtk{!matched && remaining < step.holdMs && <span className="timer-state">Dijeda</span>}
              </div>
            </div>
            <div className="stage-track" aria-label={'Tahap ' + (index + 1) + ' dari ' + exercise.steps.length}>
              {exercise.steps.map((item, i) => <span key={item.id} className={i < index ? 'stage-done' : i === index ? 'stage-active' : ''} />)}
            </div>
          </div>
          <div className="guide-copy">
            {!step.illustrationId.startsWith('kati-chakrasana-') && <div className="guide-image">
              <PoseImage illustrationId={step.illustrationId} label={step.label} />
            </div>}
            <p>{step.instruction}</p>
            <small><CameraIcon size={14} />{cameraHint(step.cameraView ?? exercise.cameraView)}</small>
          </div>
          <div className={'feedback ' + (matched ? 'feedback-match' : '')}>
            <span className="feedback-icon">
              {matched ? <Check size={17} /> : assessment.kind === 'adjust' ? <TriangleAlert size={17} /> : <ScanLine size={17} />}
            </span>
            <p role="status">{statusText}</p>
            <span className="hold-line" style={{ width: progress + '%' }} />
          </div>
        </aside>
      </div>
    </main>
  )
}
