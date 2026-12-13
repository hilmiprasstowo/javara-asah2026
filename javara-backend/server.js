import Hapi from '@hapi/hapi'
import Joi from 'joi'
import { q, setup } from './db.js'

const failAction = (request, h, err) =>
  h.response({ message: err.details?.[0]?.message || 'Input tidak valid' }).code(400).takeover()
const valid = (schema) => ({ validate: { payload: schema, failAction } })
const qty = Joi.number().integer().min(1).max(999).required()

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

const server = Hapi.server({
  port: process.env.PORT || 3000,
  host: '0.0.0.0',
  routes: { cors: { origin: [process.env.CORS_ORIGIN || 'http://localhost:5173'] } },
})
const route = (method, path, handler, options = {}) =>
  server.route({ method, path: '/api/v1' + path, handler, options })

const COLS = 'id,name,category,size,price,old_price AS old,description'
route('GET', '/products', (r) => {
  const { q: word, category, maxPrice } = r.query
  return q(`SELECT ${COLS} FROM products WHERE price IS NOT NULL
    AND ($1::text IS NULL OR strpos(lower(name), lower($1)) > 0) AND ($2::text IS NULL OR category=$2) AND ($3::int IS NULL OR price<=$3) ORDER BY id`,
    [word || null, category || null, maxPrice || null])
}, { validate: { query: Joi.object({ q: Joi.string().max(100).allow(''), category: Joi.string().max(50), maxPrice: Joi.number().integer().min(1) }), failAction } })
route('GET', '/products/{id}', async (r, h) =>
  (await q(`SELECT ${COLS} FROM products WHERE id=$1`, [r.params.id]))[0] || h.response({ message: 'Produk tidak ditemukan' }).code(404))
route('GET', '/locations', () => q('SELECT name,address,contact,main,maps FROM locations ORDER BY id'))
route('GET', '/insights', async (r, h) => {
  const d = await getInsights()
  if (r.query.format !== 'csv') return d
  const cell = (v) => '"' + String(v).replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"'
  const rows = [['metrik','nama','nilai'], ...d.searches.map(x => ['pencarian', ...x]), ...d.questions.map((x, i) => ['pertanyaan', x, i + 1]), ['rasio_petunjuk_arah_persen', '', d.directionRate]]
  return h.response(rows.map(x => x.map(cell).join(',')).join('\n')).type('text/csv')
})

const session = Joi.string().max(50)
route('GET', '/carts/{sessionId}', (r) => q(`SELECT p.id,p.name,p.category,p.size,p.price,p.old_price AS old,(i->>'qty')::int AS qty
  FROM cart_sessions c CROSS JOIN LATERAL jsonb_array_elements(c.items) i JOIN products p ON p.id=i->>'id' WHERE c.session_id=$1 AND p.price IS NOT NULL`, [r.params.sessionId]))
route('POST', '/carts', async (r, h) => {
  const items = r.payload.items.map(({ id, qty }) => ({ id, qty }))
  await q(`INSERT INTO cart_sessions (session_id,items) VALUES ($1,$2) ON CONFLICT (session_id) DO UPDATE SET items=$2, updated_at=now()`, [r.payload.sessionId, JSON.stringify(items)])
  return h.response().code(204)
}, valid(Joi.object({ sessionId: session.required(), items: Joi.array().items(Joi.object({ id: Joi.string().max(10).required(), qty }).unknown()).required() })))

route('POST', '/orders', async (r, h) => {
  const { name, phone, address, items } = r.payload
  const prices = new Map((await q('SELECT id,price FROM products WHERE price IS NOT NULL')).map(p => [p.id, p.price]))
  if (items.some(i => !prices.has(i.productId))) return h.response({ message: 'Produk tidak dikenal' }).code(400)
  const total = items.reduce((s, i) => s + prices.get(i.productId) * i.qty, 0)
  const [row] = await q('INSERT INTO orders (name,phone,address,items,total) VALUES ($1,$2,$3,$4,$5) RETURNING id,total',
    [name, phone, address, JSON.stringify(items), total])
  return h.response(row).code(201)
}, valid(Joi.object({
  name: Joi.string().trim().max(100).required(),
  phone: Joi.string().pattern(/^(\+62|0)\d{8,13}$/).required(),
  address: Joi.string().trim().max(300).required(),
  items: Joi.array().min(1).items(Joi.object({ productId: Joi.string().max(10).required(), qty })).required(),
})))

route('POST', '/interactions', async (r, h) => {
  await q('INSERT INTO interactions (type,value,session_id) VALUES ($1,$2,$3)', [r.payload.type, String(r.payload.value), r.payload.sessionId || null])
  return h.response().code(204)
}, valid(Joi.object({
  type: Joi.string().valid('search','view','chat','purchase','direction').required(),
  value: Joi.alternatives(Joi.string().max(500), Joi.number()).required(),
  sessionId: session,
})))

route('POST', '/chat', async (r, h) => {
  const { question } = r.payload
  let answer = 'Informasi belum tersedia. Chatbot belum tersambung.'
  if (process.env.CHATBOT_URL) {
    try {
      const res = await fetch(process.env.CHATBOT_URL + '/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }), signal: AbortSignal.timeout(12000),
      })
      if (!res.ok) throw new Error('status ' + res.status)
      answer = (await res.json()).answer
    } catch {
      return h.response({ message: 'Chatbot sedang tidak tersedia' }).code(502)
    }
  }
  await q('INSERT INTO chats (question,answer) VALUES ($1,$2)', [question, answer])
  return { answer }
}, valid(Joi.object({ question: Joi.string().trim().max(500).required() })))

await setup()
await server.start()
console.log('Backend jalan di ' + server.info.uri + '/api/v1/products')
