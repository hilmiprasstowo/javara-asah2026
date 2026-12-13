// DATA CONTOH dari mockup. Ganti dengan CSV/seed; harga dan alamat belum diverifikasi.
const p = (id,name,category,size,price,old) => ({ id,name,category,size,price,old, description:'Deskripsi belum tersedia.' })
export const products = [
 p(1,'Carrot Noodle | Mi Wortel','Noodle','200 g',19900,29000),
 p(2,'Organic Moulded Coconut Sugar | Gula Jawa Organik','Sweetener','250 g',14500,20000),
 p(3,'Crystal Coconut Sugar Original','Sweetener','300 g',29900,40000),
 p(4,'Rock Cane Sugar | Gula Batu','Sweetener','250 g',36500,50000),
 p(5,'Organic Virgin Coconut Oil','Coconut Oil','1000 ml',159900,250000),
 p(6,'Organic Coconut Cooking Oil | Minyak Goreng Kelapa','Coconut Oil','1000 ml',62500,70000),
 p(7,'Organic Saudah Pink Rice | Beras Pink Saudah','Rice & Grains','900 g',37500,45000),
 p(8,'Lada Hitam Luwu Timur Curah','Tea & Spice','50 g',45000),
]
products[1].description = 'Gula kelapa cetak dari nira bunga kelapa, diolah tradisional.'
export const locations = [
 { name:'Javara Culture Kemang', address:'Graha BS Lt.1, Jl. Kemang Utara A No. 3, Bangka, Mampang Prapatan, Jakarta Selatan', contact:'0217183550, store@javara.co.id', main:true },
 { name:'Javara Culture Bekasi', address:'Vida Bekasi, Ruko Alun-alun Business Park No. 1-3, Mustikajaya' },
 { name:'Javara Culture Semarang', address:'Kota Lama Semarang' },
]
export const insights = {
 searches:[['Gula kelapa',86],['Minyak kelapa',68],['Beras organik',54],['Mi sayur',39]],
 questions:['Di mana lokasi toko Kemang?','Berapa harga gula kelapa?','Apakah produknya organik?','Bagaimana cara memesan?','Apakah tersedia pengiriman?'],
 directionRate:32,
 finding:'Minat tinggi pada produk berbahan kelapa. Tampilkan produk tersebut di awal katalog dan perjelas informasi toko Kemang.',
}
