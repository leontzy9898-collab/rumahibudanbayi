const express = require('express');
const { query, param } = require('express-validator');
const { listCategories, listProducts, getProductBySlug } = require('../controllers/productsController');
const { handleValidationErrors } = require('../middleware/validate');

const router = express.Router();

router.get('/categories', listCategories);

router.get(
  '/products',
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('category').optional().isString().trim().escape(),
    query('search').optional().isString().trim(),
    query('featured').optional().isIn(['true', 'false']),
    query('sort').optional().isIn(['price_asc', 'price_desc', 'newest', 'name'])
  ],
  handleValidationErrors,
  listProducts
);

router.get(
  '/products/:slug',
  [param('slug').isString().trim().notEmpty()],
  handleValidationErrors,
  getProductBySlug
);

module.exports = router;
