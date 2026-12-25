import { useAuth } from '../hooks/useAuth'
import BattleStage from '../components/battle/BattleStage'
import BattlePlayer from '../components/battle/BattlePlayer'
import '../components/battle/battle.css'

export default function BattlePage() {
  const { user } = useAuth()
  return (
    <>
      {/* Không đặt precedence: React sẽ chờ phông tải xong mới hiện trang */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anton&display=swap" />
      {user.role === 'student' ? <BattlePlayer /> : <BattleStage />}
    </>
  )
}
