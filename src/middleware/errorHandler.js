/**
 * Centralized error handler. Never leak stack traces or internal
 * details to the client in production.
 */
function errorHandler(err, req, res, next) {
  console.error('Error:', err.message);
  if (process.env.NODE_ENV !== 'production') {
    console.error(err.stack);
  }

  if (err.message === 'Not allowed by CORS') {
    return res.status(403).json({ error: 'Akses ditolak (CORS).' });
  }

  const status = err.status || 500;
  const message = status === 500 ? 'Terjadi kesalahan pada server. Silakan coba lagi nanti.' : err.message;

  res.status(status).json({ error: message });
}

function notFoundHandler(req, res) {
  res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
}

module.exports = { errorHandler, notFoundHandler };
