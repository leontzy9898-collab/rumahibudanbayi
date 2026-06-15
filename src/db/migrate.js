/**
 * Run schema.sql against the configured database.
 * Usage: npm run migrate
 */
const fs = require('fs');
const path = require('path');
const pool = require('./pool');

async function migrate() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  try {
    console.log('Running migrations...');
    console.log('Connecting to:', maskConnectionString(process.env.DATABASE_URL));
    await pool.query(schema);
    console.log('Migrations completed successfully.');
  } catch (err) {
    console.error('Migration failed.');
    console.error('Error name:', err.name);
    console.error('Error message:', err.message || '(empty)');
    if (err.code) console.error('Error code:', err.code);
    if (err.address) console.error('Address:', err.address, 'Port:', err.port);
    console.error('\nKemungkinan penyebab:');
    console.error('1. DATABASE_URL di file .env belum diisi dengan benar (masih placeholder).');
    console.error('2. Database belum bisa diakses / kredensial salah.');
    console.error('3. Jika menggunakan Railway/Render/Supabase, pastikan DB_SSL=true di .env.');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

function maskConnectionString(connStr) {
  if (!connStr) return '(DATABASE_URL tidak diset / kosong)';
  try {
    return connStr.replace(/:\/\/([^:]+):([^@]+)@/, '://$1:****@');
  } catch (_) {
    return '(tidak dapat membaca DATABASE_URL)';
  }
}

migrate();
