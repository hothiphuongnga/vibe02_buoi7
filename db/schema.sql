-- COFFEEPOS — schema PostgreSQL 17
-- Tiền: số nguyên VND (integer), không dùng float.
-- Thời gian: timestamptz (lưu UTC, hiển thị Asia/Ho_Chi_Minh).

BEGIN;

CREATE TABLE IF NOT EXISTS users (
  id            serial PRIMARY KEY,
  username      varchar(50)  NOT NULL UNIQUE,
  password_hash text         NOT NULL,
  full_name     varchar(100) NOT NULL,
  role          varchar(20)  NOT NULL CHECK (role IN ('admin', 'manager', 'cashier', 'barista')),
  is_active     boolean      NOT NULL DEFAULT true,
  created_at    timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  id         serial PRIMARY KEY,
  name       varchar(50) NOT NULL UNIQUE,
  sort_order smallint    NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id          serial PRIMARY KEY,
  name        varchar(100) NOT NULL UNIQUE,
  category_id integer      NOT NULL REFERENCES categories(id),
  price       integer      NOT NULL CHECK (price > 0),          -- giá size M / giá gốc
  has_size    boolean      NOT NULL DEFAULT true,               -- A10: đồ ăn không có size
  is_active   boolean      NOT NULL DEFAULT true,
  image_url   text,
  created_at  timestamptz  NOT NULL DEFAULT now(),
  updated_at  timestamptz  NOT NULL DEFAULT now()
);

-- Trả lời "Sửa giá xong làm sao biết không tính sai?": lưu lại lịch sử đổi giá.
CREATE TABLE IF NOT EXISTS price_history (
  id         serial PRIMARY KEY,
  product_id integer     NOT NULL REFERENCES products(id),
  old_price  integer     NOT NULL,
  new_price  integer     NOT NULL CHECK (new_price > 0),
  changed_by integer     REFERENCES users(id),
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS order_code_seq;

CREATE TABLE IF NOT EXISTS orders (
  id             serial PRIMARY KEY,
  code           varchar(20) NOT NULL UNIQUE
                 DEFAULT 'CP-' || lpad(nextval('order_code_seq')::text, 6, '0'),   -- A7
  channel        varchar(20) NOT NULL DEFAULT 'counter'
                 CHECK (channel IN ('counter', 'grabfood', 'shopeefood')),          -- A2, A11
  counter_no     smallint    NOT NULL DEFAULT 1 CHECK (counter_no IN (1, 2)),      -- A11
  cashier_id     integer     REFERENCES users(id),
  status         varchar(20) NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'done', 'cancelled')),                -- A4
  subtotal       integer     NOT NULL CHECK (subtotal >= 0),        -- tổng giá gốc
  size_surcharge integer     NOT NULL DEFAULT 0 CHECK (size_surcharge >= 0),
  total          integer     NOT NULL CHECK (total > 0),
  created_at     timestamptz NOT NULL DEFAULT now(),
  done_at        timestamptz,
  CHECK (total = subtotal + size_surcharge)
);

CREATE TABLE IF NOT EXISTS order_items (
  id           serial PRIMARY KEY,
  order_id     integer      NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id   integer      NOT NULL REFERENCES products(id),
  product_name varchar(100) NOT NULL,                       -- A12: chụp lại tại thời điểm bán
  size         char(1)      CHECK (size IN ('M', 'L')),     -- NULL nếu món không có size
  qty          integer      NOT NULL CHECK (qty BETWEEN 1 AND 50),   -- luật: 1–50 ly/món
  unit_price   integer      NOT NULL CHECK (unit_price > 0),         -- A12: giá lúc bán
  surcharge    integer      NOT NULL DEFAULT 0 CHECK (surcharge IN (0, 6000)),  -- size L +6.000đ
  line_total   integer      NOT NULL,
  CHECK (line_total = (unit_price + surcharge) * qty)
);

CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders (created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status     ON orders (status) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);

COMMIT;
