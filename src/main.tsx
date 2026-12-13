import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// ไฟล์ที่ปล่อยนอกช่องรับรูปต้องไม่ทำให้เบราว์เซอร์เปิดไฟล์แทนแอป (งานที่ตั้งค่าไว้จะหาย)
for (const type of ['dragover', 'drop'] as const) window.addEventListener(type, (e) => e.preventDefault())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
