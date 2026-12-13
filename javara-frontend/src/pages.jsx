import { useState } from 'react'
import { getProducts, getLocations, getInsights, createOrder, logEvent } from './api'
import { Load, rp } from './ui'
const grid = 'grid gap-5 sm:grid-cols-2 lg:grid-cols-4'
const looks = { 'Pasta & Noodle':['🍜','#ecc8aa'], 'Rice, Grains & Beans':['🌾','#e6c9c3'], 'Coconut Oil':['🥥','#ccd8b9'], Sweetener:['🍯','#dfc9a0'], Salt:['🧂','#dde3e4'], 'Coffee, Tea & Beyond':['🍵','#c5d3b6'], 'Sauce & Condiments':['🥫','#e9c3b2'], 'Snacks & Nuts':['🥜','#e5d3b0'], 'Spice, Herb & Seasoning':['🌿','#cbd5b8'] }
function Art({ category, className }) {
  const [icon, color] = looks[category] || ['🌱', '#e5dfcd']
  return <div className={'grid place-items-center ' + className} style={{ background: color }}>
    <div className="text-center"><p className="text-5xl transition group-hover:scale-110" aria-hidden="true">{icon}</p><p className="mt-3 rounded-full bg-white/50 px-3 py-1 text-[10px] tracking-wide text-stone-500 uppercase">Ilustrasi produk</p></div>
  </div>
}

function Price({ p }) {
  return <p className="font-semibold text-leaf">{rp(p.price)} {p.old && <s className="block text-xs font-normal text-stone-400">{rp(p.old)}</s>}</p>
}

export function Catalog({ add }) {
  const [q, setQ] = useState(''), [cat, setCat] = useState('Semua'), [max, setMax] = useState(0)
  return <>
    <section className="mb-12 flex items-center justify-between gap-8 rounded-3xl bg-leaf px-6 py-12 text-white sm:px-12 sm:py-20">
      <div className="max-w-2xl">
        <p className="eyebrow !text-orange-200">Pilihan baik dari Nusantara</p>
        <p className="mt-4 text-4xl leading-tight sm:text-6xl">Pangan alami & organik dari Nusantara</p>
        <p className="mt-5 text-white/80">Cari produk, tambahkan ke keranjang, lalu selesaikan simulasi pesanan. Ada pertanyaan? Tekan tombol chat.</p>
      </div>
      <div className="hidden h-56 w-56 shrink-0 place-items-center rounded-full border border-white/20 bg-white/5 text-7xl lg:grid" aria-hidden="true">🌾</div>
    </section>
    <Load from={getProducts}>{all => {
      const list = all.filter(p => (cat === 'Semua' || p.category === cat) && (!max || p.price <= max) && p.name.toLowerCase().includes(q.trim().toLowerCase()))
      return <>
        <div className="mb-5 flex items-end justify-between"><div><p className="eyebrow">Katalog Javara</p><h2 className="mt-2 text-3xl text-leaf">Produk pilihan</h2></div><p className="text-sm text-stone-500">{list.length} produk</p></div>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row">
          <input className="input" aria-label="Cari produk" placeholder="Cari produk…" value={q} onChange={e => setQ(e.target.value)} onBlur={() => q && logEvent('search', q)} />
          <select className="input sm:w-52" aria-label="Harga" value={max} onChange={e => setMax(+e.target.value)}>
            <option value={0}>Semua harga</option><option value={25000}>Sampai Rp25.000</option><option value={50000}>Sampai Rp50.000</option><option value={100000}>Sampai Rp100.000</option>
          </select>
        </div>
        <div className="mb-5 flex flex-wrap gap-2">{['Semua', ...new Set(all.map(p => p.category))].map(c =>
          <button key={c} onClick={() => setCat(c)} className={`rounded-full border px-4 py-2 text-sm font-medium transition ${c === cat ? 'border-leaf bg-leaf text-white' : 'border-stone-300 hover:border-leaf hover:text-leaf'}`}>{c}</button>)}</div>
        {!list.length && <p>Produk tidak ditemukan.</p>}
        <div className={grid}>{list.map(p => <article key={p.id} className="card group fade flex flex-col overflow-hidden !p-0 transition duration-300 hover:-translate-y-1 hover:shadow-xl">
          <a href={'#/produk/' + p.id} onClick={() => logEvent('view', p.id)} className="grow">
            <Art category={p.category} className="h-52" />
            <div className="p-4"><p className="eyebrow !text-[10px]">{p.category}</p><h3 className="mt-2 line-clamp-2 min-h-10 text-sm font-semibold">{p.name}</h3><p className="mt-2 text-xs text-stone-500">{p.size}</p></div>
          </a>
          <div className="mx-4 flex items-center justify-between gap-2 border-t border-stone-100 py-4"><Price p={p} /><button className="btn" onClick={() => add(p)}>Tambah</button></div>
        </article>)}</div>
      </>}}</Load>
  </>
}

