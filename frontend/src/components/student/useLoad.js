import { useCallback, useEffect, useState } from 'react'

/** Tải dữ liệu theo key; retry() tải lại. Kết quả của key cũ bị bỏ qua. */
export function useLoad(load, key) {
  const [state, setState] = useState({ key: null, data: null, error: false })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    setState({ key, data: null, error: false })
    load().then(
      (data) => live && setState({ key, data, error: false }),
      () => live && setState({ key, data: null, error: true })
    )
    return () => { live = false }
  }, [key, attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const current = state.key === key ? state : { data: null, error: false }
  return { data: current.data, error: current.error, loading: !current.data && !current.error, retry }
}
