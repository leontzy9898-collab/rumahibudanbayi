-- ============================================
-- Rumah Ibu dan Bayi - Database Schema
-- PostgreSQL
-- ============================================

CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  slug VARCHAR(100) UNIQUE NOT NULL,
  name_id VARCHAR(150) NOT NULL,
  name_en VARCHAR(150) NOT NULL,
  image_url TEXT,
  sort_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  sku VARCHAR(50) UNIQUE NOT NULL,
  slug VARCHAR(200) UNIQUE NOT NULL,
  name_id VARCHAR(255) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  description_id TEXT,
  description_en TEXT,
  category_id INT REFERENCES categories(id) ON DELETE SET NULL,
  price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
  compare_at_price NUMERIC(12,2),
  weight_grams INT NOT NULL DEFAULT 100,
  stock INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_active BOOLEAN DEFAULT true,
  is_featured BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_images (
  id SERIAL PRIMARY KEY,
  product_id INT REFERENCES products(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  sort_order INT DEFAULT 0,
  alt_text VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS product_variants (
  id SERIAL PRIMARY KEY,
  product_id INT REFERENCES products(id) ON DELETE CASCADE,
  variant_name VARCHAR(100) NOT NULL, -- e.g. "Warna: Merah / Ukuran: M"
  sku_suffix VARCHAR(50),
  price_override NUMERIC(12,2),
  stock INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_active BOOLEAN DEFAULT true
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_active ON products(is_active);
CREATE INDEX IF NOT EXISTS idx_products_featured ON products(is_featured);

-- Customers (guest checkout supported, this is optional account table)
CREATE TABLE IF NOT EXISTS customers (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE,
  phone VARCHAR(30),
  full_name VARCHAR(255),
  password_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Orders
CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  order_number VARCHAR(30) UNIQUE NOT NULL, -- e.g. RIB-20260613-0001
  customer_id INT REFERENCES customers(id) ON DELETE SET NULL,

  -- Shipping info
  recipient_name VARCHAR(255) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(255),
  address TEXT NOT NULL,
  province VARCHAR(100) NOT NULL,
  city VARCHAR(100) NOT NULL,
  district VARCHAR(100),
  postal_code VARCHAR(10) NOT NULL,
  notes TEXT,

  -- Shipping (RajaOngkir)
  courier VARCHAR(50),
  courier_service VARCHAR(50),
  shipping_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  shipping_etd VARCHAR(50),

  -- Totals
  subtotal NUMERIC(12,2) NOT NULL,
  total NUMERIC(12,2) NOT NULL,

  -- Payment (Midtrans)
  payment_method VARCHAR(50), -- gopay, bank_transfer, dana, qris
  payment_status VARCHAR(30) DEFAULT 'pending', -- pending, paid, failed, expired, refunded
  midtrans_order_id VARCHAR(100) UNIQUE,
  midtrans_transaction_id VARCHAR(100),
  midtrans_snap_token TEXT,
  paid_at TIMESTAMPTZ,

  -- Order status
  status VARCHAR(30) DEFAULT 'awaiting_payment', -- awaiting_payment, processing, shipped, completed, cancelled
  shipping_tracking_number VARCHAR(100),

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON orders(payment_status);
CREATE INDEX IF NOT EXISTS idx_orders_midtrans ON orders(midtrans_order_id);

CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id INT REFERENCES orders(id) ON DELETE CASCADE,
  product_id INT REFERENCES products(id) ON DELETE SET NULL,
  variant_id INT REFERENCES product_variants(id) ON DELETE SET NULL,
  product_name VARCHAR(255) NOT NULL, -- snapshot at time of order
  variant_name VARCHAR(100),
  sku VARCHAR(50),
  price NUMERIC(12,2) NOT NULL,
  quantity INT NOT NULL CHECK (quantity > 0),
  weight_grams INT NOT NULL DEFAULT 100,
  subtotal NUMERIC(12,2) NOT NULL
);

-- Admin users (for admin panel auth)
CREATE TABLE IF NOT EXISTS admin_users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(100) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name VARCHAR(255),
  role VARCHAR(30) DEFAULT 'admin',
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Payment webhook log (audit trail / security)
CREATE TABLE IF NOT EXISTS payment_logs (
  id SERIAL PRIMARY KEY,
  order_id INT REFERENCES orders(id) ON DELETE SET NULL,
  raw_payload JSONB,
  signature_valid BOOLEAN,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Rate limit / security audit (failed admin logins etc)
CREATE TABLE IF NOT EXISTS security_logs (
  id SERIAL PRIMARY KEY,
  event_type VARCHAR(50) NOT NULL,
  ip_address VARCHAR(60),
  detail TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
