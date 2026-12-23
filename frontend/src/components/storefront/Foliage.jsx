import { useEffect, useRef } from 'react'

// Rơi ở mép và khoảng giữa hai cột, tránh cột chữ: lá nhỏ bay qua chữ dễ bị nhìn thành dấu tiếng Việt.
// Trễ âm để vừa mở trang đã có lá đang rơi. Điện thoại chỉ hiện 3 chiếc đầu (xem index.css).
const FALLING = [
  { x: 94, size: 22, fall: 19, delay: -4, drift: -30 },
  { x: 1, size: 18, fall: 23, delay: -13, drift: 20, lime: true },
  { x: 84, size: 18, fall: 17, delay: -9, drift: 40 },
  { x: 53, size: 20, fall: 25, delay: -20, drift: 30, lime: true },
  { x: 60, size: 24, fall: 21, delay: -7, drift: -40 },
  { x: 3, size: 22, fall: 26, delay: -2, drift: 15 },
  { x: 97, size: 16, fall: 22, delay: -16, drift: -60, lime: true },
]

function FallingLeaves({ edgesOnly }) {
  const leaves = edgesOnly ? FALLING.filter(({ x }) => x < 5 || x > 80) : FALLING
  return leaves.map(({ x, size, fall, delay, drift, lime }) => (
    <span
      key={x}
      className={`sf-leaf ${lime ? 'sf-leaf--lime' : ''}`}
      style={{ left: `${x}%`, width: size, '--fall': `${fall}s`, '--delay': `${delay}s`, '--drift': `${drift}px` }}
    />
  ))
}

/**
 * Lớp cây cỏ trang trí, nằm dưới nội dung của khối cha (khối cha cần `relative`).
 * `layers` là tên các lớp trong index.css. Ra khỏi khung nhìn thì chuyển động dừng.
 * `falling`: true, hoặc 'edges' khi chữ chạy hết bề ngang. `faint`: rất nhạt, đứng yên, nhường nền riêng.
 */
export default function Foliage({ layers, falling = false, still = false, faint = false }) {
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (still || faint || !('IntersectionObserver' in window)) return undefined
    let inView = true
    const sync = () => el.classList.toggle('sf-paused', !inView || document.hidden)
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      sync()
    })
    observer.observe(el)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [still, faint])

  return (
    <div ref={ref} aria-hidden="true" className={`sf-foliage ${still || faint ? 'sf-still' : ''} ${faint ? 'sf-faint' : ''}`}>
      {layers.map((name) => (
        <span key={name} className={`sf-layer sf-layer--${name}`} />
      ))}
      {falling && <FallingLeaves edgesOnly={falling === 'edges'} />}
    </div>
  )
}

const BURST = Array.from({ length: 26 }, (_, i) => {
  const angle = (i / 26) * Math.PI * 2
  const reach = 130 + ((i * 53) % 170)
  return {
    '--bx': `${Math.round(Math.cos(angle) * reach)}px`,
    '--by': `${Math.round(Math.sin(angle) * reach * 0.7 - 90)}px`,
    '--spin': `${(i % 2 ? 1 : -1) * (240 + ((i * 37) % 260))}deg`,
    '--delay': `${(i % 5) * 45}ms`,
    width: 18 + ((i * 7) % 16),
  }
})

/** Vài giây lá tung lên khi đơn vừa được xác nhận. */
export function LeafBurst() {
  return (
    <div aria-hidden="true" className="sf-burst">
      {BURST.map((style, i) => (
        <span key={i} className={i % 3 ? '' : 'sf-leaf--lime'} style={style} />
      ))}
    </div>
  )
}
