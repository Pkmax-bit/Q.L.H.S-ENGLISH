import { Flame, Zap } from 'lucide-react'
import Arena, { Fields } from './Arena'
import { TeamHead, Clock, Swing, Podium } from './BattleParts'
import { TEAMS, LETTERS, MODE_TEXT, HOW_TO, PHASE_TEXT, verdictText, starText } from './battleShared'

/** Màn máy tính của học sinh: xem được cả trận đấu, không cần màn chiếu. */
export default function BattleDesk({ state, seconds, chosen, canBoost, pick, boost, error, online }) {
  const { me, phase, question, reveal, index, total, mode, pos } = state
  const finished = phase === 'finished'
  const verdict = me.last && (me.last.correct ? 'right' : 'wrong')

  return (
    <main className={`bt bt-stage bt-desk is-${phase} mode-${mode}`}>
      <Fields pos={pos} flood={finished ? state.winner : null} />
      <header className="bt-top">
        <TeamHead state={state} team={0} />
        <div className="bt-mid">
          {question && <span>Câu {index + 1}/{total}</span>}
          <span>{me.name}: <b>{me.points}</b> điểm</span>
          {me.streak >= 2 && <span className="bt-streak"><Flame aria-hidden="true" /> {me.streak}<span className="sr-only"> câu đúng liên tiếp</span></span>}
        </div>
        <TeamHead state={state} team={1} />
      </header>

      {phase === 'lobby' && (
        <section className="bt-ask"><div className="bt-slab bt-question">
          <h2>{PHASE_TEXT.lobby}</h2>
          <p className="bt-why">Bạn ở {TEAMS[me.team]}. {HOW_TO}</p>
        </div></section>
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

      {finished
        ? <Podium state={state}><p className="bt-mine">Bạn đứng hạng <b>{me.rank}</b> với {me.points} điểm{starText(me) && <span role="status">. {starText(me)}</span>}</p></Podium>
        : <Arena pos={pos} heaving={phase === 'reveal'} tense={phase === 'question'} />}

      {question?.options && (
        <div className="bt-options bt-picks">
          {question.options.map((o, i) => (
            <button
              type="button"
              key={o}
              disabled={phase !== 'question' || me.waiting || (chosen !== null && chosen !== i)}
              aria-pressed={chosen === i}
              aria-keyshortcuts={`${i + 1} ${LETTERS[i]}`}
              className={reveal ? (i === reveal.correct ? 'yes' : i === chosen ? 'no' : '') : ''}
              onClick={() => pick(i)}
            >
              <b>{LETTERS[i]}</b><span lang="en">{o}</span>
              {reveal ? <em>{reveal.counts[i]} bạn</em> : <kbd>{i + 1}</kbd>}
            </button>
          ))}
        </div>
      )}

      <footer className="bt-foot">
        {reveal && <p className={`bt-result ${verdict || ''}`} role="status"><b>{verdictText(me)}</b>{me.last?.correct && ` +${me.last.points}${me.last.boosted ? ' nhờ dồn sức' : ''}`}</p>}
        {question && !reveal && (canBoost || me.boosting) && (
          <button type="button" className="bt-boost" onClick={boost} disabled={me.boosting} aria-pressed={me.boosting} aria-keyshortcuts="S">
            <Zap aria-hidden="true" /> {me.boosting ? 'Đang dồn sức, câu này nhân đôi' : <>Dồn sức nhân đôi <kbd>S</kbd></>}
          </button>
        )}
        {phase === 'question' && chosen !== null && <p className="bt-tally" role="status">Đã chốt {LETTERS[chosen]}. Chờ hết giờ nhé!</p>}
        {phase === 'question' && me.waiting && <p className="bt-tally">Bạn vừa vào, chơi từ câu sau nhé.</p>}
        {error && <p role="alert" className="bt-error">{error}</p>}
        {!online && <p role="status" className="bt-offline">Mất mạng, đang nối lại. Điểm của bạn vẫn còn.</p>}
      </footer>
    </main>
  )
}
