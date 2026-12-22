import { useEffect, useRef, useState } from 'react'
import { accounts, errorMessage } from './account'
import type { Account } from './account'

const allowedFormats = ['image/jpeg', 'image/png', 'image/webp']
const avatarSize = 384

async function preparePhoto(file: File): Promise<Blob> {
  if (!allowedFormats.includes(file.type)) throw new Error('Pilih foto JPG, PNG, atau WebP.')
  if (file.size > 8 * 1024 * 1024) throw new Error('Ukuran file maksimal 8 MB.')
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('Foto tidak bisa dibuka.') })
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = avatarSize
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Browser tidak bisa menyiapkan foto.')
    const side = Math.min(bitmap.width, bitmap.height)
    context.fillStyle = '#F7F9F4'
    context.fillRect(0, 0, avatarSize, avatarSize)
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, avatarSize, avatarSize)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Foto tidak bisa disimpan.')), 'image/jpeg', .86)
    })
  } finally {
    bitmap.close()
  }
}

export function ProfilePhoto({ account }: { account: Account }) {
  const input = useRef<HTMLInputElement>(null)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    void accounts.loadAvatar(account).then(value => {
      if (active) setPhoto(value)
    }).catch(cause => {
      if (active) setError(errorMessage(cause))
    }).finally(() => {
      if (active) setBusy(false)
    })
    return () => { active = false }
  }, [account.id])

  useEffect(() => {
    const next = photo ? URL.createObjectURL(photo) : ''
    setUrl(next)
    return () => { if (next) URL.revokeObjectURL(next) }
  }, [photo])

  async function changePhoto(file: File | null) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (file) {
        const prepared = await preparePhoto(file)
        await accounts.saveAvatar(account, prepared)
        setPhoto(prepared)
        setNotice('Foto profil disimpan.')
      } else {
        await accounts.removeAvatar(account)
        setPhoto(null)
        setNotice('Foto profil dihapus.')
      }
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return <div className="profile-photo">
    <div className="profile-avatar">
      {url ? <img src={url} alt={`Foto profil ${account.name}`} />
        : <span aria-hidden="true">{Array.from(account.name.trim())[0]?.toLocaleUpperCase('id') || 'P'}</span>}
    </div>
    <div className="profile-photo-actions">
      <input type="file" ref={input} aria-label="Pilih foto profil" accept={allowedFormats.join(',')} hidden
        onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void changePhoto(file)
        }} />
      <button className="button secondary photo-button" type="button" disabled={busy} onClick={() => input.current?.click()}>
        {photo ? 'Ganti foto' : 'Unggah foto'}
      </button>
      {photo && <button className="button photo-button photo-remove" type="button" disabled={busy} onClick={() => { void changePhoto(null) }}>Hapus foto</button>}
    </div>
    {error && <small className="photo-message" role="alert">{error}</small>}
    {notice && <small className="photo-message" role="status">{notice}</small>}
  </div>
}
