const midtransClient = require('midtrans-client');
const crypto = require('crypto');

function getSnapClient() {
  return new midtransClient.Snap({
    isProduction: process.env.MIDTRANS_IS_PRODUCTION === 'true',
    serverKey: process.env.MIDTRANS_SERVER_KEY,
    clientKey: process.env.MIDTRANS_CLIENT_KEY
  });
}

/**
 * Creates a Midtrans Snap transaction and returns { token, redirect_url }.
 * Snap UI lets the customer pick GoPay, Bank Transfer (VA), DANA, or QRIS
 * automatically - no need to hardcode each method separately.
 */
async function createSnapTransaction(order, items) {
  const snap = getSnapClient();

  const parameter = {
    transaction_details: {
      order_id: order.midtrans_order_id,
      gross_amount: Math.round(Number(order.total))
    },
    customer_details: {
      first_name: order.recipient_name,
      email: order.email || undefined,
      phone: order.phone,
      shipping_address: {
        first_name: order.recipient_name,
        phone: order.phone,
        address: order.address,
        city: order.city,
        postal_code: order.postal_code,
        country_code: 'IDN'
      }
    },
    item_details: [
      ...items.map((i) => ({
        id: String(i.product_id),
        price: Math.round(Number(i.price)),
        quantity: i.quantity,
        name: `${i.product_name}${i.variant_name ? ` - ${i.variant_name}` : ''}`.slice(0, 50)
      })),
      {
        id: 'SHIPPING',
        price: Math.round(Number(order.shipping_cost)),
        quantity: 1,
        name: `Ongkir (${order.courier?.toUpperCase() || ''} ${order.courier_service || ''})`.slice(0, 50)
      }
    ],
    enabled_payments: ['gopay', 'bank_transfer', 'other_qris', 'shopeepay', 'dana']
  };

  const transaction = await snap.createTransaction(parameter);
  return transaction; // { token, redirect_url }
}

/**
 * Verifies the signature_key sent by Midtrans webhook notifications.
 * signature_key = SHA512(order_id + status_code + gross_amount + ServerKey)
 */
function verifyNotificationSignature(payload) {
  const { order_id, status_code, gross_amount, signature_key } = payload;
  const expected = crypto
    .createHash('sha512')
    .update(`${order_id}${status_code}${gross_amount}${process.env.MIDTRANS_SERVER_KEY}`)
    .digest('hex');

  return expected === signature_key;
}

module.exports = { createSnapTransaction, verifyNotificationSignature };
