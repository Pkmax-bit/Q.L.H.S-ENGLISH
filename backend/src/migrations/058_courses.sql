-- ========== 058_courses.sql ==========
-- BÁN KHÓA HỌC: trang bán và đơn đặt mua.
--
-- Một khóa học là "trang bán" đứng trước một LỚP có sẵn. Bài học, tiến độ, bài
-- tập vẫn nằm ở lớp; bảng courses chỉ giữ phần để bán (giá, mô tả, học thử).
-- Mua xong nghĩa là được ghi danh vào lớp đó.
--
-- Tiền đi bằng chuyển khoản, admin đối chiếu sao kê rồi bấm xác nhận. Không có
-- cổng thanh toán nào gọi về đây.

CREATE TABLE IF NOT EXISTS courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  subtitle text,
  description text,
  cover_url text,
  level text,
  category text,
  price integer NOT NULL DEFAULT 0,
  compare_at_price integer,
  class_id uuid REFERENCES classes(id) ON DELETE SET NULL,
  preview_lesson_ids uuid[] NOT NULL DEFAULT '{}',
  outcomes text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT courses_price_check CHECK (price >= 0),
  CONSTRAINT courses_compare_at_price_check CHECK (compare_at_price IS NULL OR compare_at_price >= 0),
  CONSTRAINT courses_status_check CHECK (status IN ('draft', 'published')),
  -- Xóa lớp thì class_id về NULL: khóa nháp chỉ mất liên kết, còn khóa đang bán
  -- vấp ràng buộc này nên lớp không xóa được.
  CONSTRAINT courses_published_needs_class CHECK (status = 'draft' OR class_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_courses_status ON courses(status, sort_order);
CREATE INDEX IF NOT EXISTS idx_courses_class ON courses(class_id);

CREATE TABLE IF NOT EXISTS course_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  access_token text NOT NULL,
  -- Khóa đã có đơn thì không xóa được, muốn ngừng bán thì đưa về nháp. Không ghi
  -- RESTRICT vì Postgres 18 trả mã lỗi khác (23001), code đang bắt 23503.
  course_id uuid NOT NULL REFERENCES courses(id),
  student_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL,
  note text,
  amount integer NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  confirming_at timestamptz,
  paid_at timestamptz,
  confirmed_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT course_orders_amount_check CHECK (amount >= 0),
  CONSTRAINT course_orders_status_check CHECK (status IN ('pending', 'paid', 'cancelled'))
);

CREATE INDEX IF NOT EXISTS idx_course_orders_status ON course_orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_course_orders_course ON course_orders(course_id);
CREATE INDEX IF NOT EXISTS idx_course_orders_student ON course_orders(student_id);

-- Học viên đã đăng nhập chỉ có một đơn chờ cho mỗi khóa, bấm đặt hai lần vẫn một đơn
CREATE UNIQUE INDEX IF NOT EXISTS uniq_course_orders_pending_student
  ON course_orders(course_id, student_id)
  WHERE status = 'pending' AND student_id IS NOT NULL;

-- Chốt chặn cuối: một đơn không bao giờ sinh hai khoản thu
CREATE UNIQUE INDEX IF NOT EXISTS uniq_finances_course_order
  ON finances(reference_id)
  WHERE reference_type = 'course_order';

ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_orders ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE courses IS 'Trang bán khóa học, đứng trước một lớp có sẵn (class_id)';
COMMENT ON TABLE course_orders IS 'Đơn đặt mua khóa học, thanh toán chuyển khoản và admin xác nhận tay';
COMMENT ON COLUMN course_orders.code IS 'Mã đơn, cũng là nội dung chuyển khoản';
COMMENT ON COLUMN course_orders.access_token IS 'Bí mật để khách chưa có tài khoản xem lại đơn của mình';
COMMENT ON COLUMN course_orders.amount IS 'Giá chụp lại lúc đặt, đổi giá khóa sau đó không ảnh hưởng';
COMMENT ON COLUMN course_orders.confirming_at IS
  'Khóa tạm khi một admin đang xác nhận đơn; quá 5 phút coi như lần đó đã hỏng giữa chừng';

NOTIFY pgrst, 'reload schema';
