import { useEffect, useRef } from 'react'
import clsx from 'clsx'
import { useTheme } from '../../context/ThemeProvider'

const SCENE_BY_ROLE = { admin: 'sea', teacher: 'meadow', student: 'meadow' }

// Trễ âm để vừa mở trang đã có chuyển động giữa chừng. `wide`: chỉ hiện từ máy tính bảng trở lên.
const JELLIES = [
  { left: '86%', top: '15%', size: 92, time: 26, delay: -9, dx: -46, dy: 90 },
  { left: '66%', top: '52%', size: 66, time: 32, delay: -20, dx: 60, dy: -80, aqua: true, wide: true },
  { left: '4%', top: '58%', size: 74, time: 29, delay: -4, dx: 36, dy: -120, aqua: true },
  { left: '38%', top: '66%', size: 50, time: 35, delay: -15, dx: -50, dy: -60, wide: true },
]
const BUBBLES = [
  { left: '95%', size: 16, time: 17, delay: -3, dx: -14 },
  { left: '3%', size: 12, time: 21, delay: -12, dx: 18 },
  { left: '78%', size: 9, time: 15, delay: -8, dx: 12 },
  { left: '91%', size: 8, time: 19, delay: -15, dx: 16, wide: true },
  { left: '24%', size: 14, time: 24, delay: -18, dx: -20, wide: true },
  { left: '55%', size: 10, time: 20, delay: -6, dx: 22, wide: true },
  { left: '7%', size: 7, time: 16, delay: -10, dx: -8, wide: true },
]
const PETALS = [
  { left: '93%', size: 18, time: 21, delay: -5, dx: -70 },
  { left: '2%', size: 15, time: 25, delay: -14, dx: 40 },
  { left: '80%', size: 14, time: 23, delay: -17, dx: 50, wide: true },
  { left: '58%', size: 16, time: 27, delay: -9, dx: -60, wide: true },
  { left: '97%', size: 13, time: 19, delay: -11, dx: -30, wide: true },
]

const place = ({ left, top, size, time, delay, dx, dy = 0 }) => ({
  left,
  top,
  width: size,
  '--size': `${size}px`,
  '--time': `${time}s`,
  '--delay': `${delay}s`,
  '--dx': `${dx}px`,
  '--dy': `${dy}px`,
})

const movers = (items, name) =>
  items.map((item) => (
    <span
      key={item.left}
      className={clsx(name, item.aqua && `${name}--aqua`, item.wide && 'scene-wide')}
      style={place(item)}
    />
  ))

function Sea() {
  return (
    <>
      <span className="sea-rays" />
      <span className="sea-wave" />
      <span className="sea-weed" />
      <span className="sea-coral" />
      <span className="sea-coral sea-coral--left scene-wide" />
      <span className="sea-sand" />
      {movers(JELLIES, 'sea-jelly')}
      {movers(BUBBLES, 'sea-bubble')}
    </>
  )
}

function Meadow() {
  return (
    <>
      <span className="meadow-trees" />
      <span className="meadow-branch" />
      <span className="meadow-flowers" />
      <span className="meadow-grass" />
      {movers(PETALS, 'meadow-petal')}
    </>
  )
}

/** Cảnh nền sau đăng nhập: admin là biển, giáo viên và học sinh là đồng hoa. Ẩn khi người dùng chọn nền riêng. */
export default function AppScene({ role, className }) {
  const ref = useRef(null)
  const { theme } = useTheme()
  const dark = theme.id === 'dark'
  const scene = SCENE_BY_ROLE[role]

  useEffect(() => {
    const sync = () => ref.current?.classList.toggle('sf-paused', document.hidden)
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])

  return (
    <>
      <div className={clsx('app-shell-mesh', dark && 'app-shell-mesh--dark')} data-scene={scene} aria-hidden="true" />
      {scene && (
        <div
          ref={ref}
          aria-hidden="true"
          className={clsx('app-scene', `app-scene--${scene}`, `app-scene--${role}`, dark && 'app-scene--dark', className)}
        >
          {scene === 'sea' ? <Sea /> : <Meadow />}
        </div>
      )}
    </>
  )
}
