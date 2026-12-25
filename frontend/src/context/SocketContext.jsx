import { createContext, useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { useAuth } from '../hooks/useAuth'
import authService from '../services/auth.service'

export const SocketContext = createContext(null)

export function SocketProvider({ children }) {
  const [socket, setSocket] = useState(null)
  const { user } = useAuth()

  useEffect(() => {
    if (!user) {
      if (socket) {
        socket.disconnect()
        setSocket(null)
      }
      return
    }

    const newSocket = io(import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001', {
      // Đọc lại token ở mỗi lần nối, vì token có thể đã được làm mới từ lần trước
      auth: (send) => send({ token: localStorage.getItem('accessToken') }),
      transports: ['websocket', 'polling'],
    })

    newSocket.on('connect', () => {
      console.log('Socket connected')
    })

    // Token hết hạn thì server từ chối và socket.io không tự thử lại nữa:
    // gọi API một lần để làm mới token, có token mới mới nối lại
    newSocket.on('connect_error', async (err) => {
      if (err.message !== 'Invalid token') return
      const old = localStorage.getItem('accessToken')
      await authService.getProfile().catch(() => {})
      const fresh = localStorage.getItem('accessToken')
      if (fresh && fresh !== old && !newSocket.connected) newSocket.connect()
    })

    newSocket.on('disconnect', () => {
      console.log('Socket disconnected')
    })

    setSocket(newSocket)

    return () => {
      newSocket.disconnect()
    }
  }, [user]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <SocketContext.Provider value={socket}>
      {children}
    </SocketContext.Provider>
  )
}
