import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Catalog, Detail, Cart, Locations, Summary } from './pages'
import { Chat } from './ui'
import { saveCart, getCart } from './api'
import './index.css'

function App() {
  const [hash, setHash] = useState(location.hash)
  const [items, setItems] = useState([])
  const [note, setNote] = useState('')
  useEffect(() => { const f = () => setHash(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 2000); return () => clearTimeout(t) }, [note])
  useEffect(() => { getCart().then(saved => setItems(now => now.length ? now : saved), () => setNote('Keranjang tersimpan gagal dimuat')) }, [])
  const update = (next) => { setItems(next); saveCart(next) }
  const add = (p, n = 1) => { update(items.some(i => i.id === p.id) ? items.map(i => i.id === p.id ? { ...i, qty: i.qty + n } : i) : [...items, { ...p, qty: n }]); setNote('Ditambahkan ke keranjang') }
  const setQty = (id, qty) => {
    if (qty === null) { update(items.filter(i => i.id !== id)); return setNote('Produk dihapus') }
    if (!Number.isInteger(qty) || qty < 1) return setNote('Jumlah minimal 1')
    update(items.map(i => i.id === id ? { ...i, qty } : i))
  }
  useEffect(() => { scrollTo({ top: 0, behavior: 'instant' }) }, [hash])
  const [, page = '', id] = hash.split('/')
  return <>
    <header className="sticky top-0 z-10 border-b border-stone-200 bg-cream/90 backdrop-blur"><nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-5 p-4">
      <a href="#/" className="mr-auto text-2xl font-bold text-leaf">Javara.</a>
      {[['', 'Katalog'], ['lokasi', 'Lokasi Toko'], ['ringkasan', 'Ringkasan']].map(([to, label]) =>
        <a key={label} href={'#/' + to} aria-current={page === to ? 'page' : undefined} className={page === to ? 'border-b-2 border-leaf py-1 text-sm font-semibold text-leaf' : 'border-b-2 border-transparent py-1 text-sm text-stone-600 transition hover:text-leaf'}>{label}</a>)}
      <a href="#/keranjang"><span aria-label="Keranjang">🛒</span> <span className="rounded-full bg-clay px-2 py-0.5 text-xs font-bold text-white">{items.reduce((s, i) => s + i.qty, 0)}</span></a>
    </nav></header>
    <main key={hash} className="fade mx-auto max-w-6xl px-4 py-8 pb-28">
      {page === 'produk' ? <Detail key={id} id={id} add={add} /> : page === 'keranjang' ? <Cart items={items} setQty={setQty} clear={() => update([])} />
        : page === 'lokasi' ? <Locations /> : page === 'ringkasan' ? <Summary /> : <Catalog add={add} />}
    </main>
    {note && <p role="status" className="fade z-20 shadow-lg fixed bottom-4 left-4 rounded-lg bg-stone-800 px-4 py-2 text-sm text-white">{note}</p>}
    <Chat />
  </>
}
createRoot(document.getElementById('root')).render(<App />)
