const pool = require('../db/pool');
const { createSnapTransaction, verifyNotificationSignature } = require('../services/midtrans');
const { notifyNewOrder } = require('../services/whatsapp');

/**
 * Generates a human-readable order number: RIB-YYYYMMDD-XXXX
 */
function generateOrderNumber(sequence) {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `RIB-${y}${m}${d}-${String(sequence).padStart(4, '0')}`;
}

/**
 * POST /api/orders
 * Creates an order from cart + shipping details, returns Midtrans Snap token.
 *
 * IMPORTANT SECURITY NOTES:
 * - All prices, weights, and stock are re-fetched from the DB. Client-sent
 *   prices are NEVER trusted.
 * - Stock is checked and decremented atomically inside a transaction.
 * - shipping_cost is taken from req.body but should match what was quoted by
 *   /api/shipping/cost; we re-validate it's a positive number.
 */
async function createOrder(req, res, next) {
  const client = await pool.connect();
  try {
    const {
      items, // [{ product_id, variant_id (optional), quantity }]
      recipient_name,
      phone,
      email,
      address,
      province,
      city,
      district,
      postal_code,
      notes,
      courier,
      courier_service,
      shipping_cost,
      shipping_etd,
      payment_method
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Keranjang belanja kosong.' });
    }

    const shippingCostNum = Number(shipping_cost);
    if (!Number.isFinite(shippingCostNum) || shippingCostNum < 0) {
      return res.status(400).json({ error: 'Biaya pengiriman tidak valid.' });
    }

    await client.query('BEGIN');

    let subtotal = 0;
    const resolvedItems = [];

    for (const item of items) {
      const qty = Math.max(parseInt(item.quantity, 10) || 0, 0);
      if (qty <= 0) {
        throw new HttpError(400, 'Jumlah produk tidak valid.');
      }

      const productResult = await client.query(
        `SELECT id, name_id, sku, price, weight_grams, stock, is_active
         FROM products WHERE id = $1 FOR UPDATE`,
        [item.product_id]
      );

      if (productResult.rows.length === 0 || !productResult.rows[0].is_active) {
        throw new HttpError(400, `Produk dengan ID ${item.product_id} tidak ditemukan atau tidak aktif.`);
      }

      const product = productResult.rows[0];
      let price = Number(product.price);
      let variantName = null;
      let variantId = null;
      let availableStock = product.stock;

      if (item.variant_id) {
        const variantResult = await client.query(
          `SELECT id, variant_name, price_override, stock, is_active
           FROM product_variants WHERE id = $1 AND product_id = $2 FOR UPDATE`,
          [item.variant_id, item.product_id]
        );

        if (variantResult.rows.length === 0 || !variantResult.rows[0].is_active) {
          throw new HttpError(400, `Varian produk tidak ditemukan.`);
        }

        const variant = variantResult.rows[0];
        if (variant.price_override !== null) price = Number(variant.price_override);
        variantName = variant.variant_name;
        variantId = variant.id;
        availableStock = variant.stock;
      }

      if (availableStock < qty) {
        throw new HttpError(400, `Stok untuk "${product.name_id}"${variantName ? ` (${variantName})` : ''} tidak cukup. Sisa stok: ${availableStock}.`);
      }

      // Decrement stock
      if (variantId) {
        await client.query('UPDATE product_variants SET stock = stock - $1 WHERE id = $2', [qty, variantId]);
      } else {
        await client.query('UPDATE products SET stock = stock - $1 WHERE id = $2', [qty, product.id]);
      }

      const itemSubtotal = price * qty;
      subtotal += itemSubtotal;

      resolvedItems.push({
        product_id: product.id,
        variant_id: variantId,
        product_name: product.name_id,
        variant_name: variantName,
        sku: product.sku,
        price,
        quantity: qty,
        weight_grams: product.weight_grams,
        subtotal: itemSubtotal
      });
    }

    const total = subtotal + shippingCostNum;

    // Sequence for order number (simple count-based; fine for small/medium volume)
    const seqResult = await client.query("SELECT COUNT(*) + 1 AS seq FROM orders WHERE created_at::date = CURRENT_DATE");
    const orderNumber = generateOrderNumber(seqResult.rows[0].seq);
    const midtransOrderId = `${orderNumber}-${Date.now().toString().slice(-5)}`;

    const orderResult = await client.query(
      `INSERT INTO orders (
        order_number, recipient_name, phone, email, address, province, city, district, postal_code, notes,
        courier, courier_service, shipping_cost, shipping_etd,
        subtotal, total, payment_method, payment_status, midtrans_order_id, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'pending',$18,'awaiting_payment')
      RETURNING *`,
      [
        orderNumber, recipient_name, phone, email || null, address, province, city, district || null, postal_code, notes || null,
        courier || null, courier_service || null, shippingCostNum, shipping_etd || null,
        subtotal, total, payment_method || null, midtransOrderId
      ]
    );

    const order = orderResult.rows[0];

    for (const item of resolvedItems) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, variant_id, product_name, variant_name, sku, price, quantity, weight_grams, subtotal)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [order.id, item.product_id, item.variant_id, item.product_name, item.variant_name, item.sku, item.price, item.quantity, item.weight_grams, item.subtotal]
      );
    }

    await client.query('COMMIT');

    // Create Midtrans Snap transaction (after commit so order exists even if Midtrans fails)
    let snapToken = null;
    let redirectUrl = null;
    try {
      const snapResult = await createSnapTransaction(order, resolvedItems);
      snapToken = snapResult.token;
      redirectUrl = snapResult.redirect_url;

      await pool.query('UPDATE orders SET midtrans_snap_token = $1 WHERE id = $2', [snapToken, order.id]);
    } catch (midtransErr) {
      console.error('Midtrans transaction creation failed:', midtransErr.message);
      // Order stays as 'awaiting_payment'; customer can retry payment via order status page.
    }

    res.status(201).json({
      order: {
        order_number: order.order_number,
        midtrans_order_id: order.midtrans_order_id,
        total: order.total
      },
      snap_token: snapToken,
      redirect_url: redirectUrl,
      client_key: process.env.MIDTRANS_CLIENT_KEY
    });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    next(err);
  } finally {
    client.release();
  }
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * POST /api/payments/notification
 * Midtrans server-to-server webhook. MUST verify signature before trusting payload.
 */
