const MAX = 1920

const IMAGE_EXT = /\.(jpe?g|jfif|pjpeg|pjp|png|webp|gif|bmp|avif|heic|heif)$/i
const HEIC = /\.(heic|heif)$/i

/** ใช้กับ <input accept> ระบุนามสกุลด้วย เพราะ Windows บางเครื่องไม่รู้จัก MIME ของบางไฟล์ แล้วตัวเลือกไฟล์จะซ่อนไฟล์นั้น */
export const IMAGE_ACCEPT = 'image/*,.jpg,.jpeg,.jfif,.png,.webp,.gif,.bmp,.avif,.heic,.heif'

/**
 * เป็นไฟล์รูปไหม: ดูจาก MIME ก่อน ถ้า MIME ว่าง (Windows บางเครื่องให้ค่าว่างกับ .webp/.jfif/.heic) ดูจากนามสกุลแทน
 */
export const isImageFile = (f: File) => f.type.startsWith('image/') || (!f.type && IMAGE_EXT.test(f.name))

export const isHeic = (f: File) => /^image\/hei[cf]/i.test(f.type) || HEIC.test(f.name)

/** ถอดรหัสรูป ลอง createImageBitmap ก่อน ถ้าไม่ได้ลองผ่าน <img> ซึ่งรองรับรูปแบบไฟล์ได้กว้างกว่าในบางเบราว์เซอร์ */
async function decode(file: File): Promise<{ src: CanvasImageSource; width: number; height: number; done: () => void }> {
  try {
    const bmp = await createImageBitmap(file)
    return { src: bmp, width: bmp.width, height: bmp.height, done: () => bmp.close() }
  } catch (bitmapErr) {
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      if (!img.naturalWidth) throw new Error('empty image')
      return { src: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) }
    } catch {
      URL.revokeObjectURL(url)
      throw bitmapErr
    }
  }
}

/** ย่อรูปให้ไม่เกิน 1920px แล้วแปลงเป็น JPEG เพื่อประหยัดที่เก็บ */
export async function processImage(file: File): Promise<{ blob: Blob; w: number; h: number }> {
  const img = await decode(file)
  try {
    const scale = Math.min(1, MAX / Math.max(img.width, img.height))
    const w = Math.round(img.width * scale)
    const h = Math.round(img.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas 2d context unavailable')
    // พื้นขาวก่อนวาด PNG โปร่งใสจะได้ไม่กลายเป็นพื้นดำตอนแปลงเป็น JPEG
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(img.src, 0, 0, w, h)
    const blob = await new Promise<Blob>((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/jpeg', 0.88),
    )
    return { blob, w, h }
  } finally {
    img.done()
  }
}
