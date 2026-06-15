const express = require('express');
const { body, param } = require('express-validator');
const { createOrder, handleMidtransNotification, getOrderStatus } = require('../controllers/ordersController');
const { handleValidationErrors } = require('../middleware/validate');
const { strictLimiter } = require('../middleware/security');

const router = express.Router();

router.post(
  '/orders',
  strictLimiter,
  [
    body('items').isArray({ min: 1, max: 50 }),
    body('items.*.product_id').isInt({ min: 1 }),
    body('items.*.variant_id').optional({ nullable: true }).isInt({ min: 1 }),
    body('items.*.quantity').isInt({ min: 1, max: 999 }),
    body('recipient_name').isString().trim().isLength({ min: 2, max: 255 }),
    body('phone').isString().trim().matches(/^[0-9+\-\s]{8,20}$/),
    body('email').optional({ checkFalsy: true }).isEmail(),
    body('address').isString().trim().isLength({ min: 5, max: 1000 }),
    body('province').isString().trim().isLength({ min: 1, max: 100 }),
    body('city').isString().trim().isLength({ min: 1, max: 100 }),
    body('district').optional({ checkFalsy: true }).isString().trim().isLength({ max: 100 }),
    body('postal_code').isString().trim().matches(/^[0-9]{4,10}$/),
    body('notes').optional({ checkFalsy: true }).isString().trim().isLength({ max: 500 }),
    body('courier').optional({ checkFalsy: true }).isString().trim(),
    body('courier_service').optional({ checkFalsy: true }).isString().trim(),
    body('shipping_cost').isFloat({ min: 0 }),
    body('shipping_etd').optional({ checkFalsy: true }).isString().trim(),
    body('payment_method').optional({ checkFalsy: true }).isString().trim()
  ],
  handleValidationErrors,
  createOrder
);

// Midtrans webhook - no auth (Midtrans calls this server-to-server),
// but signature is verified inside the controller.
router.post('/payments/notification', handleMidtransNotification);

router.get(
  '/orders/:order_number/status',
  [param('order_number').isString().trim().matches(/^RIB-[0-9]{8}-[0-9]{4}$/)],
  handleValidationErrors,
  getOrderStatus
);

module.exports = router;
