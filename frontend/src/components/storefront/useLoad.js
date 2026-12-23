import { useCallback, useEffect, useState } from 'react'

const LOADING = { loading: true, data: null, error: null }

/**
 * Tải dữ liệu cho trang công khai. Khác useFetch: bắt đầu ở trạng thái đang tải,
 * giữ nguyên lỗi (cần mã 404) và bỏ kết quả cũ khi đổi khóa học.
 */
export function useLoad(request, deps = []) {
  const [state, setState] = useState(LOADING)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    setState(LOADING)
    request().then(
      (res) => alive && setState({ loading: false, data: res.data?.data ?? null, error: null }),
      (error) => alive && setState({ loading: false, data: null, error })
    )
    return () => {
      alive = false
    }
  }, [...deps, attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  return { ...state, reload }
}
