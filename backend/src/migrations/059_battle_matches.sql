-- ========== 059_battle_matches.sql ==========
-- KÉO CO CẢ LỚP: lưu kết quả từng trận và cho phép thưởng sao.
-- Chạy lại nhiều lần vẫn an toàn. Chưa chạy thì vẫn đấu được, chỉ không lưu kết quả và không thưởng sao.

CREATE TABLE IF NOT EXISTS battle_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  pack_title text NOT NULL,
  winner smallint CHECK (winner IN (0, 1)),
  players jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_battle_matches_host ON battle_matches(host_id, created_at DESC);

ALTER TABLE student_point_ledger DROP CONSTRAINT IF EXISTS student_point_ledger_reason_check;
ALTER TABLE student_point_ledger ADD CONSTRAINT student_point_ledger_reason_check
  CHECK (reason IN ('assignment_score', 'purchase', 'adjust', 'battle'));

ALTER TABLE battle_matches ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE battle_matches IS 'Kết quả các trận Kéo co cả lớp đã đấu xong';
COMMENT ON COLUMN battle_matches.winner IS '0 là Đội Cam, 1 là Đội Xanh, NULL là hòa';
COMMENT ON COLUMN battle_matches.players IS 'Xếp theo hạng: [{id, team, points, correct}]. Không chép tên, tên đọc từ profiles';

NOTIFY pgrst, 'reload schema';
