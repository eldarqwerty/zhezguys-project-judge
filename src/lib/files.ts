export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const PDF_TYPES = ['application/pdf']
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
export const MAX_PDFS = 2
export const MAX_IMAGES = 6

/**
 * Downscale large photos before upload: keeps storage small and keeps the
 * Gemini request well under its inline size limit. Diagrams (small PNGs) pass through.
 */
export async function prepareImage(file: File, maxSide = 2000): Promise<File> {
  if (file.size < 1.2 * 1024 * 1024) return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch {
    return file
  }
}

// Discussion attachments
export const MEDIA_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
export const MEDIA_VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm']
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024 // Supabase free plan upload limit
export const MAX_ATTACHMENTS = 4
