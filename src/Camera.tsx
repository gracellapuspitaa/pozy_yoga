import { Camera as CameraIcon, FlipHorizontal2, ScanLine, VideoOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { PoseLandmarker as Landmarker } from '@mediapipe/tasks-vision'
import type { Point } from './pose'

type Status = 'idle' | 'starting' | 'streaming' | 'video-only' | 'error'
type FrameHandler = (world: Point[], image: Point[], timestamp: number) => void

async function createLandmarker() {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision')
  const files = await FilesetResolver.forVisionTasks('/wasm')
  const modelAssetPath = '/models/pose_landmarker_full.task'
  try {
    return await PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath, delegate: 'GPU' }, runningMode: 'VIDEO', numPoses: 1,
    })
  } catch {
    return PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath, delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1,
    })
  }
}

const BONES = [
  [0, 7], [0, 8], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32],
]
const BODY_POINTS = [...new Set(BONES.flat())]
const CANVAS_WIDTH = 288
const CANVAS_HEIGHT = 192

function drawSkeleton(canvas: HTMLCanvasElement | null, points: Point[], mirror: boolean, aspect: number) {
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT)
  const shown = (point?: Point): point is Point => Boolean(
    point && Number.isFinite(point.x) && Number.isFinite(point.y) && (point.visibility ?? 0) >= 0.45,
  )
  const visible = BODY_POINTS.map(index => points[index]).filter(shown)
  if (!visible.length) return
  const xs = visible.map(point => point.x)
  const ys = visible.map(point => point.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const scale = Math.min(
    (CANVAS_WIDTH - 32) / Math.max((maxX - minX) * aspect, 0.12),
    (CANVAS_HEIGHT - 28) / Math.max(maxY - minY, 0.12),
  )
  const x = (p: Point) => CANVAS_WIDTH / 2 + (p.x - (minX + maxX) / 2) * aspect * scale * (mirror ? -1 : 1)
  const y = (p: Point) => CANVAS_HEIGHT / 2 + (p.y - (minY + maxY) / 2) * scale
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#242424'
  ctx.beginPath()
  for (const [start, end] of BONES) {
    const a = points[start]
    const b = points[end]
    if (!shown(a) || !shown(b)) continue
    ctx.moveTo(x(a), y(a))
    ctx.lineTo(x(b), y(b))
  }
  ctx.stroke()
  ctx.lineWidth = 2
  ctx.fillStyle = '#fff'
  for (const point of visible) {
    ctx.beginPath()
    ctx.arc(x(point), y(point), 4.2, 0, 2 * Math.PI)
    ctx.fill()
    ctx.stroke()
  }
}

