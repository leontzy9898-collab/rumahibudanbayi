const express = require('express');
const { body, query } = require('express-validator');
const { getProvinces, getCities, calculateShippingCost } = require('../controllers/shippingController');
const { handleValidationErrors } = require('../middleware/validate');

const router = express.Router();

router.get('/provinces', getProvinces);

router.get(
  '/cities',
  [query('province').notEmpty().isString()],
  handleValidationErrors,
  getCities
);

router.post(
  '/cost',
  [
    body('destination_city_id').notEmpty(),
    body('items').isArray({ min: 1 }),
    body('items.*.product_id').isInt({ min: 1 }),
    body('items.*.quantity').isInt({ min: 1, max: 999 }),
    body('courier').optional().isIn(['jne', 'pos', 'tiki'])
  ],
  handleValidationErrors,
  calculateShippingCost
);

module.exports = router;
