/** Sàn đấu: hai mảng màu đẩy nhau, dây thừng và tám vận động viên. pos từ -100 (Cam thắng) tới 100 (Xanh thắng). */

const INK = '#14152b'
// Da, tóc, kiểu tóc, chiều cao
const CAST = [
  ['#e8b48c', '#231815', 'short', 1],
  ['#c98a5e', '#1b1211', 'tail', 0.95],
  ['#f0c29d', '#4a2a1c', 'curl', 1.05],
  ['#8d5a3c', '#120d0c', 'flat', 1.02],
  ['#d79b6f', '#1f1614', 'tail', 0.97],
  ['#f0c29d', '#2a1c17', 'short', 1.04],
  ['#a56b46', '#17100e', 'curl', 0.98],
  ['#e8b48c', '#33201a', 'flat', 1.06],
]

const HAIR = {
  short: <path d="M-23-4Q-26-27-3-27 20-28 22-9q-8-3-13-9-7 7-20 6-3 9-8 16z" />,
  flat: <path d="M-22 2q-5-30 4-33l34 2q7 5 5 19-9-5-24-4-6 8-9 20z" />,
  curl: <path d="M-20 6q-10-4-6-13-7-8 1-14 1-10 12-9 7-7 15 0 11-2 12 7 7 5 3 13-12-2-20-4-8 8-9 18z" />,
  tail: <><path d="M-22 4q-6-32 21-31 22 0 22 18-15 0-24-6-5 12-10 20z" /><path className="bt-tail" d="M-18-14q-24-8-34 8 0 18-10 24 26 2 32-18 4-8 12-6z" /></>,
}

function Puller({ who, x, team, order }) {
  const [skin, hair, style, height] = CAST[who]
  const kit = team ? '#0c1f8f' : '#b8320a'
  const limb = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }
  return (
    <g transform={`translate(${x} 0) scale(${1.72 * height} ${1.72 * height})`}>
      <ellipse cx="0" cy="3" rx="66" ry="6" fill={INK} opacity=".28" />
      <g className="bt-puller" style={{ animationDelay: `${-order * 0.17}s` }}>
        {/* Tay và chân phía xa, tối hơn để tách lớp */}
        <g {...limb}>
          <path d="M-54-128-16-112 20-104" stroke={skin} strokeWidth="13" />
          <path d="M-30-74 14-50 38-12" stroke={skin} strokeWidth="16" />
          <path d="M-54-128-16-112 20-104M-30-74 14-50 38-12" stroke={INK} strokeWidth="16" opacity=".3" />
          <path d="M-30-74 2-56" stroke={INK} strokeWidth="27" />
          <path d="M29-27 37-13" stroke="#dfe3ee" strokeWidth="15" />
          <path d="M34-8 52-14" stroke={INK} strokeWidth="14" />
        </g>
        <path d="M-48-68q-4-14-2-30l-28-28q-3-16 14-22 18-4 28 8l24 54q-2 14-10 20z" fill="#fff" />
        <path d="M-48-68q-4-14-2-30l-28-28q-3-16 14-22l22 80z" fill={INK} opacity=".12" />
        <path d="M-49-88l35 0 2 11-37 2z" fill={kit} />
        <g {...limb}>
          <path d="M-31-70-2-46-10-10" stroke={skin} strokeWidth="18" />
          <path d="M-33-70-8-52" stroke={INK} strokeWidth="31" />
          <path d="M-36-58-14-41" stroke={kit} strokeWidth="5" />
          <path d="M-7-26-10-12" stroke="#fff" strokeWidth="16" />
          <path d="M-12-7 6-7" stroke={INK} strokeWidth="14" />
          <path d="M-15-1 10-1" stroke="#ffd60a" strokeWidth="4" />
          <path d="M-62-132-44-100-12-104" stroke={skin} strokeWidth="15" />
          <path d="M-63-133-51-112" stroke="#fff" strokeWidth="24" />
          <path d="M-56-104-42-109" stroke={kit} strokeWidth="6" />
          <path d="M-12-109v11M20-109v10" stroke={skin} strokeWidth="13" />
        </g>
        <path d="M-64-144-53-162" stroke={skin} strokeWidth="17" strokeLinecap="round" />
        <g transform="translate(-54 -178) rotate(-12)">
          <path d="M-18-8q0-17 18-17 19 0 19 18l5 9-5 3q0 17-13 17-24 0-24-30z" fill={skin} />
          <g fill={hair}>{HAIR[style]}</g>
          <path d="M-21-13Q0-20 21-10l0 7Q0-12-21-5z" fill={kit} />
          <path className="bt-tail" d="M-20-12l-22-4 6 8-8 8 25-4z" fill={kit} />
          <path d="M6-3l12 3" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
          <circle cx="13" cy="4" r="2.3" fill={INK} />
          <path d="M6 12h12l-1 6H7z" fill="#fff" stroke={INK} strokeWidth="1.8" />
          <path d="M-5 1q-7-2-6 4 1 5 5 4" fill="none" stroke={INK} strokeOpacity=".4" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      </g>
    </g>
  )
}

export function Fields({ pos, flood = null }) {
  const edge = flood === 0 ? 130 : flood === 1 ? -30 : 50 - pos * 0.24
  return (
    <div className="bt-fields" aria-hidden="true">
      <i style={{ transform: `translateX(${(edge - 100) / 2}%) skewX(-14deg)` }} />
    </div>
  )
}

export default function Arena({ pos, heaving, tense }) {
  const lead = pos === 0 ? 'Hai đội đang ngang nhau' : `Dây đang nghiêng về ${pos < 0 ? 'Đội Cam' : 'Đội Xanh'}`
  return (
    <svg className={`bt-arena ${heaving ? 'heaving' : ''} ${tense ? 'tense' : ''}`} viewBox="0 0 1600 430" preserveAspectRatio="xMidYMax meet" role="img" aria-label={lead}>
      <path d="M790 404h20l14 26h-48z" fill="#fff" />
      <g className="bt-rope" style={{ transform: `translateX(${pos * 1.7}px)` }}>
        <g transform="translate(0 404)">
          {/* Dây chùng xuống đất ở hai đầu */}
          <path d="M70 2q30-10 70-80 20-98 80-101H1380q60 3 80 101 40 70 70 80" fill="none" stroke={INK} strokeWidth="19" strokeLinecap="round" />
          <path d="M70 2q30-10 70-80 20-98 80-101H1380q60 3 80 101 40 70 70 80" fill="none" stroke="#f2d9a6" strokeWidth="13" strokeLinecap="round" />
          <path d="M70 2q30-10 70-80 20-98 80-101H1380q60 3 80 101 40 70 70 80" fill="none" stroke="#b98a4a" strokeWidth="13" strokeDasharray="3 13" />
          {[0, 1, 2, 3].map((i) => <Puller key={i} who={i} team={0} order={i} x={260 + i * 132} />)}
          <g transform="translate(1600 0) scale(-1 1)">
            {[0, 1, 2, 3].map((i) => <Puller key={i} who={i + 4} team={1} order={i + 0.5} x={260 + i * 132} />)}
          </g>
          <path className="bt-flag" d="M788-184h24v104l-12-13-12 13z" fill="#ffd60a" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
          <rect x="783" y="-194" width="34" height="28" rx="6" fill="#ffd60a" stroke={INK} strokeWidth="4" />
        </g>
      </g>
    </svg>
  )
}
