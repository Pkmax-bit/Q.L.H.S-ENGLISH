import { useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react'
import { SocketContext } from '../context/SocketContext'

/**
 * Nối vào phòng kéo co. Máy chủ gửi trọn trạng thái mỗi lần có thay đổi; ở đây chỉ giữ bản mới nhất.
 * @param {(call: Function) => Promise<object> | undefined} enter gọi mỗi lần có kết nối, để rớt mạng xong tự vào lại
 */
export function useBattle(enter) {
  const socket = useContext(SocketContext)
  const [state, setState] = useState(null)
  const [online, setOnline] = useState(false)
  const [closed, setClosed] = useState(false)

  const receive = useCallback((next) => {
    // Máy chủ gửi số ms còn lại, không gửi giờ, nên đồng hồ máy học sinh lệch cũng không sao
    setState(next && { ...next, deadline: next.msLeft === null ? null : performance.now() + next.msLeft })
  }, [])

  const call = useCallback((event, payload = {}) => new Promise((resolve) => {
    if (!socket) { resolve({ ok: false, message: 'Đang kết nối, thử lại sau giây lát' }); return }
    socket.timeout(5000).emit(event, payload, (err, res) => {
      if (err) { resolve({ ok: false, message: 'Mạng chậm quá, bấm lại nhé' }); return }
      if (res.ok && res.state) { receive(res.state); setClosed(false) }
      resolve(res)
    })
  }), [socket, receive])

  useEffect(() => {
    if (!socket) return undefined
    const connect = () => { setOnline(true); enter(call) }
    const drop = () => setOnline(false)
    // Máy ngủ hoặc tab nằm nền lâu thì đồng hồ có thể lệch: quay lại là hỏi máy chủ lần nữa
    const wake = () => { if (!document.hidden && socket.connected) enter(call) }
    const update = (next) => { receive(next); setClosed(!next) }
    socket.on('connect', connect)
    socket.on('disconnect', drop)
    socket.on('battle:state', update)
    document.addEventListener('visibilitychange', wake)
    if (socket.connected) connect()
    return () => {
      document.removeEventListener('visibilitychange', wake)
      socket.off('connect', connect)
      socket.off('disconnect', drop)
      socket.off('battle:state', update)
      socket.emit('battle:leave', {})
    }
  }, [socket, call, receive, enter])

  return { state, online, closed, call }
}

/** Số giây còn lại, làm tròn lên. */
export function useSecondsLeft(deadline) {
  const [now, setNow] = useState(() => performance.now())
  useLayoutEffect(() => {
    if (!deadline) return undefined
    const left = (t) => Math.ceil((deadline - t) / 1000)
    // Chỉ vẽ lại khi con số đổi
    const tick = () => setNow((old) => (left(old) === left(performance.now()) ? old : performance.now()))
    tick()
    const id = setInterval(tick, 100)
    return () => clearInterval(id)
  }, [deadline])
  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null
}
