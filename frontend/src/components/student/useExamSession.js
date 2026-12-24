import { useCallback, useEffect, useRef, useState } from 'react'
import submissionsService from '../../services/submissions.service'
import { mergeAnswers } from './learning'

const SAVE_DELAY_MS = 1000
const RETRY_MS = 4000

const draftKey = (submissionId) => `draft_answers_${submissionId}`

function readLocal(submissionId) {
  try { return JSON.parse(localStorage.getItem(draftKey(submissionId))) || {} } catch { return {} }
}

/** Đọc lại rồi chỉ ghi câu vừa đổi, để tab khác của cùng bài không bị ghi đè. */
function writeLocal(submissionId, changed) {
  try { localStorage.setItem(draftKey(submissionId), JSON.stringify({ ...readLocal(submissionId), ...changed })) } catch { /* bộ nhớ đầy hoặc bị chặn: vẫn còn bản trên máy chủ */ }
}

const isTemporary = (err) => !err.response || err.response.status >= 500 || err.response.status === 429

const toPayload = (questionId, answer) => ({
  question_id: questionId,
  answer_text: answer?.answer_text ?? null,
  selected_option_index: answer?.selected_option_index ?? null,
})

/**
 * Giữ câu trả lời khi làm bài: ghi ngay trên máy, lưu lên máy chủ sau mỗi lần đổi,
 * mất mạng thì tự lưu và tự nộp lại khi có mạng.
 * submitState: idle | sending | waiting (đã bấm nộp hoặc hết giờ, đang chờ mạng).
 */
export function useExamSession({ questions, onSubmitted, onError }) {
  const [answers, setAnswers] = useState({})
  const [offline, setOffline] = useState(false)
  const [submitState, setSubmitState] = useState('idle')
  const ref = useRef({ id: null, answers: {}, timer: null, saving: false, submit: 'idle', closed: false })
  const latest = useRef({})
  latest.current = { questions, onSubmitted, onError }

  const update = useCallback((changed) => {
    const session = ref.current
    session.answers = { ...session.answers, ...changed }
    setAnswers(session.answers)
    if (session.id) writeLocal(session.id, changed)
  }, [])

  const setSubmit = useCallback((state) => {
    ref.current.submit = state
    setSubmitState(state)
  }, [])

  const later = useCallback((run, ms) => {
    clearTimeout(ref.current.timer)
    if (!ref.current.closed) ref.current.timer = setTimeout(run, ms)
  }, [])

  const finish = useCallback((result) => {
    const session = ref.current
    if (!session.id || session.closed) return
    clearTimeout(session.timer)
    const { id } = session
    session.id = null
    try { localStorage.removeItem(draftKey(id)) } catch { /* không quan trọng */ }
    latest.current.onSubmitted({ id, ...result })
  }, [])

  const save = useCallback(async () => {
    const session = ref.current
    const { id } = session
    if (!id || session.saving || session.submit !== 'idle') return
    const dirty = Object.entries(session.answers).filter(([, answer]) => answer.pending)
    if (dirty.length === 0) return

    session.saving = true
    let next = null
    try {
      await submissionsService.saveDraft(id, dirty.map(([questionId, answer]) => toPayload(questionId, answer)))
      setOffline(false)
      const unchanged = dirty.filter(([questionId, answer]) => session.answers[questionId] === answer)
      update(Object.fromEntries(unchanged.map(([questionId, answer]) => [questionId, { ...answer, pending: false }])))
      if (unchanged.length < dirty.length) next = SAVE_DELAY_MS
    } catch (err) {
      if (isTemporary(err)) {
        setOffline(true)
        next = RETRY_MS
      } else if (err.response.status === 409 && session.id) {
        finish({ alreadySubmitted: true })
      }
    } finally {
      session.saving = false
    }
    if (next && session.submit === 'idle') later(save, next)
  }, [finish, later, update])

  const submit = useCallback(async () => {
    const session = ref.current
    if (!session.id || session.submit === 'sending') return
    clearTimeout(session.timer)
    setSubmit('sending')
    try {
      const payload = latest.current.questions.map((q) => toPayload(q.id, session.answers[q.id]))
      const { data } = await submissionsService.submit(session.id, { answers: payload })
      finish(data.data)
    } catch (err) {
      if (isTemporary(err)) {
        setOffline(true)
        setSubmit('waiting')
        later(submit, RETRY_MS)
      } else if (err.response.status === 409) {
        // Lần nộp trước đã tới máy chủ, hoặc bài đã nộp ở tab hay máy khác
        finish({ alreadySubmitted: true })
      } else {
        setSubmit('idle')
        latest.current.onError(err.response.data?.message || 'Nộp bài thất bại')
      }
    }
  }, [finish, later, setSubmit])

  const keepWorking = useCallback(() => {
    if (ref.current.submit !== 'waiting') return
    setSubmit('idle')
    later(save, SAVE_DELAY_MS)
  }, [later, save, setSubmit])

  const updateAnswer = useCallback((questionId, field, value) => {
    const previous = ref.current.answers[questionId]
    const pending = field !== 'flagged' || !!previous?.pending
    update({ [questionId]: { ...previous, [field]: value, pending } })
    if (pending && ref.current.submit === 'idle') later(save, SAVE_DELAY_MS)
  }, [later, save, update])

  /** Gọi với kết quả của API bắt đầu làm bài. */
  const restore = useCallback((submission) => {
    ref.current.id = submission.id
    update(mergeAnswers(readLocal(submission.id), submission.saved_answers))
    save()
  }, [save, update])

  useEffect(() => {
    const session = ref.current
    session.closed = false
    const onOnline = () => {
      setOffline(false)
      if (session.submit === 'waiting') submit()
      else save()
    }
    const onOffline = () => setOffline(true)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      session.closed = true
      clearTimeout(session.timer)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      save()
    }
  }, [save, submit])

  return { answers, updateAnswer, restore, submit, keepWorking, offline, submitState }
}
