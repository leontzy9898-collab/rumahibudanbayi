const pool = require('../db/pool');

/**
 * GET /api/categories
 * Returns active categories for navigation/category pages.
 */
async function listCategories(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT id, slug, name_id, name_en, image_url, sort_order
       FROM categories ORDER BY sort_order ASC, id ASC`
    );
    res.json({ categories: result.rows });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/products
 * Query params:
 *  - category: slug filter
 *  - search: text search on name_id/name_en
 *  - featured: 'true' to only return featured products
 *  - page, limit: pagination
 *  - sort: 'price_asc' | 'price_desc' | 'newest' | 'name'
 */
async function listProducts(req, res, next) {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const offset = (page - 1) * limit;

    const conditions = ['p.is_active = true'];
    const params = [];

    if (req.query.category) {
      params.push(req.query.category);
      conditions.push(`c.slug = $${params.length}`);
    }

    if (req.query.search) {
      params.push(`%${req.query.search}%`);
      conditions.push(`(p.name_id ILIKE $${params.length} OR p.name_en ILIKE $${params.length})`);
    }

    if (req.query.featured === 'true') {
      conditions.push('p.is_featured = true');
    }

    let orderBy = 'p.created_at DESC';
    switch (req.query.sort) {
      case 'price_asc':
        orderBy = 'p.price ASC';
        break;
      case 'price_desc':
        orderBy = 'p.price DESC';
        break;
      case 'name':
        orderBy = 'p.name_id ASC';
        break;
      case 'newest':
      default:
        orderBy = 'p.created_at DESC';
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].count, 10);

    params.push(limit);
    params.push(offset);

    const result = await pool.query(
      `SELECT p.id, p.sku, p.slug, p.name_id, p.name_en, p.price, p.compare_at_price,
              p.stock, p.is_featured, c.slug AS category_slug, c.name_id AS category_name_id,
              c.name_en AS category_name_en,
              (SELECT image_url FROM product_images pi WHERE pi.product_id = p.id ORDER BY sort_order ASC LIMIT 1) AS thumbnail
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       ${whereClause}
       ORDER BY ${orderBy}
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    res.json({
      products: result.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/products/:slug
 * Returns full product detail including images and variants.
 */
async function getProductBySlug(req, res, next) {
  try {
    const { slug } = req.params;

    const productResult = await pool.query(
      `SELECT p.id, p.sku, p.slug, p.name_id, p.name_en, p.description_id, p.description_en,
              p.price, p.compare_at_price, p.weight_grams, p.stock, p.is_active,
              c.slug AS category_slug, c.name_id AS category_name_id, c.name_en AS category_name_en
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.slug = $1 AND p.is_active = true
       LIMIT 1`,
      [slug]
    );

    if (productResult.rows.length === 0) {
      return res.status(404).json({ error: 'Produk tidak ditemukan.' });
    }

    const product = productResult.rows[0];

    const imagesResult = await pool.query(
      `SELECT image_url, alt_text FROM product_images
       WHERE product_id = $1 ORDER BY sort_order ASC`,
      [product.id]
    );

    const variantsResult = await pool.query(
      `SELECT id, variant_name, price_override, stock
       FROM product_variants
       WHERE product_id = $1 AND is_active = true
       ORDER BY id ASC`,
      [product.id]
    );

    const relatedResult = await pool.query(
      `SELECT p2.id, p2.slug, p2.name_id, p2.name_en, p2.price, p2.compare_at_price,
              (SELECT image_url FROM product_images pi WHERE pi.product_id = p2.id ORDER BY sort_order ASC LIMIT 1) AS thumbnail
       FROM products p2
       WHERE p2.category_id = (SELECT category_id FROM products WHERE id = $1)
         AND p2.id != $1 AND p2.is_active = true
       ORDER BY p2.created_at DESC
       LIMIT 4`,
      [product.id]
    );

    res.json({
      product: {
        ...product,
        images: imagesResult.rows,
        variants: variantsResult.rows
      },
      related: relatedResult.rows
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { listCategories, listProducts, getProductBySlug };
