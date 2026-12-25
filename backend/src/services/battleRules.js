/** Luật kéo co hai đội. Chỉ có tính toán: không đọc đồng hồ, không giữ trạng thái. */

const TOTAL = 12;
const MIN_QUESTIONS = 6;
const STARS_PER_DAY = 30;
const WIN_STARS = 3;
const STREAK_FROM = 3;
const EDGE = 100;
// Hai đội trong một lớp thường chỉ hơn kém nhau 100–300 sức kéo, bước nhỏ quá thì dây như đứng yên
const STEP = 70;
const COMEBACK_FROM = 40;

/** Câu giữa trận gấp gáp hơn, câu cuối kéo mạnh gấp đôi để chưa đội nào chắc thắng. */
const MODES = {
  normal: { seconds: 14, pull: 1 },
  speed: { seconds: 8, pull: 1.5 },
  final: { seconds: 14, pull: 2 },
};

const modeAt = (index, total = TOTAL) => {
  if (index === total - 1) return 'final';
  return index === Math.floor(total / 2) ? 'speed' : 'normal';
};

/** @param {{correct: boolean, msLeft: number, limitMs: number, streak: number, boosted: boolean}} a streak đã tính cả câu này */
const scoreAnswer = ({ correct, msLeft, limitMs, streak, boosted }) => {
  if (!correct) return 0;
  const speed = Math.min(1, Math.max(0, msLeft / limitMs));
  return Math.round((500 + 500 * speed) * (streak >= STREAK_FROM ? 1.5 : 1) * (boosted ? 2 : 1));
};

/**
 * Sức của đội là TRUNG BÌNH trên đầu người, nên lớp lẻ hay đội ít người vẫn công bằng.
 * pos âm là dây nghiêng về đội 0 (trái), dương là về đội 1 (phải).
 */
const pullRope = ({ pos, sums, sizes, mode }) => {
  const powers = sums.map((s, i) => (sizes[i] ? Math.round(s / sizes[i]) : 0));
  let delta = ((powers[1] - powers[0]) / 1000) * STEP * MODES[mode].pull;
  const comeback = Math.abs(pos) >= COMEBACK_FROM && pos * delta < 0;
  if (comeback) delta *= 1.3;
  const next = Math.round(Math.min(EDGE, Math.max(-EDGE, pos + delta)) * 10) / 10;
  return { pos: next, powers, comeback, flipped: pos * next < 0 };
};

/** Mỗi câu đúng một sao, đội thắng thêm ba. Không đúng câu nào thì không có sao, kể cả khi đội thắng. */
const starsFor = ({ correct, team }, winner) => (correct ? correct + (team === winner ? WIN_STARS : 0) : 0);

const winnerOf = (pos) => (pos === 0 ? null : pos < 0 ? 0 : 1);

const rank = (players) => [...players].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'vi'));

const shuffle = (list, random = Math.random) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

module.exports = {
  TOTAL, MIN_QUESTIONS, STARS_PER_DAY, starsFor,
  STREAK_FROM, MODES, modeAt, scoreAnswer, pullRope, winnerOf, rank, shuffle,
};
