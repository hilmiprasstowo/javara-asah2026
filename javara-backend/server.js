import express from 'express'
import Joi from 'joi'
import { q } from './db.js'

// Dihitung dari tabel interactions (data dummy + pemakaian aplikasi).
async function getInsights() {
  const top = (type, n) => q(`SELECT lower(trim(value)) AS v, count(*)::int AS n FROM interactions WHERE type=$1 GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT $2`, [type, n])
  const searches = (await top('search', 5)).map(r => [r.v, r.n])
  const questions = (await top('chat', 5)).map(r => r.v)
  const [rate] = await q(`SELECT count(*)::int AS viewers, count(*) FILTER (WHERE EXISTS (
      SELECT 1 FROM interactions d WHERE d.session_id=v.session_id AND d.type='direction' AND d.created_at>=v.first))::int AS went
    FROM (SELECT session_id, min(created_at) AS first FROM interactions WHERE type='view' AND session_id IS NOT NULL GROUP BY 1) v`)
  const directionRate = rate.viewers ? Math.round(rate.went / rate.viewers * 100) : 0
  const finding = searches.length ? `Pencarian terbanyak: "${searches[0][0]}". Tampilkan produk terkait di awal katalog. ${directionRate}% pengunjung yang melihat produk lanjut membuka petunjuk arah.` : 'Belum ada data interaksi.'
  return { searches, questions, directionRate, finding }
}

const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '100kb' }))

