import Swal from 'sweetalert2'
import type { StorageIssue } from './store'

/** ปัญหาหนึ่งเรื่อง: เกิดอะไรขึ้น กับไฟล์ไหน และแก้ได้อย่างไร */
interface Problem {
  title: string
  detail: string
  files?: string[]
  fixes: string[]
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const fileChips = (files: string[]) => {
  const shown = files.slice(0, 6).map((f) => `<span class="swal-chip">${esc(f)}</span>`)
  if (files.length > 6) shown.push(`<span class="swal-chip swal-chip-more">และอีก ${files.length - 6} ไฟล์</span>`)
  return `<div class="swal-chips">${shown.join('')}</div>`
}

const problemHtml = (p: Problem, withTitle = true) => `
  <section class="swal-problem">
    ${withTitle ? `<h3>${esc(p.title)}</h3>` : ''}
    <p>${esc(p.detail)}</p>
    ${p.files?.length ? fileChips(p.files) : ''}
    <div class="swal-fix-label">วิธีแก้</div>
    <ul>${p.fixes.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
  </section>`

const base = {
  buttonsStyling: false,
  confirmButtonText: 'เข้าใจแล้ว',
  customClass: {
    popup: 'swal-paper',
    title: 'swal-paper-title',
    htmlContainer: 'swal-paper-body',
    confirmButton: 'btn btn-primary h-11 px-6',
  },
} as const

export const PROBLEMS = {
  notImage: (files: string[]): Problem => ({
    title: 'ไม่ใช่ไฟล์รูป',
    detail: 'ไฟล์เหล่านี้ไม่ใช่รูปภาพ เลยข้ามไป',
    files,
    fixes: ['เลือกเฉพาะไฟล์รูป: JPG, PNG, WebP, GIF, BMP หรือ AVIF'],
  }),
  heic: (files: string[]): Problem => ({
    title: 'ไฟล์ HEIC จาก iPhone',
    detail: 'iPhone บันทึกรูปเป็น HEIC ซึ่งเบราว์เซอร์นี้เปิดไม่ได้',
    files,
    fixes: [
      'บน Windows: เปิดรูปด้วยแอป Photos แล้วกด "บันทึกเป็น" เลือก JPG',
      'ส่งรูปผ่าน LINE หรืออีเมลแล้วบันทึกลงเครื่องใหม่ จะได้ไฟล์ JPG',
      'ตั้งค่าบน iPhone: การตั้งค่า > กล้อง > รูปแบบ > "เข้ากันได้มากที่สุด" รูปที่ถ่ายหลังจากนี้จะเป็น JPG',
    ],
  }),
  broken: (files: string[]): Problem => ({
    title: 'เปิดรูปไม่ได้',
    detail: 'เบราว์เซอร์อ่านไฟล์เหล่านี้ไม่ได้ ไฟล์อาจเสีย ดาวน์โหลดไม่ครบ ใหญ่เกินไป หรือเป็นรูปแบบที่เบราว์เซอร์นี้ไม่รองรับ',
    files,
    fixes: [
      'ลองเปิดไฟล์ในเครื่องก่อน ถ้าเปิดไม่ได้แปลว่าไฟล์เสีย ให้ดาวน์โหลดหรือคัดลอกมาใหม่',
      'เปิดรูปแล้ว "บันทึกเป็น" JPG หรือ PNG ใหม่ หรือแคปหน้าจอรูปนั้นแทน',
      'ถ้ารูปละเอียดมาก (เช่น จากกล้อง DSLR) ให้ย่อขนาดก่อน',
      'อัปเดต Chrome หรือ Edge เป็นเวอร์ชันล่าสุด',
    ],
  }),
  storage: (issue: Exclude<StorageIssue, null>): Problem =>
    issue === 'quota'
      ? {
          title: 'พื้นที่เก็บข้อมูลเต็ม',
          detail: 'เบราว์เซอร์ไม่มีที่เหลือให้บันทึกรูป รูปที่เพิ่มล่าสุดจะหายเมื่อรีโหลดหรือปิดแท็บ',
          fixes: [
            'ลบรูปที่ไม่ใช้ออกจากคิว',
            'เพิ่มรูปให้น้อยลง',
            'ล้างข้อมูลเว็บอื่นที่ไม่ใช้ในการตั้งค่าเบราว์เซอร์ หรือเพิ่มพื้นที่ว่างในเครื่อง',
          ],
        }
      : {
          title: 'บันทึกรูปลงเครื่องไม่ได้',
          detail: 'เล่นต่อได้ แต่รูปและข้อความทั้งหมดจะหายเมื่อรีโหลดหรือปิดแท็บ',
          fixes: [
            'ถ้าเปิดหน้าต่างไม่ระบุตัวตน (Incognito/InPrivate) อยู่ ให้เปิดในหน้าต่างปกติแทน',
            'ลองเปิดด้วย Chrome หรือ Edge เวอร์ชันล่าสุด',
            'เครื่องบริษัทบางเครื่องตั้งค่าห้ามเว็บเก็บข้อมูล ให้ฝ่ายไอทีอนุญาตเว็บนี้ หรือใช้เครื่องอื่น',
          ],
        },
}

/** แจ้งผลการเพิ่มรูป แสดงทุกปัญหาที่เจอพร้อมวิธีแก้ */
export function alertAddResult(added: number, total: number, problems: Problem[]) {
  if (!problems.length) return
  return Swal.fire({
    ...base,
    icon: added ? 'warning' : 'error',
    title: total > 1 ? `เพิ่มรูปได้ ${added} จาก ${total} ไฟล์` : 'เพิ่มรูปไม่สำเร็จ',
    html: problems.map((p) => problemHtml(p)).join(''),
  })
}

export function alertProblem(p: Problem, icon: 'warning' | 'error' = 'error') {
  return Swal.fire({ ...base, icon, title: p.title, html: problemHtml(p, false) })
}
