import pg from 'pg'
// Pool kecil: di Vercel setiap instance function membuka koneksinya sendiri.
// Pakai connection string Neon (disarankan yang "pooled") di DATABASE_URL.
export const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: process.env.VERCEL ? 3 : 10,
  idleTimeoutMillis: 10000,
})
db.on('error', (e) => console.error('Koneksi database terputus:', e.message))
export const q = async (sql, params) => (await db.query(sql, params)).rows
