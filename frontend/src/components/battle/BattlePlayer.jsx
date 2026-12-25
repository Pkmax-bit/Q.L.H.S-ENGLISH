import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useBattle, useSecondsLeft } from '../../hooks/useBattle'
import BattlePhone from './BattlePhone'
import BattleDesk from './BattleDesk'

const wide = window.matchMedia('(min-width: 900px)')
const watchWide = (update) => { wide.addEventListener('change', update); return () => wide.removeEventListener('change', update) }

/** Phần chơi của học sinh: vào phòng, chọn đáp án, phím tắt. Mã phòng nằm trên địa chỉ trang nên tải lại vẫn ở trong trận. */
export default function BattlePlayer() {
  const [params, setParams] = useSearchParams()
  const code = params.get('code') || ''
  const [typed, setTyped] = useState('')
  const [error, setError] = useState('')
  const [picked, setPicked] = useState(null)

  const enter = useCallback(async (call) => {
    if (!code) return
    const res = await call('battle:join', { code })
    setError(res.ok ? '' : res.message)
    if (!res.ok && res.message.startsWith('Không thấy')) setParams({}, { replace: true })
  }, [code, setParams])
  const { state, online, closed, call } = useBattle(enter)
  const seconds = useSecondsLeft(state?.deadline)
  const isWide = useSyncExternalStore(watchWide, () => wide.matches)

  const { me, phase, question, index } = state || {}
  const chosen = me ? me.choice ?? (picked?.index === index ? picked.choice : null) : null
  const canPick = phase === 'question' && !me.waiting && chosen === null
  const canBoost = Boolean(me?.boostLeft) && !me.waiting && chosen === null && (phase === 'intro' || phase === 'question')

  const pick = async (choice) => {
    if (!canPick) return
    setPicked({ index, choice })
    const res = await call('battle:answer', { index, choice })
    setError(res.ok ? '' : res.message)
    if (!res.ok) setPicked(null)
  }
  const boost = async () => {
    if (!canBoost) return
    const res = await call('battle:boost')
    setError(res.ok ? '' : res.message)
  }

  useEffect(() => {
    const press = (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable]')) return
      // Dựa vào vị trí phím, không dựa vào ký tự, để bộ gõ tiếng Việt không làm sai
      const choice = { Digit1: 0, Numpad1: 0, KeyA: 0, Digit2: 1, Numpad2: 1, KeyB: 1, Digit3: 2, Numpad3: 2, KeyC: 2, Digit4: 3, Numpad4: 3, KeyD: 3 }[e.code]
      if (choice !== undefined && choice < (question?.options?.length || 0)) pick(choice)
      if (e.code === 'KeyS') boost()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  })

  if (!state) {
    return (
      <main className="bt bt-phone bt-join">
        <form
          className="bt-slab"
          onSubmit={(e) => { e.preventDefault(); setError(''); if (typed === code) enter(call); else setParams({ code: typed }, { replace: true }) }}
        >
          <h1>Kéo co<br />cả lớp</h1>
          {closed && <p role="status">Giáo viên đã đóng phòng. Hẹn trận sau!</p>}
          <label htmlFor="bt-code">Mã phòng giáo viên đưa</label>
          <input id="bt-code" autoFocus value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="off" placeholder="000000" />
          <button type="submit" className="bt-btn" disabled={typed.length !== 6 || !online}>{online ? 'Vào đấu' : 'Đang kết nối…'}</button>
          {error && <p role="alert" className="bt-error">{error}</p>}
          <Link to="/dashboard">Về trang chính</Link>
        </form>
      </main>
    )
  }

  const View = isWide ? BattleDesk : BattlePhone
  return <View state={state} seconds={seconds} chosen={chosen} canBoost={canBoost} pick={pick} boost={boost} error={error} online={online} />
}
