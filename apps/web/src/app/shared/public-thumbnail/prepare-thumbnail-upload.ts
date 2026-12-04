const MAX_SOURCE_BYTES = 25 * 1024 * 1024
const MAX_UPLOAD_BYTES = 1024 * 1024

export const THUMBNAIL_UPLOAD_HINT = 'JPEG ou PNG, 25 Mo maximum. Les grandes images sont réduites automatiquement.'

export async function prepareThumbnailUpload(file: File): Promise<File> {
  if (!['image/jpeg', 'image/png'].includes(file.type) || !file.size || file.size > MAX_SOURCE_BYTES) {
    throw new Error(THUMBNAIL_UPLOAD_HINT)
  }

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Impossible de lire cette image JPEG ou PNG.')
  })
  try {
    const scale = Math.min(1, 1080 / bitmap.width, 1080 / bitmap.height)
    if (scale === 1 && file.size <= MAX_UPLOAD_BYTES) return file

    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Impossible de réduire cette image.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.86))
    if (!jpeg || jpeg.size > MAX_UPLOAD_BYTES) throw new Error('Impossible de réduire cette image.')
    return new File([jpeg], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
  } finally {
    bitmap.close()
  }
}
