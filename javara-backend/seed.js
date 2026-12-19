import { db } from './db.js'
import { setup } from './schema.js'
await setup()
console.log('Tabel dibuat dan data produk/toko dimuat.')
await db.end()
