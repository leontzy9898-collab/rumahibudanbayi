const jwt = require('jsonwebtoken');

/**
 * Verifies the admin JWT from the Authorization header (Bearer token)
 * or from an HttpOnly cookie ("admin_token").
 * Rejects with 401 if missing/invalid/expired.
 */
function requireAdminAuth(req, res, next) {
  try {
    let token = null;

    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    } else if (req.cookies && req.cookies.admin_token) {
      token = req.cookies.admin_token;
    }

    if (!token) {
      return res.status(401).json({ error: 'Tidak terotentikasi.' });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);

    if (payload.role !== 'admin') {
      return res.status(403).json({ error: 'Akses ditolak.' });
    }

    req.admin = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir.' });
  }
}

module.exports = { requireAdminAuth };
