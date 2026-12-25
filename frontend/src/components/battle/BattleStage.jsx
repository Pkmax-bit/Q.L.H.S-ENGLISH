import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Maximize, Volume2, VolumeX, X } from 'lucide-react'
import { useBattle, useSecondsLeft } from '../../hooks/useBattle'
import ConfirmDialog from '../common/ConfirmDialog'
import { SetPicker, MatchHistory } from './BattleModals'
import Arena, { Fields } from './Arena'
import { TeamHead, Clock, Swing, Podium } from './BattleParts'
import { TEAMS, LETTERS, MODE_TEXT, beep } from './battleShared'

const resume = (call) => call('battle:host')

/** Màn chiếu cho cả lớp, cũng là bảng điều khiển của giáo viên. */
export default function BattleStage() {
  const { state, online, call } = useBattle(resume)
  const [error, setError] = useState('')
  const [muted, setMuted] = useState(false)
  const [asking, setAsking] = useState(false)
  const [modal, setModal] = useState(null)
  const closeModal = useCallback(() => setModal(null), [])
  const seconds = useSecondsLeft(state?.deadline)

  const act = useCallback(async (event, payload) => {
    const res = await call(event, payload)
    setError(res.ok ? '' : res.message)
  }, [call])
  const control = (action, more) => act('battle:control', { action, ...more })

  const { phase, reveal, pos = 0 } = state || {}
  const lastSound = useRef('')
  useEffect(() => {
    const key = `${phase}:${state?.index}:${seconds}`
    if (muted || !phase || lastSound.current === key) return
    const enteredPhase = !lastSound.current.startsWith(`${phase}:${state.index}:`)
    lastSound.current = key
    if (phase === 'countdown' && seconds <= 3 && seconds > 0) beep([440])
    else if (phase === 'question' && enteredPhase) beep([880, 1175])
    else if (phase === 'question' && seconds <= 5 && seconds > 0) beep([620], { len: 0.06 })
    else if (phase === 'reveal' && enteredPhase) beep([110, 98, 82, 73], { type: 'sawtooth', vol: 0.12, len: 0.22 })
    else if (phase === 'finished' && enteredPhase) beep([523, 659, 784, 1047], { len: 0.2 })
  }, [phase, seconds, muted, state?.index])

  if (!state) {
    return (
      <main className="bt bt-gate">
        <Fields pos={0} />
        <div className="bt-slab">
          <h1>Kéo co<br />cả lớp</h1>
          <p>Hai đội, một sợi dây. Trả lời đúng và nhanh để kéo dây về phía mình.</p>
          <button type="button" className="bt-btn" disabled={!online} onClick={() => act('battle:host', { create: true })}>
            {online ? 'Mở phòng đấu' : 'Đang kết nối…'}
          </button>
          {error && <p role="alert" className="bt-error">{error}</p>}
          <p>
            <button type="button" className="bt-link" disabled={!online} onClick={() => setModal('history')}>Các trận gần đây</button>
            <Link to="/dashboard">Về trang chính</Link>
          </p>
        </div>
        <Arena pos={0} />
        {modal === 'history' && <MatchHistory call={call} onClose={closeModal} />}
      </main>
    )
  }

  const { players, question, index, total, mode, teams } = state
  const answered = players.filter((p) => p.answered).length
  const here = players.filter((p) => p.online).length
  const finished = phase === 'finished'

  return (
    <main className={`bt bt-stage is-${phase} mode-${mode}`}>
      <Fields pos={pos} flood={finished ? state.winner : null} />

      <header className="bt-top">
        <TeamHead state={state} team={0} />
        <div className="bt-mid">
          {index >= 0 && !finished && <span>Câu {index + 1}/{total}</span>}
          <span>Phòng <b>{state.code}</b></span>
          <nav className="bt-tools" aria-label="Màn chiếu">
            <button type="button" onClick={() => setMuted(!muted)} aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}>{muted ? <VolumeX /> : <Volume2 />}</button>
            <button type="button" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())} aria-label="Toàn màn hình"><Maximize /></button>
            <button type="button" onClick={() => setAsking(true)} aria-label="Đóng phòng"><X /></button>
          </nav>
        </div>
        <TeamHead state={state} team={1} />
      </header>

      {phase === 'lobby' && (
        <section className="bt-lobby">
          <div className="bt-slab bt-code">
            <p>Mở mục <b>Kéo co cả lớp</b> trên điện thoại hoặc máy tính rồi nhập mã</p>
            <strong aria-label={`Mã phòng ${state.code.split('').join(' ')}`}>{state.code.slice(0, 3)} {state.code.slice(3)}</strong>
          </div>
          {[0, 1].map((t) => (
            <ul key={t} className={`bt-names t${t} ${teams[t].size > 10 ? 'many' : ''}`} aria-label={`Thành viên ${TEAMS[t]}`}>
              {players.filter((p) => p.team === t).map((p) => <li key={p.id} title={p.name}>{teams[t].size > 10 ? p.name.trim().split(/\s+/).slice(-2).join(' ') : p.name}</li>)}
            </ul>
          ))}
        </section>
      )}

      {phase === 'countdown' && <p className="bt-count" key={seconds}>{seconds > 3 ? 'Vào vị trí' : seconds || 'Kéo!'}</p>}

      {question && (
        <section className="bt-ask">
          <div className="bt-slab bt-question">
            {MODE_TEXT[mode] && <p className="bt-mode"><b>{MODE_TEXT[mode].title}</b> {MODE_TEXT[mode].note}</p>}
            <h2 lang="en">{question.q}</h2>
            {reveal?.why && <p className="bt-why">{reveal.why}</p>}
          </div>
          {phase === 'question' && <Clock key={`${index}-${Math.round(state.deadline / 1000)}`} state={state} seconds={seconds} />}
          {reveal && <Swing reveal={reveal} pos={pos} />}
        </section>
      )}

      {finished ? <Podium state={state} /> : <Arena pos={pos} heaving={phase === 'reveal'} tense={phase === 'question'} />}

      {question?.options && (
        <ol className="bt-options">
          {question.options.map((o, i) => (
            <li key={o} className={reveal ? (i === reveal.correct ? 'right' : 'wrong') : ''}>
              <b>{LETTERS[i]}</b><span lang="en">{o}</span>{reveal && <em>{reveal.counts[i]} bạn</em>}
            </li>
          ))}
        </ol>
      )}

      <footer className="bt-foot">
        {phase === 'lobby' && (
          <>
            <div className="bt-packs" role="group" aria-label="Chủ đề câu hỏi">
              {state.packs.map((p) => (
                <button type="button" key={p.id} aria-pressed={p.id === state.pack} onClick={() => control('pack', { pack: p.id })}>{p.title}</button>
              ))}
              <button type="button" aria-pressed={!!state.custom} title={state.custom || undefined} onClick={() => setModal('sets')}>{state.custom || 'Bài tập của tôi'}</button>
            </div>
            <button type="button" className="bt-btn soft" onClick={() => control('shuffle')}>Xáo đội</button>
            <button type="button" className="bt-btn" onClick={() => control('start')} disabled={!teams[0].size || !teams[1].size}>
              {teams[0].size && teams[1].size ? `Bắt đầu với ${here} bạn` : 'Chờ mỗi đội ít nhất một bạn'}
            </button>
          </>
        )}
        {phase === 'question' && <p className="bt-tally"><b>{answered}</b>/{here} bạn đã chốt</p>}
        {reveal?.best.length > 0 && (
          <ul className="bt-best" aria-label="Kéo mạnh nhất câu này">
            {reveal.best.map((b) => (
              <li key={b.name + b.points} className={`t${b.team}`}>{b.name} <b>+{b.points}</b>{b.boosted ? ' dồn sức' : b.streak >= 3 ? ` chuỗi ${b.streak}` : ''}</li>
            ))}
          </ul>
        )}
        {finished && <button type="button" className="bt-btn" onClick={() => control('rematch')}>Đấu trận nữa</button>}
        {finished && state.saved !== null && <p role="status" className="bt-tally">{state.saved ? 'Đã lưu kết quả' : 'Chưa lưu được kết quả trận này'}</p>}
        {error && <p role="alert" className="bt-error">{error}</p>}
        {!online && <p role="status" className="bt-error">Mất kết nối, đang nối lại…</p>}
      </footer>

      {modal === 'sets' && <SetPicker call={call} onClose={closeModal} />}
      <ConfirmDialog
        isOpen={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => { setAsking(false); control('close') }}
        title="Đóng phòng đấu?"
        message="Cả lớp sẽ rời phòng. Trận chưa đấu xong thì không được lưu."
        confirmText="Đóng phòng"
      />
    </main>
  )
}
