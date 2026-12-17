import { useEffect, useRef, useState } from 'react'
import { FileText, ImagePlus, Upload, X } from 'lucide-react'

interface Props {
  accept: string[] // mime types
  multiple: number
  files: File[]
  onAdd: (files: File[]) => void
  onRemove: (index: number) => void
  title: string
  hint: string
  browse: string
  removeLabel: string
  kind: 'pdf' | 'image'
}

function Thumb({ file }: { file: File }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  return url ? <img src={url} alt="" className="size-full object-cover" /> : null
}

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`

export function Dropzone({ accept, multiple, files, onAdd, onRemove, title, hint, browse, removeLabel, kind }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const full = files.length >= multiple

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!full) setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          if (!full) onAdd(Array.from(e.dataTransfer.files))
        }}
        className={`flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-7 text-center transition-colors ${
          over ? 'border-royal bg-l2/30 dark:border-l3' : 'border-line'
        } ${full ? 'opacity-60' : ''}`}
      >
        {kind === 'pdf' ? <Upload size={22} className="text-muted" /> : <ImagePlus size={22} className="text-muted" />}
        <p className="max-w-md text-[15px]">
          {title},{' '}
          <button type="button" disabled={full} onClick={() => input.current?.click()} className="font-semibold text-royal underline underline-offset-2 disabled:no-underline dark:text-l3">
            {browse}
          </button>
        </p>
        <p className="hint">{hint}</p>
        <input
          ref={input}
          type="file"
          hidden
          multiple={multiple > 1}
          accept={accept.join(',')}
          onChange={(e) => {
            onAdd(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
      </div>

      {files.length > 0 &&
        (kind === 'image' ? (
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {files.map((f, i) => (
              <li key={i} className="group relative aspect-square overflow-hidden rounded-md border border-line bg-surface">
                <Thumb file={f} />
                <button
                  type="button"
                  onClick={() => onRemove(i)}
                  aria-label={`${removeLabel}: ${f.name}`}
                  className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-ink/75 text-white hover:bg-signal"
                >
                  <X size={15} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-md border border-line">
            {files.map((f, i) => (
              <li key={i} className="flex items-center gap-3 px-3 py-2">
                <FileText size={18} className="shrink-0 text-signal" />
                <span className="min-w-0 flex-1 truncate text-[15px]">{f.name}</span>
                <span className="num text-sm text-muted">{mb(f.size)}</span>
                <button type="button" onClick={() => onRemove(i)} aria-label={`${removeLabel}: ${f.name}`} className="grid size-8 place-items-center rounded text-muted hover:bg-surface hover:text-signal">
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        ))}
    </div>
  )
}
