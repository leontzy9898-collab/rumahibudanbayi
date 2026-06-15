/**
 * Create or reset an admin user.
 * Usage: node src/db/createAdmin.js <username> <password> <full_name>
 * Example: node src/db/createAdmin.js admin SuperSecret123! "Ibu Owner"
 */
const bcrypt = require('bcryptjs');
const pool = require('./pool');

async function createAdmin() {
  const [username, password, fullName] = process.argv.slice(2);

  if (!username || !password) {
    console.error('Usage: node src/db/createAdmin.js <username> <password> [full_name]');
    process.exit(1);
  }

  if (password.length < 10) {
    console.error('Password must be at least 10 characters long.');
    process.exit(1);
  }

  try {
    const hash = await bcrypt.hash(password, 12);

    const existing = await pool.query('SELECT id FROM admin_users WHERE username = $1', [username]);

    if (existing.rows.length > 0) {
      await pool.query(
        'UPDATE admin_users SET password_hash = $1, full_name = $2 WHERE username = $3',
        [hash, fullName || username, username]
      );
      console.log(`Admin user "${username}" password updated.`);
    } else {
      await pool.query(
        'INSERT INTO admin_users (username, password_hash, full_name, role) VALUES ($1, $2, $3, $4)',
        [username, hash, fullName || username, 'admin']
      );
      console.log(`Admin user "${username}" created successfully.`);
    }
  } catch (err) {
    console.error('Failed to create admin user:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

createAdmin();
