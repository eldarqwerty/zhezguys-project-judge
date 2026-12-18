import { useEffect, useRef, useState } from 'react'
import { Camera, ImageUp, Trash2, X } from 'lucide-react'
import { useI18n } from '../i18n'
import { backend } from '../lib/backend'
import { Avatar } from './Avatar'

const SIDE = 512

/** Centre-crops any image to a square and returns a 512×512 JPEG. */
async function toSquareJpeg(source: CanvasImageSource, w: number, h: number): Promise<Blob> {
  const side = Math.min(w, h)
  const canvas = document.createElement('canvas')
  canvas.width = SIDE
  canvas.height = SIDE
  canvas.getContext('2d')!.drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIDE, SIDE)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.86))
  if (!blob) throw new Error('Could not process the photo')
  return blob
}

/** Live camera preview for desktops; phones use the system camera through the file input. */
function CameraDialog({ onShot, onClose }: { onShot: (b: Blob) => void; onClose: () => void }) {
  const { t } = useI18n()
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState('')
  const close = useRef(onClose)
  close.current = onClose
  const errorText = useRef(t.profile.cameraError)
  // Start the camera once per opening; stop it when the dialog closes.
  useEffect(() => {
    let stream: MediaStream | null = null
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } }, audio: false })
      .then((s) => {
        stream = s
        if (video.current) video.current.srcObject = s
      })
      .catch(() => setError(errorText.current))
    if (!navigator.mediaDevices) setError(errorText.current)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current()
    document.addEventListener('keydown', onKey)
    return () => {
      stream?.getTracks().forEach((tr) => tr.stop())
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  const shoot = async () => {
    const v = video.current
    if (!v || !v.videoWidth) return
    // Mirror like the preview, so the photo looks the way the person saw it.
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    const ctx = c.getContext('2d')!
    ctx.translate(c.width, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(v, 0, 0)
    onShot(await toSquareJpeg(c, c.width, c.height))
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/60 p-4" role="dialog" aria-modal="true" aria-label={t.profile.cameraTitle}>
      <div className="w-full max-w-md rounded-lg bg-bg p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">{t.profile.cameraTitle}</h2>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-md hover:bg-surface" aria-label={t.nav.close}><X size={18} /></button>
        </div>
        {error ? (
          <p className="text-signal" role="alert">{error}</p>
        ) : (
          <>
            <div className="relative mx-auto aspect-square w-full overflow-hidden rounded-full bg-ink">
              <video ref={video} autoPlay playsInline muted className="size-full -scale-x-100 object-cover" />
            </div>
            <button onClick={shoot} className="btn-primary mt-4 w-full"><Camera size={18} />{t.profile.capture}</button>
          </>
        )}
      </div>
    </div>
  )
}

export function AvatarEditor({ path, name, onChanged }: { path?: string | null; name: string; onChanged: () => Promise<void> }) {
  const { t } = useI18n()
  const gallery = useRef<HTMLInputElement>(null)
  const phoneCamera = useRef<HTMLInputElement>(null)
  const [camera, setCamera] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const save = async (blob: Blob) => {
    setBusy(true)
    setMsg(null)
    try {
      await backend.setAvatar(blob)
      await onChanged()
      setMsg({ ok: true, text: t.profile.avatarSaved })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  const fromFile = async (file?: File) => {
    if (!file) return
    try {
      const bmp = await createImageBitmap(file)
      const blob = await toSquareJpeg(bmp, bmp.width, bmp.height)
      bmp.close()
      await save(blob)
    } catch {
      setMsg({ ok: false, text: t.evaluate.errFileType.replace('{name}', file.name) })
    }
  }

  // Phones and tablets open the system camera; desktops get a live preview.
  const takePhoto = () => {
    if (window.matchMedia('(pointer: coarse)').matches) phoneCamera.current?.click()
    else setCamera(true)
  }

  return (
    <section className="flex flex-col gap-5 sm:flex-row sm:items-center">
      <Avatar path={path} name={name} size={96} className={busy ? 'opacity-50' : ''} />
      <div>
        <h2 className="font-semibold">{t.profile.avatar}</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => gallery.current?.click()} className="btn-ghost py-2 text-[15px]"><ImageUp size={17} />{t.profile.avatarUpload}</button>
          <button type="button" disabled={busy} onClick={takePhoto} className="btn-ghost py-2 text-[15px]"><Camera size={17} />{t.profile.avatarCamera}</button>
          {path && (
            <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { await backend.removeAvatar(); await onChanged() } finally { setBusy(false) } }}
              className="btn-ghost py-2 text-[15px] text-signal"><Trash2 size={17} />{t.profile.avatarRemove}</button>
          )}
        </div>
        <p className="hint mt-1.5">{t.profile.avatarHint}</p>
        {msg && <p className={`mt-1 text-[14px] ${msg.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-signal'}`} role="status">{msg.text}</p>}
        <input ref={gallery} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = '' }} />
        <input ref={phoneCamera} type="file" accept="image/*" capture="user" hidden onChange={(e) => { fromFile(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {camera && <CameraDialog onClose={() => setCamera(false)} onShot={(b) => { setCamera(false); save(b) }} />}
    </section>
  )
}
