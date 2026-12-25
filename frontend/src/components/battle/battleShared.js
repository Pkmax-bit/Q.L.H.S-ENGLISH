export const TEAMS = ['Đội Cam', 'Đội Xanh']
/** Dòng báo sao sau trận. Chưa lưu xong thì chưa có gì để nói. */
export const starText = ({ stars, points }) => {
  if (stars > 0) return `+${stars} sao để dùng ở Cửa hàng`
  return stars === 0 && points > 0 ? 'Hôm nay bạn đã nhận đủ sao từ Kéo co' : ''
}

export const LETTERS = ['A', 'B', 'C', 'D']
export const MODE_TEXT = {
  speed: { title: 'Tăng tốc', note: '8 giây, sức kéo gấp rưỡi' },
  final: { title: 'Câu quyết định', note: 'Sức kéo gấp đôi' },
}
export const PHASE_TEXT = { lobby: 'Chờ giáo viên bắt đầu', countdown: 'Vào vị trí!' }
export const HOW_TO = 'Đúng 3 câu liền là kéo mạnh gấp rưỡi. Nút Dồn sức nhân đôi một câu, cả trận chỉ dùng được một lần.'

export const verdictText = (me) => {
  if (me.last?.correct) return 'Đúng rồi!'
  if (me.last?.answered) return 'Sai mất rồi'
  return me.waiting ? 'Bạn chơi từ câu sau' : 'Chưa kịp chốt'
}

let ctx
/** Tiếng còi, tiếng tích tắc và nhịp kéo, tạo bằng mã nên không phải tải file. */
export function beep(freqs, { type = 'square', vol = 0.06, len = 0.12 } = {}) {
  ctx = ctx || new AudioContext()
  freqs.forEach((f, i) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const at = ctx.currentTime + i * len
    osc.type = type
    osc.frequency.setValueAtTime(f, at)
    gain.gain.setValueAtTime(vol, at)
    gain.gain.exponentialRampToValueAtTime(0.001, at + len)
    osc.connect(gain).connect(ctx.destination)
    osc.start(at)
    osc.stop(at + len)
  })
}
