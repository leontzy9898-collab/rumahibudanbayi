const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');

/**
 * POST /api/admin/login
 * Body: { username, password }
 * Sets an HttpOnly, Secure, SameSite cookie with the JWT (and also
 * returns the token in body for convenience if admin frontend prefers
 * Authorization header).
 */
async function login(req, res, next) {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username dan password wajib diisi.' });
    }

    const result = await pool.query('SELECT * FROM admin_users WHERE username = $1', [username]);

    // Always run bcrypt.compare even if user not found, to mitigate timing attacks
    const dummyHash = '$2b$12$abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWX12';
    const admin = result.rows[0];
    const hashToCompare = admin ? admin.password_hash : dummyHash;

    const validPassword = await bcrypt.compare(password, hashToCompare);

    if (!admin || !validPassword) {
      await pool.query(
        `INSERT INTO security_logs (event_type, ip_address, detail) VALUES ($1, $2, $3)`,
        ['admin_login_failed', req.ip, `username attempted: ${username}`]
      );
      return res.status(401).json({ error: 'Username atau password salah.' });
    }

    const token = jwt.sign(
      { sub: admin.id, username: admin.username, role: 'admin' },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    await pool.query('UPDATE admin_users SET last_login = NOW() WHERE id = $1', [admin.id]);

    res.cookie('admin_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 8 * 60 * 60 * 1000
    });

    res.json({
      token,
      admin: { username: admin.username, full_name: admin.full_name, role: admin.role }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/admin/logout
 */
function logout(req, res) {
  res.clearCookie('admin_token');
  res.json({ message: 'Berhasil logout.' });
}

/**
 * GET /api/admin/me
 * Returns current admin info (requires requireAdminAuth middleware)
 */
function me(req, res) {
  res.json({ admin: req.admin });
}

module.exports = { login, logout, me };