// CORS: CORS_ORIGIN boleh berisi beberapa asal dipisah koma.
const origins = (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map(s => s.trim()).filter(Boolean)
app.use((req, res, next) => {
  const o = req.headers.origin
  if (o && (origins.includes('*') || origins.includes(o))) {
    res.set({ 'Access-Control-Allow-Origin': o, Vary: 'Origin', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' })
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
})

// Validasi Joi; format galat sama seperti sebelumnya: 400 { message }.
const valid = (schema, where = 'body') => (req, res, next) => {
  const { error, value } = schema.validate(where === 'body' ? (req.body ?? {}) : req.query)
  if (error) return res.status(400).json({ message: error.details[0].message || 'Input tidak valid' })
  req.valid = value
  next()
}
const qty = Joi.number().integer().min(1).max(999).required()
const session = Joi.string().max(50)

const api = express.Router()

const COLS = 'id,name,category,size,price,old_price AS old,description'
api.get('/products', valid(Joi.object({ q: Joi.string().max(100).allow(''), category: Joi.string().max(50), maxPrice: Joi.number().integer().min(1) }), 'query'), async (req, res) => {
  const { q: word, category, maxPrice } = req.valid
  res.json(await q(`SELECT ${COLS} FROM products WHERE price IS NOT NULL
    AND ($1::text IS NULL OR strpos(lower(name), lower($1)) > 0) AND ($2::text IS NULL OR category=$2) AND ($3::int IS NULL OR price<=$3) ORDER BY id`,
    [word || null, category || null, maxPrice || null]))
})
api.get('/products/:id', async (req, res) => {
  const [row] = await q(`SELECT ${COLS} FROM products WHERE id=$1`, [req.params.id])
  row ? res.json(row) : res.status(404).json({ message: 'Produk tidak ditemukan' })
})
api.get('/locations', async (req, res) => res.json(await q('SELECT name,address,contact,main,maps FROM locations ORDER BY id')))
api.get('/insights', async (req, res) => {
  const d = await getInsights()
  if (req.query.format !== 'csv') return res.json(d)
  const cell = (v) => '"' + String(v).replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"'
  const rows = [['metrik', 'nama', 'nilai'], ...d.searches.map(x => ['pencarian', ...x]), ...d.questions.map((x, i) => ['pertanyaan', x, i + 1]), ['rasio_petunjuk_arah_persen', '', d.directionRate]]
  res.type('text/csv').send(rows.map(x => x.map(cell).join(',')).join('\n'))
})

api.get('/carts/:sessionId', async (req, res) => res.json(await q(`SELECT p.id,p.name,p.category,p.size,p.price,p.old_price AS old,(i->>'qty')::int AS qty
  FROM cart_sessions c CROSS JOIN LATERAL jsonb_array_elements(c.items) i JOIN products p ON p.id=i->>'id' WHERE c.session_id=$1 AND p.price IS NOT NULL`, [req.params.sessionId])))
api.post('/carts', valid(Joi.object({ sessionId: session.required(), items: Joi.array().items(Joi.object({ id: Joi.string().max(10).required(), qty }).unknown()).required() })), async (req, res) => {
  const items = req.valid.items.map(({ id, qty }) => ({ id, qty }))
  await q(`INSERT INTO cart_sessions (session_id,items) VALUES ($1,$2) ON CONFLICT (session_id) DO UPDATE SET items=$2, updated_at=now()`, [req.valid.sessionId, JSON.stringify(items)])
  res.sendStatus(204)
})

api.post('/orders', valid(Joi.object({
  name: Joi.string().trim().max(100).required(),
  phone: Joi.string().pattern(/^(\+62|0)\d{8,13}$/).required(),
  address: Joi.string().trim().max(300).required(),
  items: Joi.array().min(1).items(Joi.object({ productId: Joi.string().max(10).required(), qty })).required(),
})), async (req, res) => {
  const { name, phone, address, items } = req.valid
  const prices = new Map((await q('SELECT id,price FROM products WHERE price IS NOT NULL')).map(p => [p.id, p.price]))
  if (items.some(i => !prices.has(i.productId))) return res.status(400).json({ message: 'Produk tidak dikenal' })
  const total = items.reduce((s, i) => s + prices.get(i.productId) * i.qty, 0)
  const [row] = await q('INSERT INTO orders (name,phone,address,items,total) VALUES ($1,$2,$3,$4,$5) RETURNING id,total',
    [name, phone, address, JSON.stringify(items), total])
  res.status(201).json(row)
})

api.post('/interactions', valid(Joi.object({
  type: Joi.string().valid('search', 'view', 'chat', 'purchase', 'direction').required(),
  value: Joi.alternatives(Joi.string().max(500), Joi.number()).required(),
  sessionId: session,
})), async (req, res) => {
  await q('INSERT INTO interactions (type,value,session_id) VALUES ($1,$2,$3)', [req.valid.type, String(req.valid.value), req.valid.sessionId || null])
  res.sendStatus(204)
})

api.post('/chat', valid(Joi.object({ question: Joi.string().trim().max(500).required() })), async (req, res) => {
  const { question } = req.valid
  let answer = 'Informasi belum tersedia. Chatbot belum tersambung.'
  if (process.env.CHATBOT_URL) {
    try {
      const r = await fetch(process.env.CHATBOT_URL.replace(/\/$/, '') + '/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }), signal: AbortSignal.timeout(30000),
      })
      if (!r.ok) throw new Error('status ' + r.status)
      answer = (await r.json()).answer
    } catch {
      return res.status(502).json({ message: 'Chatbot sedang tidak tersedia' })
    }
  }
  await q('INSERT INTO chats (question,answer) VALUES ($1,$2)', [question, answer])
  res.json({ answer })
})

api.get('/health', (req, res) => res.json({ status: 'ok' }))
app.use('/api/v1', api)
app.get('/', (req, res) => res.json({ service: 'javara-backend', docs: '/api/v1/products' }))

app.use((req, res) => res.status(404).json({ message: 'Tidak ditemukan' }))
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'JSON tidak valid' })
  console.error(err)
  res.status(500).json({ message: 'Terjadi kesalahan pada server' })
})

// Di Vercel app diekspor sebagai function; lokal dijalankan sebagai server biasa.
if (!process.env.VERCEL) {
  const port = process.env.PORT || 3000
  app.listen(port, () => console.log(`Backend jalan di http://localhost:${port}/api/v1/products`))
}
export default app
