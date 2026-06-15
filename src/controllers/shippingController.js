const axios = require('axios');
const pool = require('../db/pool');

/**
 * GET /api/shipping/provinces
 * Proxies RajaOngkir province list (cached lightly via no extra storage;
 * RajaOngkir's province/city lists rarely change).
 */
async function getProvinces(req, res, next) {
  try {
    const response = await axios.get(`${process.env.RAJAONGKIR_BASE_URL}/province`, {
      headers: { key: process.env.RAJAONGKIR_API_KEY },
      timeout: 10000
    });
    res.json(response.data.rajaongkir.results);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/shipping/cities?province=<id>
 */
async function getCities(req, res, next) {
  try {
    const { province } = req.query;
    if (!province) {
      return res.status(400).json({ error: 'Parameter province wajib diisi.' });
    }

    const response = await axios.get(`${process.env.RAJAONGKIR_BASE_URL}/city`, {
      headers: { key: process.env.RAJAONGKIR_API_KEY },
      params: { province },
      timeout: 10000
    });
    res.json(response.data.rajaongkir.results);
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/shipping/cost
 * Body: { destination_city_id, items: [{ product_id, variant_id, quantity }], courier }
 *
 * Server calculates total weight from DB (never trusts client-provided weight),
 * then queries RajaOngkir for cost options.
 */
async function calculateShippingCost(req, res, next) {
  try {
    const { destination_city_id, items, courier } = req.body;

    if (!destination_city_id || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Data tujuan dan keranjang wajib diisi.' });
    }

    const allowedCouriers = ['jne', 'pos', 'tiki'];
    const selectedCourier = allowedCouriers.includes(courier) ? courier : 'jne';

    // Compute total weight server-side from DB
    let totalWeight = 0;
    for (const item of items) {
      const productResult = await pool.query(
        'SELECT weight_grams FROM products WHERE id = $1 AND is_active = true',
        [item.product_id]
      );
      if (productResult.rows.length === 0) {
        return res.status(400).json({ error: `Produk dengan ID ${item.product_id} tidak ditemukan.` });
      }
      const qty = Math.max(parseInt(item.quantity, 10) || 1, 1);
      totalWeight += productResult.rows[0].weight_grams * qty;
    }

    // RajaOngkir minimum is typically 1 gram, recommend rounding up
    totalWeight = Math.max(totalWeight, 100);

    const response = await axios.post(
      `${process.env.RAJAONGKIR_BASE_URL}/cost`,
      {
        origin: process.env.STORE_ORIGIN_CITY_ID,
        destination: destination_city_id,
        weight: totalWeight,
        courier: selectedCourier
      },
      {
        headers: {
          key: process.env.RAJAONGKIR_API_KEY,
          'content-type': 'application/x-www-form-urlencoded'
        },
        timeout: 10000
      }
    );

    const results = response.data.rajaongkir.results;
    const services = results.length > 0 ? results[0].costs : [];

    res.json({
      courier: selectedCourier,
      total_weight_grams: totalWeight,
      services
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getProvinces, getCities, calculateShippingCost };
