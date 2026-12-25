import { useState } from 'react'
import { TEAMS } from './battleShared'

export function TeamHead({ state, team }) {
  const power = state.reveal?.powers[team]
  return (
    <div className={`bt-team t${team}`}>
      <strong>{TEAMS[team]}{state.me?.team === team && <em>đội bạn</em>}</strong>
      <span>{power === undefined ? `${state.teams[team].size} người` : `Sức kéo ${power}`}</span>
    </div>
  )
}

export function Clock({ state, seconds }) {
  // Chỉ lấy một lần lúc vào câu: trạng thái mới về giữa chừng không được làm thanh giờ giật
  const [bar] = useState(() => ({ animationDuration: `${state.msTotal}ms`, animationDelay: `${state.msLeft - state.msTotal}ms` }))
  return (
    <div className={`bt-clock ${seconds <= 5 ? 'hot' : ''}`} role="timer" aria-label={`Còn ${seconds} giây`}>
      <i style={bar} /><b>{seconds}</b>
    </div>
  )
}

/** Dòng tường thuật sau mỗi câu, nằm đúng chỗ thanh giờ. */
export function Swing({ reveal, pos }) {
  const moved = pos - reveal.from
  const side = TEAMS[moved < 0 ? 0 : 1]
  let text = moved === 0 ? 'Dây không nhúc nhích' : `${side} kéo được một đoạn`
  if (reveal.comeback) text = `${side} vùng lên!`
  if (reveal.flipped) text = `${side} lật ngược thế trận!`
  return (
    <p className={`bt-swing ${moved < 0 ? 't0' : moved > 0 ? 't1' : ''}`} role="status"><strong>{text}</strong></p>
  )
}

export function Podium({ state, children }) {
  const [first, second, third, ...rest] = state.ranking
  return (
    <section className="bt-end">
      <h1>{state.winner === null ? 'Hai đội hòa nhau' : `${TEAMS[state.winner]} thắng!`}</h1>
      {children}
      <div className="bt-podium">
        {[[second, 2], [first, 1], [third, 3]].map(([p, n]) => p && (
          <div key={n} className={`p${n} t${p.team}`}><strong>{p.name}</strong><span>{p.points} điểm</span><b>{n}</b></div>
        ))}
      </div>
      {rest.length > 0 && (
        <ol className="bt-rest" start={4}>
          {rest.map((p, i) => <li key={`${i}-${p.name}`} className={`t${p.team}`}><b>{i + 4}</b><span>{p.name}</span><em>{p.points}</em></li>)}
        </ol>
      )}
    </section>
  )
}
