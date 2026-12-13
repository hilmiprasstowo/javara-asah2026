// Mengekspor tabel interactions ke CSV untuk notebook analisis.
import { writeFileSync, mkdirSync } from 'node:fs'
import { db, q } from './db.js'
const rows = await q('SELECT id,type,value,session_id,dummy,created_at FROM interactions ORDER BY id')
const cell = (v) => '"' + String(v ?? '').replaceAll('"', '""') + '"'
const head = ['id','type','value','session_id','dummy','created_at']
mkdirSync('../analysis', { recursive: true })
writeFileSync('../analysis/interactions.csv', [head.join(','), ...rows.map(r => head.map(h => cell(r[h])).join(','))].join('\n'))
console.log(rows.length + ' baris ditulis ke ../analysis/interactions.csv')
await db.end()