export function Detail({ id, add }) {
  const [qty, setQty] = useState(1)
  return <Load from={getProducts}>{all => {
    const p = all.find(x => String(x.id) === id)
    if (!p) return <p>Produk tidak ditemukan.</p>
    return <div className="fade py-4">
      <a href="#/" className="text-sm font-semibold text-leaf">← Kembali ke Katalog</a>
      <div className="mt-6 grid items-start gap-8 md:grid-cols-2 md:gap-20">
        <Art category={p.category} className="aspect-square rounded-2xl" />
        <div>
          <span className="rounded-full bg-leaf/10 px-3 py-1 text-xs font-semibold text-leaf">{p.category}</span>
          <h1 className="!mt-5 !mb-3 !text-4xl lg:!text-5xl">{p.name}</h1>
          <p className="text-stone-500">{p.size}</p>
          <p className="mt-5 border-b border-stone-200 pb-8 text-2xl font-bold text-leaf">{rp(p.price)} {p.old && <s className="ml-2 text-sm font-normal text-stone-400">{rp(p.old)}</s>}</p>
          <h2 className="mt-7">Tentang produk</h2><p className="mt-2 text-stone-600">{p.description}</p>
          <p className="mt-6 mb-2 text-sm font-semibold">Jumlah</p>
          <div className="inline-flex items-center rounded-lg border border-stone-300 bg-white">
            <button className="px-4 py-2 text-xl disabled:opacity-30" aria-label="Kurangi jumlah" disabled={qty === 1} onClick={() => setQty(qty - 1)}>−</button>
            <span className="w-10 text-center font-semibold" aria-live="polite">{qty}</span>
            <button className="px-4 py-2 text-xl" aria-label="Tambah jumlah" onClick={() => setQty(qty + 1)}>+</button>
          </div>
          <button className="btn mt-6 block w-full !py-3" onClick={() => add(p, qty)}>Tambah ke Keranjang</button>
          <a href="#/lokasi" className="mt-6 block text-center text-sm font-semibold text-leaf">📍 Lihat Lokasi Toko</a>
        </div>
      </div>
    </div>
  }}</Load>
}

export function Cart({ items, setQty, clear }) {
  const [state, setState] = useState({})
  const total = items.reduce((s, i) => s + i.price * i.qty, 0)
  const submit = async (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    const error = !f.name.trim() ? 'Nama wajib diisi.' : !/^(\+62|0)\d{8,13}$/.test(f.phone) ? 'Nomor telepon tidak valid (contoh 081234567890).' : !f.address.trim() ? 'Alamat wajib diisi.' : ''
    if (error) return setState({ error })
    setState({ busy: true })
    try { const o = await createOrder({ ...f, items: items.map(i => ({ productId: i.id, qty: i.qty })) }); logEvent('purchase', o.id); clear(); setState({ id: o.id }) }
    catch (err) { setState({ error: err.response?.data?.message || 'Pesanan gagal dikirim. Coba lagi.' }) }
  }
  if (state.id) return <div className="card"><h1>Pesanan simulasi diterima</h1><p>Nomor: {state.id}. Tidak ada pembayaran atau pengiriman nyata.</p></div>
  return <><h1>Keranjang</h1>{!items.length ? <p>Keranjang masih kosong. <a className="underline" href="#/">Kembali ke Katalog</a></p> :
    <div className="grid gap-4 md:grid-cols-2">
      <div className="card space-y-3">{items.map(i => <div key={i.id} className="flex items-center gap-2">
        <span className="grow text-sm">{i.name}<br />{rp(i.price)}</span>
        <input type="number" min="1" className="input !w-20" aria-label={'Jumlah ' + i.name} value={i.qty} onChange={e => setQty(i.id, +e.target.value)} />
        <button className="text-sm underline" onClick={() => setQty(i.id, null)}>Hapus</button></div>)}
        <p className="font-semibold">Total: {rp(total)}</p></div>
      <form className="card space-y-3" onSubmit={submit} noValidate>
        <p className="text-sm">Simulasi: gunakan data contoh, bukan data pribadi asli.</p>
        <input className="input" name="name" placeholder="Nama" /><input className="input" name="phone" placeholder="Nomor telepon" /><textarea className="input" name="address" placeholder="Alamat" />
        {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
        <button className="btn" disabled={state.busy}>{state.busy ? 'Mengirim…' : 'Buat pesanan simulasi'}</button>
      </form>
    </div>}</>
}

export function Locations() {
  return <><h1>Lokasi Toko</h1><Load from={getLocations}>{list => <div className="grid gap-4 md:grid-cols-3">{list.map(l => <div key={l.name} className="card flex flex-col gap-3">
    <p className="w-fit rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-clay">{l.main ? 'Toko utama' : 'Perlu diverifikasi'}</p><h2 className="mt-4 text-xl text-leaf">{l.name}</h2>
    <p className="grow text-sm">{l.address}<br />{l.contact}</p>
    <a className="btn text-center" target="_blank" rel="noreferrer" onClick={() => logEvent('direction', l.name)} href={l.maps || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(l.name + ' ' + l.address)}>Buka di Google Maps</a>
  </div>)}</div>}</Load></>
}

export function Summary() {
  return <><h1>Ringkasan Analisis</h1><p className="mb-4 text-sm">Data simulasi dan pemakaian prototype</p><Load from={getInsights}>{d => <div className="grid gap-4 md:grid-cols-3">
    <div className="card"><h2>Produk paling sering dicari</h2>{d.searches.map(([n, v]) => <div key={n} className="mt-4 text-sm">
      <p className="mb-1 flex justify-between capitalize"><span>{n}</span><b>{v}</b></p>
      <div className="h-2 rounded-full bg-stone-100"><div className="h-2 rounded-full bg-clay" style={{ width: v / d.searches[0][1] * 100 + '%' }} /></div></div>)}</div>
    <div className="card"><h2>Pertanyaan chatbot paling sering</h2><ol className="mt-3 list-decimal pl-5 text-sm">{d.questions.map(q => <li key={q}>{q}</li>)}</ol></div>
    <div className="card"><h2>Klik petunjuk arah setelah lihat produk</h2><p className="text-6xl text-clay">{d.directionRate}%</p></div>
    <div className="card md:col-span-3"><h2 className="font-semibold">Temuan dan rekomendasi</h2><p>{d.finding}</p></div>
  </div>}</Load></>
}
