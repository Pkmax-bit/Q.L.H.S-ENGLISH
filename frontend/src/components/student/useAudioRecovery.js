import { useEffect, useState } from 'react'

const TICK_MS = 2000

/**
 * Âm thanh đứng im (mất mạng, tải lỗi) thì tải lại và phát tiếp từ chỗ đang nghe.
 * Trả về false, 'short' (vừa ngắt) hoặc 'long' (khoảng 20 giây vẫn chưa phát được).
 */
export function useAudioRecovery(audioRef, active, questionIndex) {
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    if (!active) return undefined
    let position = 0
    let last = 0
    let still = 0
    const timer = setInterval(() => {
      const audio = audioRef.current
      if (!audio || audio.ended) return
      if (audio.currentTime !== last) {
        last = audio.currentTime
        position = Math.max(position, last)
        still = 0
        setStuck(false)
        return
      }
      still += 1
      if (still >= 2) setStuck(still >= 10 ? 'long' : 'short')
      // Chỉ tải lại khi trình duyệt đã báo lỗi hoặc im quá lâu, tránh cắt ngang lượt tải đang chạy chậm
      if (audio.error || still % 8 === 0) {
        audio.addEventListener('loadedmetadata', () => { audio.currentTime = position }, { once: true })
        audio.load()
      }
      audio.play().catch(() => {})
    }, TICK_MS)
    return () => {
      clearInterval(timer)
      setStuck(false)
    }
  }, [audioRef, active, questionIndex])

  return stuck
}
