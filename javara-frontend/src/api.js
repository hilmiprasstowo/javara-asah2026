// Satu-satunya pintu ke backend. Sesuaikan path dengan kontrak API.
import axios from 'axios'
import * as mock from './data'
const url = import.meta.env.VITE_API_URL
const http = axios.create({ baseURL: url, timeout: 15000 })
// Respons diasumsikan berupa datanya langsung (tanpa pembungkus).
const get = async (path, fallback) => url ? (await http.get(path)).data : fallback
const post = async (path, body, fallback) => url ? (await http.post(path, body)).data : fallback

let sessionId
try { sessionId = localStorage.getItem('sid') } catch {}
sessionId ||= Date.now().toString(36) + Math.random().toString(36).slice(2)
try { localStorage.setItem('sid', sessionId) } catch {}

export const getProducts = () => get('/products', mock.products)
export const getLocations = () => get('/locations', mock.locations)
export const getInsights = () => get('/insights', mock.insights)
export const createOrder = (order) => post('/orders', order, { id: 'SIM-' + Date.now() })
export const saveCart = (items) => post('/carts', { sessionId, items }, null).catch(() => {})
export const getCart = () => get('/carts/' + sessionId, [])
export const logEvent = (type, value) => post('/interactions', { type, value, sessionId }, null).catch(() => {})
export const askBot = (question) => post('/chat', { question },
  { answer: 'Informasi belum tersedia. (Jawaban tiruan, chatbot belum tersambung.)' })
