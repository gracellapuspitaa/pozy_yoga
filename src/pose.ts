import courseTiming from './course-timing.json'

export type Point = { x: number; y: number; z: number; visibility?: number }

type FeatureBase = {
  id: string
  tolerance: number
  feedbackBelow: string
  feedbackAbove: string
}

type Angle = FeatureBase & { type: 'angleDegrees'; landmarks: [number, number, number] }
type Ratio = FeatureBase & { type: 'distanceRatio'; landmarks: [number, number]; scaleLandmarks: [number, number] }
export type Feature = Angle | Ratio

export type Stage = {
  id: string
  datasetStep: number
  label: string
  instruction: string
  illustrationId: string
  holdMs: number
  cameraView?: string
  features: Feature[]
  templates: number[][]
}

export type Exercise = { schemaVersion: 1; asanaId: string; name: string; cameraView: string; minVisibility: number; steps: Stage[] }

export type PoseOption = { id: string; name: string; stageCount: number }

export type Assessment =
  | { kind: 'waiting' | 'missing' | 'match' }
  | { kind: 'adjust'; feedback: string }

export async function loadPoseCatalog(signal: AbortSignal): Promise<PoseOption[]> {
  const response = await fetch('/poses/index.json', { signal })
  if (!response.ok) throw new Error('Daftar pose tidak dapat dimuat.')
  const catalog: PoseOption[] = await response.json()
  if (!Array.isArray(catalog) || !catalog.length || !catalog.every(pose =>
    /^[a-z]+(?:-[a-z]+)*$/.test(pose.id) && typeof pose.name === 'string' && pose.name.trim()
    && Number.isInteger(pose.stageCount) && pose.stageCount > 0
  )) throw new Error('Daftar pose tidak valid.')
  return catalog
}

export async function loadExercise(id: string, signal: AbortSignal): Promise<Exercise> {
  const response = await fetch('/poses/' + id + '.json', { signal })
  if (!response.ok) throw new Error('Panduan pose tidak dapat dimuat.')

  // The exported files are checked against the project JSON Schema before deployment.
  const data: Exercise = await response.json()
  const valid = data.schemaVersion === 1 && data.asanaId === id && typeof data.name === 'string' && data.name.trim().length > 0
    && Number.isFinite(data.minVisibility) && data.minVisibility >= 0 && data.minVisibility <= 1
    && data.steps?.length && data.steps.every((step, index) =>
      step.datasetStep === index + 1 && Number.isInteger(step.holdMs) && step.holdMs > 0 && step.illustrationId
      && step.features?.length && step.templates?.length && step.templates.every(template =>
        template.length === step.features?.length && template.every(Number.isFinite)
      )
    )
  if (!valid) throw new Error('Data pose tidak sesuai kontrak v1.')
  const timing = courseTiming[id as keyof typeof courseTiming]
  // Adapt older exports that gave every stage the same two-second placeholder.
  if (timing?.length === data.steps.length && data.steps.every(step => step.holdMs === 2000)) {
    return { ...data, steps: data.steps.map((step, index) => ({ ...step, holdMs: timing[index] })) }
  }
  return data
}

function length(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

function visible(index: number, world: Point[], image: Point[], minimum: number) {
  const point = world[index]
  const visibility = image[index]?.visibility
  return point && Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z)
    && typeof visibility === 'number' && Number.isFinite(visibility) && visibility >= minimum
}

function measure(feature: Feature, world: Point[], image: Point[], minimum: number): number | null {
  const ids = feature.type === 'distanceRatio'
    ? [...feature.landmarks, ...feature.scaleLandmarks]
    : feature.landmarks
  if (!ids.every(index => visible(index, world, image, minimum))) return null

  const [a, b] = feature.landmarks.map(index => world[index])
  if (feature.type === 'distanceRatio') {
    const scale = length(world[feature.scaleLandmarks[0]], world[feature.scaleLandmarks[1]])
    return scale <= 1e-8 ? null : length(a, b) / scale
  }

  const c = world[feature.landmarks[2]]
  const scale = length(a, b) * length(c, b)
  if (scale <= 1e-8) return null
  const dot = (a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y) + (a.z - b.z) * (c.z - b.z)
  return Math.acos(Math.max(-1, Math.min(1, dot / scale))) * 180 / Math.PI
}

export function assessStage(step: Stage, world: Point[], image: Point[], minimum: number): Assessment {
  if (!world.length || !image.length) return { kind: 'missing' }

  const measured: number[] = []
  for (const feature of step.features) {
    const value = measure(feature, world, image, minimum)
    if (value === null || !Number.isFinite(value)) return { kind: 'missing' }
    measured.push(value)
  }

  let bestScore = Infinity
  let adjustment: Extract<Assessment, { kind: 'adjust' }> | undefined
  for (const template of step.templates) {
    let worst = 0
    let correction: Extract<Assessment, { kind: 'adjust' }> | undefined
    step.features.forEach((feature, index) => {
      const difference = measured[index] - template[index]
      const score = Math.abs(difference) / feature.tolerance
      if (score > worst) {
        worst = score
        correction = {
          kind: 'adjust',
          feedback: difference < 0 ? feature.feedbackBelow : feature.feedbackAbove,
        }
      }
    })
    if (worst < bestScore) {
      bestScore = worst
      adjustment = correction
    }
  }
  return bestScore <= 1 ? { kind: 'match' } : adjustment ?? { kind: 'missing' }
}

const CAMERA_LABELS: Record<string, string> = {
  front: 'dari depan', back: 'dari belakang', 'left-side': 'dari sisi kiri', 'right-side': 'dari sisi kanan',
  'front-left': 'dari serong depan kiri', 'front-right': 'dari serong depan kanan',
  'back-left': 'dari serong belakang kiri', 'back-right': 'dari serong belakang kanan',
}

export function cameraHint(view?: string) {
  return view && CAMERA_LABELS[view]
    ? 'Posisikan kamera ' + CAMERA_LABELS[view] + ' dan pastikan tubuh terlihat utuh.'
    : 'Posisikan kamera agar seluruh tubuh terlihat.'
}
