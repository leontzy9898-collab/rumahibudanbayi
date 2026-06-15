-- ============================================
-- Seed data: categories + sample products
-- Replace / extend via Admin Panel after deploy
-- ============================================

INSERT INTO categories (slug, name_id, name_en, image_url, sort_order) VALUES
('mainan-bayi', 'Mainan Bayi', 'Baby Toys', '/assets/categories/mainan.jpg', 1),
('pakaian-bayi', 'Pakaian Bayi', 'Baby Clothes', '/assets/categories/pakaian.jpg', 2),
('tempat-tidur', 'Tempat Tidur & Perlengkapan Tidur', 'Beds & Bedding', '/assets/categories/tempat-tidur.jpg', 3),
('botol-menyusui', 'Botol & Perlengkapan Menyusui', 'Bottles & Feeding', '/assets/categories/botol.jpg', 4),
('perlengkapan-mandi', 'Perlengkapan Mandi', 'Bath Essentials', '/assets/categories/mandi.jpg', 5),
('perlengkapan-ibu', 'Perlengkapan Ibu', 'Mother Essentials', '/assets/categories/ibu.jpg', 6),
('stroller-carrier', 'Stroller & Gendongan', 'Strollers & Carriers', '/assets/categories/stroller.jpg', 7),
('popok-perawatan', 'Popok & Perawatan', 'Diapers & Care', '/assets/categories/popok.jpg', 8)
ON CONFLICT (slug) DO NOTHING;

-- Sample products (you can edit images/stock via admin panel)
INSERT INTO products (sku, slug, name_id, name_en, description_id, description_en, category_id, price, compare_at_price, weight_grams, stock, is_active, is_featured)
VALUES
('RIB-0001', 'boneka-rajut-gajah', 'Boneka Rajut Gajah Lembut', 'Soft Knit Elephant Doll',
 'Boneka rajut handmade dengan bahan katun lembut, aman untuk bayi sejak lahir. Dijahit rapi dan dapat dicuci.',
 'Handmade knit doll made from soft cotton, safe for newborns. Neatly stitched and machine washable.',
 1, 85000, 110000, 150, 25, true, true),

('RIB-0002', 'setelan-bayi-organik-3pcs', 'Setelan Bayi Organik 3 in 1', 'Organic Baby Outfit Set 3-in-1',
 'Set pakaian bayi berbahan katun organik, terdiri dari atasan, celana, dan topi. Lembut di kulit bayi.',
 'Organic cotton baby outfit set including top, pants, and hat. Gentle on baby skin.',
 2, 120000, NULL, 200, 40, true, true),

('RIB-0003', 'kasur-bayi-busa-premium', 'Kasur Bayi Busa Premium 120x60', 'Premium Foam Baby Mattress 120x60',
 'Kasur busa premium dengan sarung anti air, ukuran 120x60x5cm. Cocok untuk box bayi standar.',
 'Premium foam mattress with waterproof cover, sized 120x60x5cm. Fits standard baby cribs.',
 3, 250000, 300000, 1800, 15, true, true),

('RIB-0004', 'botol-susu-anti-kolik-250ml', 'Botol Susu Anti Kolik 250ml', 'Anti-Colic Baby Bottle 250ml',
 'Botol susu dengan sistem ventilasi anti kolik, BPA free, dilengkapi dot silikon lembut.',
 'Baby bottle with anti-colic venting system, BPA free, includes soft silicone nipple.',
 4, 65000, NULL, 120, 60, true, false),

('RIB-0005', 'bathtub-lipat-bayi', 'Bathtub Lipat Bayi Portable', 'Foldable Portable Baby Bathtub',
 'Bathtub lipat praktis, mudah disimpan, dilengkapi sandaran kepala untuk kenyamanan bayi.',
 'Practical foldable bathtub, easy to store, with a headrest for baby comfort.',
 5, 175000, NULL, 900, 20, true, false),

('RIB-0006', 'bantal-menyusui-ergonomis', 'Bantal Menyusui Ergonomis', 'Ergonomic Nursing Pillow',
 'Bantal menyusui dengan desain ergonomis untuk menopang bayi saat menyusui, sarung dapat dilepas.',
 'Ergonomically designed nursing pillow to support baby during feeding, with removable cover.',
 6, 145000, 180000, 600, 18, true, true),

('RIB-0007', 'gendongan-bayi-ergonomis', 'Gendongan Bayi Ergonomis Adjustable', 'Adjustable Ergonomic Baby Carrier',
 'Gendongan ergonomis dengan penyangga pinggang, dapat disesuaikan untuk bayi 0-24 bulan.',
 'Ergonomic carrier with waist support, adjustable for babies 0-24 months.',
 7, 320000, 380000, 800, 12, true, true),

('RIB-0008', 'popok-bayi-tape-newborn', 'Popok Bayi Tape Newborn (Isi 30)', 'Newborn Tape Diapers (Pack of 30)',
 'Popok bayi tape ukuran newborn, daya tampung tinggi, permukaan lembut anti iritasi.',
 'Newborn-size tape diapers, high absorbency, soft anti-irritation surface.',
 8, 55000, NULL, 500, 100, true, false)
ON CONFLICT (sku) DO NOTHING;

-- Add a few extra images per product (placeholder paths - replace via admin)
INSERT INTO product_images (product_id, image_url, sort_order, alt_text)
SELECT id, '/assets/products/' || slug || '-1.jpg', 1, name_id FROM products
ON CONFLICT DO NOTHING;

INSERT INTO product_images (product_id, image_url, sort_order, alt_text)
SELECT id, '/assets/products/' || slug || '-2.jpg', 2, name_id FROM products
ON CONFLICT DO NOTHING;

-- Sample variants
INSERT INTO product_variants (product_id, variant_name, sku_suffix, stock, is_active)
SELECT id, 'Warna: Krem', 'CREAM', 10, true FROM products WHERE sku = 'RIB-0001'
UNION ALL
SELECT id, 'Warna: Abu-abu', 'GREY', 15, true FROM products WHERE sku = 'RIB-0001'
UNION ALL
SELECT id, 'Ukuran: 0-3 Bulan', 'S', 20, true FROM products WHERE sku = 'RIB-0002'
UNION ALL
SELECT id, 'Ukuran: 3-6 Bulan', 'M', 20, true FROM products WHERE sku = 'RIB-0002'
ON CONFLICT DO NOTHING;
