/** Số icon lửa hiển thị theo độ dài chuỗi (đồng bộ backend) */
export function getStreakFireCount(streakDays) {
  if (!streakDays || streakDays < 1) return 0
  if (streakDays >= 30) return 5
  if (streakDays >= 14) return 4
  if (streakDays >= 7) return 3
  if (streakDays >= 3) return 2
  return 1
}

export function getStreakLabel(streakDays) {
  if (!streakDays) return 'Bắt đầu chuỗi hôm nay!'
  if (streakDays >= 30) return 'Huyền thoại!'
  if (streakDays >= 14) return 'Siêu sao!'
  if (streakDays >= 7) return 'Giữ vững phong độ!'
  if (streakDays >= 3) return 'Đang lên!'
  return 'Khởi đầu tốt!'
}
