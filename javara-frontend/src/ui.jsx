import { useEffect, useState } from 'react'
import { askBot, logEvent } from './api'
export const rp = (n) => 'Rp' + n.toLocaleString('id-ID')

export function Load({ from, children }) {
  const [s, set] = useState({})
  const [n, retry] = useState(0)
  useEffect(() => { set({}); from().then(data => set({ data }), () => set({ error: true })) }, [n])
  if (s.error) return <p role="alert">Gagal memuat data. <button className="btn" onClick={() => retry(n + 1)}>Coba lagi</button></p>
  return s.data ? children(s.data) : <p>Memuat…</p>
}

export function Chat() {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState([['bot','Halo! Ada yang bisa saya bantu tentang produk atau toko Javara?']])
  const send = async (q) => {
    if (!q.trim() || busy) return
    setText(''); setBusy(true); setLog(l => [...l, ['me', q]]); logEvent('chat', q)
    let a
    try { a = (await askBot(q)).answer } catch { a = 'Chatbot gagal menjawab. Silakan coba lagi.' }
    setLog(l => [...l, ['bot', a]]); setBusy(false)
  }
  return <div className="fixed right-4 bottom-4 z-20 flex flex-col items-end gap-2">
    {open && <div className="w-[min(22rem,calc(100vw-2rem))] fade overflow-hidden rounded-2xl border border-stone-200 bg-cream shadow-2xl">
      <div className="bg-leaf p-4 text-white"><p className="font-semibold">Asisten Javara</p><p className="text-xs text-white/70">Tanya produk atau toko</p></div>
      <div className="h-64 space-y-2 overflow-y-auto p-3 text-sm" aria-live="polite">
        {log.map(([who, t], i) => <p key={i} className={`rounded-lg p-2 ${who === 'me' ? 'ml-8 bg-leaf text-white' : 'mr-8 bg-white'}`}>{t}</p>)}
        {busy && <p>Sedang menjawab…</p>}
      </div>
      <div className="flex flex-wrap gap-1 px-3">{['Harga gula kelapa?','Di mana toko Kemang?','Cara memesan?'].map(q =>
        <button key={q} className="rounded-full border border-stone-300 bg-white px-3 py-1 text-xs text-leaf transition hover:border-leaf" onClick={() => send(q)}>{q}</button>)}</div>
      <form className="flex gap-2 p-3" onSubmit={e => { e.preventDefault(); send(text) }}>
        <input className="input" aria-label="Pertanyaan" placeholder="Tulis pertanyaan…" value={text} onChange={e => setText(e.target.value)} />
        <button className="btn" disabled={busy || !text.trim()}>Kirim</button>
      </form>
    </div>}
    <button className="grid h-14 w-14 place-items-center rounded-full bg-leaf text-2xl text-white shadow-xl transition hover:scale-105" aria-label={open ? 'Tutup chat' : 'Tanya Javara'} onClick={() => setOpen(!open)}>{open ? '✕' : '💬'}</button>
  </div>
}
