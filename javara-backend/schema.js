// Pembuatan tabel + isi data awal. TIDAK dipanggil saat server/function mulai.
// Jalankan sekali dengan `npm run seed` (lokal, DATABASE_URL menunjuk ke Neon).
import { readFileSync } from 'node:fs'
import { parse } from 'csv-parse/sync'
import { db, q } from './db.js'

const read = (file) => parse(readFileSync(new URL('./data/' + file, import.meta.url)), { columns: true, bom: true, skip_empty_lines: true })

export async function setup() {
  // products dan locations hanya salinan CSV, jadi dibuat ulang setiap seed dijalankan.
  // orders, chats, interactions, carts TIDAK dihapus.
  await db.query(`
    DROP TABLE IF EXISTS products, locations;
    CREATE TABLE products (id text PRIMARY KEY, name text NOT NULL, category text NOT NULL, size text, price int, old_price int, description text, source_id text, price_status text);
    CREATE TABLE locations (id text PRIMARY KEY, name text NOT NULL, address text NOT NULL, contact text, main boolean, maps text, status text);
    CREATE TABLE IF NOT EXISTS carts (id serial PRIMARY KEY, items jsonb NOT NULL, created_at timestamptz DEFAULT now());
    CREATE TABLE IF NOT EXISTS orders (id serial PRIMARY KEY, name text, phone text, address text, items jsonb NOT NULL, total int NOT NULL, created_at timestamptz DEFAULT now());
    CREATE TABLE IF NOT EXISTS interactions (id serial PRIMARY KEY, type text NOT NULL, value text, created_at timestamptz DEFAULT now());
    CREATE TABLE IF NOT EXISTS cart_sessions (session_id text PRIMARY KEY, items jsonb NOT NULL, updated_at timestamptz DEFAULT now());
    ALTER TABLE interactions ADD COLUMN IF NOT EXISTS session_id text, ADD COLUMN IF NOT EXISTS dummy boolean DEFAULT false;
    CREATE TABLE IF NOT EXISTS chats (id serial PRIMARY KEY, question text NOT NULL, answer text NOT NULL, created_at timestamptz DEFAULT now());`)
  for (const p of read('products.csv'))
    await q('INSERT INTO products VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [p.product_id, p.nama, p.kategori, p.ukuran, p.harga || null, p.harga_normal || null, p.deskripsi, p.source_id, p.status_harga])
  for (const l of read('stores.csv'))
    await q('INSERT INTO locations VALUES ($1,$2,$3,$4,$5,$6,$7)', [l.store_id, l.nama_toko, [l.alamat, l.kota, l.provinsi, l.kode_pos].filter(Boolean).join(', '), [l.telepon, l.email].filter(Boolean).join(', '), l.store_id === 'ST01', l.google_maps_url, l.status_verifikasi])
}