export function Camera({ stageNumber, onFrame, onPause }: { stageNumber: number; onFrame: FrameHandler; onPause: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const skeleton = useRef<HTMLCanvasElement>(null)
  const [mirror, setMirror] = useState(true)
  const mirrorRef = useRef(true)
  const lastPoints = useRef<Point[]>([])
  const stream = useRef<MediaStream | null>(null)
  const landmarker = useRef<Landmarker | null>(null)
  const raf = useRef(0)
  const generation = useRef(0)
  const frameHandler = useRef(onFrame)
  const pauseHandler = useRef(onPause)
  const [status, setStatus] = useState<Status>('idle')
  const [message, setMessage] = useState('')
  const [hasLandmarks, setHasLandmarks] = useState(false)

  useEffect(() => { frameHandler.current = onFrame }, [onFrame])
  useEffect(() => { pauseHandler.current = onPause }, [onPause])

  function release() {
    generation.current += 1
    cancelAnimationFrame(raf.current)
    stream.current?.getTracks().forEach(track => track.stop())
    stream.current = null
    landmarker.current?.close()
    landmarker.current = null
  }

  useEffect(() => {
    return () => release()
  }, [])

  function renderSkeleton(points: Point[]) {
    const el = video.current
    const aspect = el?.videoHeight ? el.videoWidth / el.videoHeight : 16 / 9
    drawSkeleton(skeleton.current, points, mirrorRef.current, aspect)
  }

  function updateSkeleton(points: Point[]) {
    if (Boolean(lastPoints.current.length) !== Boolean(points.length)) setHasLandmarks(points.length > 0)
    lastPoints.current = points
    renderSkeleton(points)
  }

  async function start() {
    if (status === 'starting' || status === 'streaming' || status === 'video-only') return
    const current = ++generation.current
    setStatus('starting')
    setMessage('')
    const el = video.current
    if (!el || !navigator.mediaDevices?.getUserMedia) {
      setStatus('error')
      setMessage(!window.isSecureContext ? 'Buka aplikasi melalui HTTPS atau localhost untuk memakai kamera.'
        : 'Browser ini tidak menyediakan akses kamera. Coba browser yang mendukung webcam.')
      return
    }
    try {
      const acquired = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 } }, audio: false,
      })
      if (generation.current !== current) {
        acquired.getTracks().forEach(track => track.stop())
        return
      }
      stream.current = acquired
      el.srcObject = acquired
      await el.play()
      if (generation.current !== current) return

      let detector: Landmarker
      try {
        detector = await createLandmarker()
      } catch {
        if (generation.current === current) {
          setStatus('video-only')
          setMessage('Model kerangka gagal dimuat. Matikan kamera, lalu aktifkan kembali untuk melanjutkan.')
          pauseHandler.current()
        }
        return
      }
      if (generation.current !== current) {
        detector.close()
        return
      }
      landmarker.current = detector
      setStatus('streaming')

      let lastRun = -Infinity
      let lastVideoTime = -1
      let paused = false
      function detect(timestamp: number) {
        if (!el || generation.current !== current) return
        if (timestamp - lastRun >= 95 && el.readyState >= 2 && el.currentTime !== lastVideoTime) {
          lastRun = timestamp
          lastVideoTime = el.currentTime
          paused = false
          try {
            const result = detector.detectForVideo(el, timestamp)
            const image = result.landmarks[0] ?? []
            updateSkeleton(image)
            frameHandler.current(result.worldLandmarks[0] ?? [], image, timestamp)
          } catch {
            detector.close()
            landmarker.current = null
            updateSkeleton([])
            setStatus('video-only')
            setMessage('Pelacakan terhenti. Matikan kamera, lalu aktifkan kembali untuk melanjutkan.')
            pauseHandler.current()
            return
          }
        } else if (!paused && timestamp - lastRun > 500 && Number.isFinite(lastRun)) {
          paused = true
          updateSkeleton([])
          pauseHandler.current()
        }
        raf.current = requestAnimationFrame(detect)
      }
      raf.current = requestAnimationFrame(detect)
    } catch {
      if (generation.current !== current) return
      release()
      setStatus('error')
      setMessage('Kamera tidak dapat dibuka. Periksa izin kamera di browser.')
      pauseHandler.current()
    }
  }

  function stop() {
    release()
    if (video.current) video.current.srcObject = null
    updateSkeleton([])
    setStatus('idle')
    setMessage('')
    pauseHandler.current()
  }

  const live = status === 'streaming' || status === 'video-only'
  const hasVideo = live || status === 'starting'

  return (
    <div className="camera-column">
    <section className="camera" aria-label="Kamera latihan">
      <div className="camera-status">Tahap {stageNumber}</div>
      <video ref={video} className={'webcam' + (hasVideo ? ' webcam-visible' : '') + (mirror ? ' webcam-mirrored' : '')} autoPlay muted playsInline />
      {!live && (
        <div className="camera-empty">
          <CameraIcon size={36} strokeWidth={1.35} />
          <h2>Ruang latihan Anda</h2>
          <p>{message || 'Pastikan seluruh tubuh terlihat di kamera.'}</p>
          <button type="button" className="button button-light" onClick={start} disabled={status === 'starting'}>
            {status === 'starting' ? 'Menyiapkan kamera…' : 'Aktifkan kamera'}
          </button>
        </div>
      )}
      <div className="camera-tools">
        <button type="button" className="camera-tool" aria-pressed={mirror} onClick={() => {
          const next = !mirrorRef.current
          mirrorRef.current = next
          setMirror(next)
          renderSkeleton(lastPoints.current)
        }}>
          <FlipHorizontal2 size={16} /> Mirror {mirror ? 'aktif' : 'nonaktif'}
        </button>
        {live && <button type="button" className="camera-tool" onClick={stop} aria-label="Matikan kamera">
          <VideoOff size={17} />
        </button>}
      </div>
      {status === 'video-only' && <p className="camera-message" role="status">{message}</p>}
    </section>
    <section className="skeleton" aria-label="Panel kerangka">
      <div className="skeleton-canvas">
        {!hasLandmarks && <ScanLine aria-hidden="true" size={25} strokeWidth={1.25} />}
        <canvas ref={skeleton} width={CANVAS_WIDTH} height={CANVAS_HEIGHT} aria-hidden="true" />
      </div>
      <div><h2>Kerangka MediaPipe</h2><p>{hasLandmarks ? 'Tubuh terdeteksi' : status === 'streaming' ? 'Menunggu tubuh terlihat' : 'Aktifkan kamera untuk melihat kerangka'}</p></div>
    </section>
    </div>
  )
}
