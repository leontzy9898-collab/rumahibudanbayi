require('dotenv').config();

const express = require('express');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const path = require('path');

const { helmetMiddleware, corsMiddleware, generalLimiter } = require('./middleware/security');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { UPLOAD_DIR } = require('./controllers/uploadController');

const productsRoutes = require('./routes/products');
const shippingRoutes = require('./routes/shipping');
const ordersRoutes = require('./routes/orders');
const adminRoutes = require('./routes/admin');

const app = express();

// Global safety nets: log unexpected errors instead of crashing silently.
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

// Trust proxy (needed on Railway/Render for correct req.ip / rate limiting / secure cookies)
app.set('trust proxy', 1);

// --- Security middleware ---
app.use(helmetMiddleware);
app.use(corsMiddleware);
app.use(generalLimiter);

// --- Body parsing ---
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// --- Logging ---
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// --- Static uploads (publicly served product images) ---
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

// --- Health check ---
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', store: process.env.STORE_NAME || 'Rumah Ibu dan Bayi' });
});

// --- API Routes ---
app.use('/api', productsRoutes);
app.use('/api/shipping', shippingRoutes);
app.use('/api', ordersRoutes);
app.use('/api/admin', adminRoutes);

// --- 404 + error handling ---
app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Rumah Ibu dan Bayi API running on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
});

module.exports = app;
