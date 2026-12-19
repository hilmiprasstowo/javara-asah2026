// Data DUMMY, bisa dijalankan ulang: baris dummy lama dihapus dulu.
import { db, q } from './db.js'
import { setup } from './schema.js'
await setup()
await q('DELETE FROM interactions WHERE dummy')
const add = (type, value, sid) => q('INSERT INTO interactions (type,value,session_id,dummy) VALUES ($1,$2,$3,true)', [type, value, sid])
const words = ['gula kelapa','gula kelapa','gula kelapa','minyak kelapa','minyak kelapa','beras organik','mi sayur']
const asks = ['di mana lokasi toko kemang?','di mana lokasi toko kemang?','berapa harga gula kelapa?','apakah produknya organik?','bagaimana cara memesan?']
for (let i = 0; i < 100; i++) {
  const sid = 'dummy-' + i
  await add('search', words[i % words.length], sid)
  await add('view', 'P00' + (1 + i % 9), sid)
  if (i % 3 === 0) await add('direction', 'Javara Culture Kemang', sid)
  if (i % 2 === 0) await add('chat', asks[i % asks.length], sid)
  if (i % 8 === 0) await add('purchase', 'dummy', sid)
}
console.log('Data dummy dibuat.')
await db.end()
