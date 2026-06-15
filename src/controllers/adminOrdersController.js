const pool = require('../db/pool');

/**
 * GET /api/admin/orders
 * Query params: status, payment_status, page, limit, search (order_number/phone)
 */
async function adminListOrders(req, res, next) {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (req.query.status) {
      params.push(req.query.status);
      conditions.push(`status = $${params.length}`);
    }

    if (req.query.payment_status) {
      params.push(req.query.payment_status);
      conditions.push(`payment_status = $${params.length}`);
    }

    if (req.query.search) {
      params.push(`%${req.query.search}%`);
      conditions.push(`(order_number ILIKE $${params.length} OR phone ILIKE $${params.length} OR recipient_name ILIKE $${params.length})`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await pool.query(`SELECT COUNT(*) FROM orders ${whereClause}`, params);
    const total = parseInt(countResult.rows[0].count, 10);

    params.push(limit);
    params.push(offset);

    const result = await pool.query(
      `SELECT * FROM orders ${whereClause} ORDER BY created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    res.json({ orders: result.rows, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (err) {
    next(err);
  }
}

// GET /api/admin/orders/:id
async function adminGetOrder(req, res, next) {
  try {
    const { id } = req.params;
    const orderResult = await pool.query('SELECT * FROM orders WHERE id = $1', [id]);

    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    }

    const itemsResult = await pool.query('SELECT * FROM order_items WHERE order_id = $1', [id]);

    res.json({ order: { ...orderResult.rows[0], items: itemsResult.rows } });
  } catch (err) {
    next(err);
  }
}

// PUT /api/admin/orders/:id/status
async function adminUpdateOrderStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status, shipping_tracking_number } = req.body;

    const allowedStatuses = ['awaiting_payment', 'processing', 'shipped', 'completed', 'cancelled'];
    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'Status tidak valid.' });
    }

    const result = await pool.query(
      `UPDATE orders SET
        status = COALESCE($1, status),
        shipping_tracking_number = COALESCE($2, shipping_tracking_number),
        updated_at = NOW()
       WHERE id = $3 RETURNING *`,
      [status, shipping_tracking_number, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    }

    res.json({ order: result.rows[0] });
  } catch (err) {
    next(err);
  }
}

// GET /api/admin/dashboard - summary stats
async function adminDashboard(req, res, next) {
  try {
    const stats = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM orders WHERE payment_status = 'paid') AS paid_orders,
        (SELECT COUNT(*) FROM orders WHERE status = 'awaiting_payment') AS pending_orders,
        (SELECT COUNT(*) FROM orders WHERE status = 'processing') AS processing_orders,
        (SELECT COALESCE(SUM(total),0) FROM orders WHERE payment_status = 'paid' AND created_at >= CURRENT_DATE) AS revenue_today,
        (SELECT COALESCE(SUM(total),0) FROM orders WHERE payment_status = 'paid' AND created_at >= date_trunc('month', CURRENT_DATE)) AS revenue_month,
        (SELECT COUNT(*) FROM products WHERE is_active = true) AS active_products,
        (SELECT COUNT(*) FROM products WHERE stock <= 5 AND is_active = true) AS low_stock_products
    `);

    const recentOrders = await pool.query(
      `SELECT order_number, recipient_name, total, payment_status, status, created_at
       FROM orders ORDER BY created_at DESC LIMIT 10`
    );

    res.json({ stats: stats.rows[0], recentOrders: recentOrders.rows });
  } catch (err) {
    next(err);
  }
}

module.exports = { adminListOrders, adminGetOrder, adminUpdateOrderStatus, adminDashboard };