async function handleMidtransNotification(req, res, next) {
  try {
    const payload = req.body;
    const isValid = verifyNotificationSignature(payload);

    await pool.query(
      `INSERT INTO payment_logs (order_id, raw_payload, signature_valid)
       VALUES ((SELECT id FROM orders WHERE midtrans_order_id = $1), $2, $3)`,
      [payload.order_id, JSON.stringify(payload), isValid]
    );

    if (!isValid) {
      console.warn('Invalid Midtrans signature for order', payload.order_id);
      return res.status(403).json({ error: 'Invalid signature' });
    }

    const { order_id, transaction_status, fraud_status, transaction_id, payment_type } = payload;

    let paymentStatus = 'pending';
    let orderStatus = null;

    if (transaction_status === 'capture') {
      paymentStatus = fraud_status === 'accept' ? 'paid' : 'pending';
      if (paymentStatus === 'paid') orderStatus = 'processing';
    } else if (transaction_status === 'settlement') {
      paymentStatus = 'paid';
      orderStatus = 'processing';
    } else if (['cancel', 'deny', 'expire'].includes(transaction_status)) {
      paymentStatus = transaction_status === 'expire' ? 'expired' : 'failed';
      orderStatus = 'cancelled';
    } else if (transaction_status === 'pending') {
      paymentStatus = 'pending';
    }

    const updateResult = await pool.query(
      `UPDATE orders SET
        payment_status = $1,
        status = COALESCE($2, status),
        payment_method = $3,
        midtrans_transaction_id = $4,
        paid_at = CASE WHEN $1 = 'paid' THEN NOW() ELSE paid_at END,
        updated_at = NOW()
       WHERE midtrans_order_id = $5
       RETURNING *`,
      [paymentStatus, orderStatus, payment_type, transaction_id, order_id]
    );

    if (updateResult.rows.length === 0) {
      console.warn('Order not found for Midtrans notification:', order_id);
      return res.status(404).json({ error: 'Order not found' });
    }

    const order = updateResult.rows[0];

    // If order was just cancelled/failed/expired, restore stock
    if (['cancelled'].includes(orderStatus) && paymentStatus !== 'paid') {
      const itemsResult = await pool.query('SELECT * FROM order_items WHERE order_id = $1', [order.id]);
      for (const item of itemsResult.rows) {
        if (item.variant_id) {
          await pool.query('UPDATE product_variants SET stock = stock + $1 WHERE id = $2', [item.quantity, item.variant_id]);
        } else if (item.product_id) {
          await pool.query('UPDATE products SET stock = stock + $1 WHERE id = $2', [item.quantity, item.product_id]);
        }
      }
    }

    // Notify owner via WhatsApp only when payment succeeds
    if (paymentStatus === 'paid') {
      const itemsResult = await pool.query('SELECT * FROM order_items WHERE order_id = $1', [order.id]);
      await notifyNewOrder(order, itemsResult.rows);
    }

    res.status(200).json({ received: true });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/orders/:order_number/status
 * Public endpoint for customer to check order/payment status (e.g. on
 * the "order confirmed" page, polling after redirect from Midtrans).
 * Returns minimal info only — no internal IDs or sensitive data.
 */
async function getOrderStatus(req, res, next) {
  try {
    const { order_number } = req.params;

    const orderResult = await pool.query(
      `SELECT order_number, recipient_name, total, shipping_cost, subtotal,
              payment_status, status, courier, courier_service, created_at
       FROM orders WHERE order_number = $1`,
      [order_number]
    );

    if (orderResult.rows.length === 0) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    }

    const order = orderResult.rows[0];

    const itemsResult = await pool.query(
      `SELECT product_name, variant_name, price, quantity, subtotal
       FROM order_items WHERE order_id = (SELECT id FROM orders WHERE order_number = $1)`,
      [order_number]
    );

    res.json({ order: { ...order, items: itemsResult.rows } });
  } catch (err) {
    next(err);
  }
}

module.exports = { createOrder, handleMidtransNotification, getOrderStatus };
