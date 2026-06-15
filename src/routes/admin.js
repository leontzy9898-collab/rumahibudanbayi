const express = require('express');
const { body } = require('express-validator');
const { requireAdminAuth } = require('../middleware/auth');
const { handleValidationErrors } = require('../middleware/validate');
const { loginLimiter } = require('../middleware/security');

const { login, logout, me } = require('../controllers/adminAuthController');
const {
  adminListProducts, adminGetProduct, adminCreateProduct, adminUpdateProduct, adminDeleteProduct,
  adminAddProductImage, adminDeleteProductImage,
  adminAddVariant, adminUpdateVariant, adminDeleteVariant,
  adminListCategories, adminCreateCategory, adminUpdateCategory, adminDeleteCategory
} = require('../controllers/adminProductsController');
const { adminListOrders, adminGetOrder, adminUpdateOrderStatus, adminDashboard } = require('../controllers/adminOrdersController');
const { uploadImage } = require('../controllers/uploadController');

const router = express.Router();

// ----- Auth (no auth required) -----
router.post(
  '/login',
  loginLimiter,
  [body('username').isString().trim().notEmpty(), body('password').isString().notEmpty()],
  handleValidationErrors,
  login
);
router.post('/logout', logout);

// ----- All routes below require admin auth -----
router.use(requireAdminAuth);

router.get('/me', me);

// Dashboard
router.get('/dashboard', adminDashboard);

// Products
router.get('/products', adminListProducts);
router.get('/products/:id', adminGetProduct);
router.post(
  '/products',
  [
    body('sku').isString().trim().notEmpty(),
    body('slug').isString().trim().matches(/^[a-z0-9\-]+$/),
    body('name_id').isString().trim().notEmpty(),
    body('name_en').isString().trim().notEmpty(),
    body('price').isFloat({ min: 0 }),
    body('compare_at_price').optional({ checkFalsy: true }).isFloat({ min: 0 }),
    body('weight_grams').optional().isInt({ min: 1 }),
    body('stock').optional().isInt({ min: 0 }),
    body('category_id').optional({ checkFalsy: true }).isInt()
  ],
  handleValidationErrors,
  adminCreateProduct
);
router.put('/products/:id', adminUpdateProduct);
router.delete('/products/:id', adminDeleteProduct);

// Product images
router.post('/products/:id/images', adminAddProductImage);
router.delete('/products/:id/images/:imageId', adminDeleteProductImage);

// Product variants
router.post('/products/:id/variants', adminAddVariant);
router.put('/products/:id/variants/:variantId', adminUpdateVariant);
router.delete('/products/:id/variants/:variantId', adminDeleteVariant);

// Categories
router.get('/categories', adminListCategories);
router.post('/categories', adminCreateCategory);
router.put('/categories/:id', adminUpdateCategory);
router.delete('/categories/:id', adminDeleteCategory);

// Orders
router.get('/orders', adminListOrders);
router.get('/orders/:id', adminGetOrder);
router.put('/orders/:id/status', adminUpdateOrderStatus);

// Image upload
router.post('/upload', uploadImage);

module.exports = router;
