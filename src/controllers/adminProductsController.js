const pool = require('../db/pool');

/**
 * Admin Product Management
 * All endpoints here require requireAdminAuth middleware.
 */

// GET /api/admin/products - list all products (incl. inactive) with pagination/search
async function adminListProducts(req, res, next) {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (req.query.search) {
      params.push(`%${req.query.search}%`);
      conditions.push(`(p.name_id ILIKE $${params.length} OR p.sku ILIKE $${params.length})`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await pool.query(`SELECT COUNT(*) FROM products p ${whereClause}`, params);
    const total = parseInt(countResult.rows[0].count, 10);

    params.push(limit);
    params.push(offset);

    const result = await pool.query(
      `SELECT p.*, c.name_id AS category_name_id,
              (SELECT image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY sort_order ASC LIMIT 1) AS thumbnail
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       ${whereClause}
       ORDER BY p.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    res.json({
      products: result.rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/admin/products/:id - full detail incl. images and variants
async function adminGetProduct(req, res, next) {
  try {
    const { id } = req.params;

    const productResult = await pool.query('SELECT * FROM products WHERE id = $1', [id]);
    if (productResult.rows.length === 0) {
      return res.status(404).json({ error: 'Produk tidak ditemukan.' });
    }

    const imagesResult = await pool.query('SELECT * FROM product_images WHERE product_id = $1 ORDER BY sort_order', [id]);
    const variantsResult = await pool.query('SELECT * FROM product_variants WHERE product_id = $1 ORDER BY id', [id]);

    res.json({
      product: { ...productResult.rows[0], images: imagesResult.rows, variants: variantsResult.rows }
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/admin/products - create new product
async function adminCreateProduct(req, res, next) {
  try {
    const {
      sku, slug, name_id, name_en, description_id, description_en,
      category_id, price, compare_at_price, weight_grams, stock,
      is_active, is_featured
    } = req.body;

    const result = await pool.query(
      `INSERT INTO products (sku, slug, name_id, name_en, description_id, description_en, category_id, price, compare_at_price, weight_grams, stock, is_active, is_featured)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING *`,
      [sku, slug, name_id, name_en, description_id || null, description_en || null, category_id || null,
       price, compare_at_price || null, weight_grams || 100, stock || 0,
       is_active !== undefined ? is_active : true, is_featured || false]
    );

    res.status(201).json({ product: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'SKU atau slug sudah digunakan.' });
    }
    next(err);
  }
}

// PUT /api/admin/products/:id - update product
async function adminUpdateProduct(req, res, next) {
  try {
    const { id } = req.params;
    const {
      sku, slug, name_id, name_en, description_id, description_en,
      category_id, price, compare_at_price, weight_grams, stock,
      is_active, is_featured
    } = req.body;

    const result = await pool.query(
      `UPDATE products SET
        sku = COALESCE($1, sku),
        slug = COALESCE($2, slug),
        name_id = COALESCE($3, name_id),
        name_en = COALESCE($4, name_en),
        description_id = COALESCE($5, description_id),
        description_en = COALESCE($6, description_en),
        category_id = $7,
        price = COALESCE($8, price),
        compare_at_price = $9,
        weight_grams = COALESCE($10, weight_grams),
        stock = COALESCE($11, stock),
        is_active = COALESCE($12, is_active),
        is_featured = COALESCE($13, is_featured),
        updated_at = NOW()
       WHERE id = $14
       RETURNING *`,
      [sku, slug, name_id, name_en, description_id, description_en, category_id,
       price, compare_at_price, weight_grams, stock, is_active, is_featured, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Produk tidak ditemukan.' });
    }

    res.json({ product: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'SKU atau slug sudah digunakan.' });
    }
    next(err);
  }
}

// DELETE /api/admin/products/:id
async function adminDeleteProduct(req, res, next) {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM products WHERE id = $1 RETURNING id', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Produk tidak ditemukan.' });
    }

    res.json({ message: 'Produk berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
}

// POST /api/admin/products/:id/images - add image (URL-based; upload handled separately)
async function adminAddProductImage(req, res, next) {
  try {
    const { id } = req.params;
    const { image_url, alt_text, sort_order } = req.body;

    if (!image_url) {
      return res.status(400).json({ error: 'image_url wajib diisi.' });
    }

    const result = await pool.query(
      `INSERT INTO product_images (product_id, image_url, alt_text, sort_order)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [id, image_url, alt_text || null, sort_order || 0]
    );

    res.status(201).json({ image: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/admin/products/:id/images/:imageId
async function adminDeleteProductImage(req, res, next) {
  try {
    const { imageId } = req.params;
    await pool.query('DELETE FROM product_images WHERE id = $1', [imageId]);
    res.json({ message: 'Gambar berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
}

// POST /api/admin/products/:id/variants
async function adminAddVariant(req, res, next) {
  try {
    const { id } = req.params;
    const { variant_name, sku_suffix, price_override, stock, is_active } = req.body;

    if (!variant_name) {
      return res.status(400).json({ error: 'variant_name wajib diisi.' });
    }

    const result = await pool.query(
      `INSERT INTO product_variants (product_id, variant_name, sku_suffix, price_override, stock, is_active)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [id, variant_name, sku_suffix || null, price_override || null, stock || 0, is_active !== undefined ? is_active : true]
    );

    res.status(201).json({ variant: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

// PUT /api/admin/products/:id/variants/:variantId
async function adminUpdateVariant(req, res, next) {
  try {
    const { variantId } = req.params;
    const { variant_name, sku_suffix, price_override, stock, is_active } = req.body;

    const result = await pool.query(
      `UPDATE product_variants SET
        variant_name = COALESCE($1, variant_name),
        sku_suffix = COALESCE($2, sku_suffix),
        price_override = $3,
        stock = COALESCE($4, stock),
        is_active = COALESCE($5, is_active)
       WHERE id = $6 RETURNING *`,
      [variant_name, sku_suffix, price_override, stock, is_active, variantId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Varian tidak ditemukan.' });
    }

    res.json({ variant: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/admin/products/:id/variants/:variantId
async function adminDeleteVariant(req, res, next) {
  try {
    const { variantId } = req.params;
    await pool.query('DELETE FROM product_variants WHERE id = $1', [variantId]);
    res.json({ message: 'Varian berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
}

// ----- Categories -----

// GET /api/admin/categories
async function adminListCategories(req, res, next) {
  try {
    const result = await pool.query('SELECT * FROM categories ORDER BY sort_order ASC, id ASC');
    res.json({ categories: result.rows });
  } catch (err) {
    next(err);
  }
}

// POST /api/admin/categories
async function adminCreateCategory(req, res, next) {
  try {
    const { slug, name_id, name_en, image_url, sort_order } = req.body;

    if (!slug || !name_id || !name_en) {
      return res.status(400).json({ error: 'slug, name_id, dan name_en wajib diisi.' });
    }

    const result = await pool.query(
      `INSERT INTO categories (slug, name_id, name_en, image_url, sort_order)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [slug, name_id, name_en, image_url || null, sort_order || 0]
    );

    res.status(201).json({ category: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Slug kategori sudah digunakan.' });
    }
    next(err);
  }
}

// PUT /api/admin/categories/:id
async function adminUpdateCategory(req, res, next) {
  try {
    const { id } = req.params;
    const { slug, name_id, name_en, image_url, sort_order } = req.body;

    const result = await pool.query(
      `UPDATE categories SET
        slug = COALESCE($1, slug),
        name_id = COALESCE($2, name_id),
        name_en = COALESCE($3, name_en),
        image_url = COALESCE($4, image_url),
        sort_order = COALESCE($5, sort_order)
       WHERE id = $6 RETURNING *`,
      [slug, name_id, name_en, image_url, sort_order, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Kategori tidak ditemukan.' });
    }

    res.json({ category: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/admin/categories/:id
async function adminDeleteCategory(req, res, next) {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM categories WHERE id = $1', [id]);
    res.json({ message: 'Kategori berhasil dihapus.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  adminListProducts, adminGetProduct, adminCreateProduct, adminUpdateProduct, adminDeleteProduct,
  adminAddProductImage, adminDeleteProductImage,
  adminAddVariant, adminUpdateVariant, adminDeleteVariant,
  adminListCategories, adminCreateCategory, adminUpdateCategory, adminDeleteCategory
};
