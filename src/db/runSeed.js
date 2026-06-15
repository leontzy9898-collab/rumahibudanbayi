/**
 * Run seed.sql against the configured database.
 * Usage: npm run seed
 */
const fs = require('fs');
const path = require('path');
const pool = require('./pool');

async function runSeed() {
  const seed = fs.readFileSync(path.join(__dirname, 'seed.sql'), 'utf8');
  try {
    console.log('Seeding database...');
    await pool.query(seed);
    console.log('Seed completed successfully.');
  } catch (err) {
    console.error('Seed failed.');
    console.error('Error name:', err.name);
    console.error('Error message:', err.message || '(empty)');
    if (err.code) console.error('Error code:', err.code);
    console.error('\nPastikan "npm run migrate" sudah berhasil dijalankan sebelum seed.');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

runSeed();
