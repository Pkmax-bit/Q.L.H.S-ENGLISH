import { Flame, Zap } from 'lucide-react'
import { TEAMS, LETTERS, MODE_TEXT, HOW_TO, PHASE_TEXT, verdictText, starText } from './battleShared'

/** Màn điện thoại của học sinh. */
export default function BattlePhone({ state, seconds, chosen, canBoost, pick, boost, error, online }) {
  const { me, phase, question, reveal, index, total, mode, pos } = state
  const winning = pos !== 0 && (pos < 0) === (me.team === 0)
  const verdict = me.last && (me.last.correct ? 'right' : 'wrong')

  return (
    <main className={`bt bt-phone t${me.team} is-${phase} ${verdict || ''}`}>
      <header>
        <strong>{TEAMS[me.team]}</strong>
        <span className="bt-points"><b>{me.points}</b> điểm</span>
        {me.streak >= 2 && <span className="bt-streak"><Flame aria-hidden="true" /> {me.streak}<span className="sr-only"> câu đúng liên tiếp</span></span>}
      </header>
      <div className="bt-mini" role="img" aria-label={pos === 0 ? 'Hai đội ngang nhau' : winning ? 'Đội bạn đang dẫn' : 'Đội bạn đang bị dẫn'}>
        <i /><b style={{ transform: `translateX(${pos * 0.46}%)` }} />
      </div>

      {(phase === 'lobby' || phase === 'countdown') && (
        <section className="bt-big">
          <h1>{phase === 'countdown' && seconds <= 3 ? seconds || 'Kéo!' : PHASE_TEXT[phase]}</h1>
          <p>{me.name}, bạn ở {TEAMS[me.team]}.</p>
          {phase === 'lobby' && <p>{HOW_TO}</p>}
        </section>
      )}

      {question && (
        <section className="bt-play">
          <p className="bt-meta">
            <span>Câu {index + 1}/{total}</span>
            {MODE_TEXT[mode] && <b>{MODE_TEXT[mode].title}</b>}
            {phase === 'question' && <strong className={seconds <= 5 ? 'hot' : ''} role="timer" aria-label={`Còn ${seconds} giây`}>{seconds}</strong>}
          </p>
          {reveal && (
            <div className="bt-verdict" role="status">
              <h1>{verdictText(me)}</h1>
              {me.last?.correct && <p className="bt-gain">+{me.last.points}{me.last.boosted && ' nhờ dồn sức'}</p>}
            </div>
          )}
          <h2 lang="en">{question.q}</h2>
          {question.options ? (
            <div className="bt-picks">
              {question.options.map((o, i) => (
                <button
                  type="button"
                  key={o}
                  disabled={phase !== 'question' || me.waiting || (chosen !== null && chosen !== i)}
                  aria-pressed={chosen === i}
                  className={reveal ? (i === reveal.correct ? 'yes' : i === chosen ? 'no' : '') : ''}
                  onClick={() => pick(i)}
                >
                  <b>{LETTERS[i]}</b><span lang="en">{o}</span>
                </button>
              ))}
            </div>
          ) : <p className="bt-ready">Đọc câu hỏi, đáp án sắp hiện</p>}
          {reveal?.why && <p className="bt-why">{reveal.why}</p>}
          {phase === 'question' && me.waiting && <p className="bt-why">Bạn vừa vào, chơi từ câu sau nhé.</p>}
          {phase === 'question' && chosen !== null && <p className="bt-why" role="status">Đã chốt {LETTERS[chosen]}. Chờ hết giờ nhé!</p>}
          {!reveal && (canBoost || me.boosting) && (
            <button type="button" className="bt-boost" onClick={boost} disabled={me.boosting} aria-pressed={me.boosting}>
              <Zap aria-hidden="true" /> {me.boosting ? 'Đang dồn sức, câu này nhân đôi' : 'Dồn sức nhân đôi'}
            </button>
          )}
        </section>
      )}

      {phase === 'finished' && (
        <section className="bt-big">
          <h1>{state.winner === null ? 'Hòa!' : state.winner === me.team ? 'Đội bạn thắng!' : 'Đội bạn thua trận này'}</h1>
          <p className="bt-rank">Hạng <b>{me.rank}</b></p>
          <p>{me.points} điểm</p>
          {starText(me) && <p role="status"><b>{starText(me)}</b></p>}
        </section>
      )}

      {error && <p role="alert" className="bt-error">{error}</p>}
      {!online && <p role="status" className="bt-offline">Mất mạng, đang nối lại. Điểm của bạn vẫn còn.</p>}
    </main>
  )
}
