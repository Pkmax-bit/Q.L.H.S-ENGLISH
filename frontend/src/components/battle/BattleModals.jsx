import { useEffect, useState } from 'react'
import Modal from '../common/Modal'
import { TEAMS } from './battleShared'

function useLoad(call, event) {
  const [res, setRes] = useState(null)
  useEffect(() => {
    let live = true
    call(event).then((r) => { if (live) setRes(r) })
    return () => { live = false }
  }, [call, event])
  return res
}

const Note = ({ children }) => <p className="py-6 text-center text-stone-600">{children}</p>

/** Chọn một bài tập trắc nghiệm giáo viên đã soạn làm đề cho trận. */
export function SetPicker({ call, onClose }) {
  const res = useLoad(call, 'battle:sets')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const choose = async (id) => {
    setBusy(true)
    const done = await call('battle:use-set', { id })
    setBusy(false)
    if (done.ok) onClose(); else setError(done.message)
  }

  return (
    <Modal isOpen onClose={onClose} title="Đấu bằng bài tập của tôi">
      <p className="text-sm text-stone-600">Đáp án hiện cho cả lớp sau mỗi câu, nên đừng chọn bài học sinh còn phải nộp.</p>
      {!res && <Note>Đang tải bài tập…</Note>}
      {(error || (res && !res.ok)) && <p role="alert" className="mt-3 font-medium text-red-700">{error || res.message}</p>}
      {res?.ok && !res.sets.length && <Note>Bạn chưa soạn bài tập nào. Vào mục Bài tập để tạo câu trắc nghiệm.</Note>}
      <ul className="mt-3 space-y-2">
        {res?.ok && res.sets.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              disabled={busy || s.count < res.min}
              onClick={() => choose(s.id)}
              className="flex min-h-12 w-full items-center gap-3 rounded-lg border border-stone-300 px-4 py-2 text-left text-stone-900 enabled:cursor-pointer enabled:hover:border-stone-900 disabled:bg-stone-100 disabled:text-stone-500"
            >
              <span className="min-w-0 flex-1 break-words font-medium">{s.title}</span>
              <span className="shrink-0 text-right text-sm">
                {s.count < res.min ? `${s.count} câu dùng được, cần ${res.min}` : `${s.count} câu`}
                {s.published && <span className="block">Đang giao cho lớp</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}

export function MatchHistory({ call, onClose }) {
  const res = useLoad(call, 'battle:history')
  return (
    <Modal isOpen onClose={onClose} title="Các trận gần đây">
      {!res && <Note>Đang tải kết quả…</Note>}
      {res && !res.ok && <p role="alert" className="font-medium text-red-700">{res.message}</p>}
      {res?.ok && !res.matches.length && <Note>Chưa có trận nào. Đấu xong một trận là kết quả nằm ở đây.</Note>}
      <ul className="space-y-2">
        {res?.ok && res.matches.map((m) => (
          <li key={m.id}>
            <details className="rounded-lg border border-stone-300 px-4 py-3 text-stone-900">
              <summary className="cursor-pointer font-medium">
                {m.title}: {m.winner === null ? 'hòa' : `${TEAMS[m.winner]} thắng`}
                <span className="block text-sm font-normal text-stone-600">
                  {new Date(m.at).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}, {m.players.length} bạn
                </span>
              </summary>
              <table className="mt-3 w-full text-sm">
                <thead><tr className="text-left text-stone-600"><th className="py-1">Hạng</th><th>Tên</th><th>Đội</th><th className="text-right">Câu đúng</th><th className="text-right">Điểm</th></tr></thead>
                <tbody>
                  {m.players.map((p, i) => (
                    <tr key={`${i}-${p.name}`} className="border-t border-stone-200">
                      <td className="py-1">{i + 1}</td><td>{p.name}</td><td>{TEAMS[p.team]}</td><td className="text-right">{p.correct}</td><td className="text-right">{p.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
