import { Accessibility } from 'lucide-react'
import { useState } from 'react'

export function PoseImage({ illustrationId, label }: { illustrationId: string; label: string }) {
  const [failedId, setFailedId] = useState('')
  if (failedId === illustrationId || illustrationId.startsWith('kati-chakrasana-')) {
    return <div className="illustration-placeholder" aria-label="Ilustrasi belum tersedia"><Accessibility size={32} strokeWidth={1} /></div>
  }
  return <img src={`/illustrations/${encodeURIComponent(illustrationId)}.png`} alt={label}
    onError={() => setFailedId(illustrationId)} loading="lazy" />
}
