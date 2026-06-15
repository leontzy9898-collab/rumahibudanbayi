const axios = require('axios');

/**
 * Sends an order notification to the store owner's WhatsApp via Fonnte.
 * (Swap the implementation if using a different WA gateway provider —
 * keep the same function signature so callers don't need to change.)
 *
 * Failure to send WA notification should NEVER block order creation;
 * errors are logged but not thrown.
 */
async function notifyNewOrder(order, items) {
  try {
    if (!process.env.WA_API_TOKEN || !process.env.WA_ADMIN_NUMBER) {
      console.warn('WA notification skipped: WA_API_TOKEN or WA_ADMIN_NUMBER not configured.');
      return;
    }

    const itemLines = items
      .map((i) => `- ${i.product_name}${i.variant_name ? ` (${i.variant_name})` : ''} x${i.quantity} = Rp${Number(i.subtotal).toLocaleString('id-ID')}`)
      .join('\n');

    const message =
      `🛒 *PESANAN BARU - Rumah Ibu dan Bayi*\n\n` +
      `No. Pesanan: ${order.order_number}\n` +
      `Nama: ${order.recipient_name}\n` +
      `Telepon: ${order.phone}\n` +
      `Alamat: ${order.address}, ${order.district || ''} ${order.city}, ${order.province} ${order.postal_code}\n\n` +
      `*Item:*\n${itemLines}\n\n` +
      `Ongkir: Rp${Number(order.shipping_cost).toLocaleString('id-ID')} (${order.courier?.toUpperCase() || '-'} ${order.courier_service || ''})\n` +
      `*Total: Rp${Number(order.total).toLocaleString('id-ID')}*\n\n` +
      `Metode Bayar: ${order.payment_method || '-'}\n` +
      `Status: ${order.payment_status}\n\n` +
      (order.notes ? `Catatan: ${order.notes}\n` : '');

    await axios.post(
      'https://api.fonnte.com/send',
      {
        target: process.env.WA_ADMIN_NUMBER,
        message
      },
      {
        headers: { Authorization: process.env.WA_API_TOKEN },
        timeout: 10000
      }
    );
  } catch (err) {
    console.error('Failed to send WhatsApp notification:', err.message);
  }
}

module.exports = { notifyNewOrder };
