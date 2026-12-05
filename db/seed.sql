-- Dữ liệu mẫu: danh mục và menu (khớp wireframe màn Bán hàng).
-- Tài khoản nhân viên KHÔNG seed ở đây vì cần băm mật khẩu bằng ứng dụng (bcrypt/scrypt).

BEGIN;

INSERT INTO categories (name, sort_order) VALUES
  ('Cà phê', 1), ('Trà', 2), ('Đá xay', 3), ('Bánh', 4)
ON CONFLICT (name) DO NOTHING;

INSERT INTO products (name, category_id, price, has_size)
SELECT p.name, c.id, p.price, p.has_size
FROM (VALUES
  ('Cà phê đen',    'Cà phê', 25000, true),
  ('Cà phê sữa',    'Cà phê', 29000, true),
  ('Bạc xỉu',       'Cà phê', 32000, true),
  ('Cappuccino',    'Cà phê', 45000, true),
  ('Latte',         'Cà phê', 45000, true),
  ('Trà đào',       'Trà',    39000, true),
  ('Trà sữa',       'Trà',    35000, true),
  ('Matcha đá xay', 'Đá xay', 49000, true),
  ('Cookie đá xay', 'Đá xay', 49000, true),
  ('Croissant',     'Bánh',   30000, false),
  ('Bánh mì que',   'Bánh',   15000, false),
  ('Tiramisu',      'Bánh',   42000, false)
) AS p(name, category, price, has_size)
JOIN categories c ON c.name = p.category
ON CONFLICT (name) DO NOTHING;

COMMIT;
