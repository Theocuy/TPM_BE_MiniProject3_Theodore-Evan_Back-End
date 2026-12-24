# ☕ Kopi Nusantara API v3

**TPM Back End - Mini Project 3** untuk PT Kreativa Inovasi.
Lanjutan dari Week 2 (REST API + CRUD Prisma/MySQL), kini siap rilis dengan:

| Fitur | Teknologi |
|---|---|
| Autentikasi & otorisasi | JWT (`jsonwebtoken`) + hashing `bcryptjs` |
| Kepemilikan data (ownership) | Relasi `User 1 ─ N CoffeeBean` + pengecekan 403 |
| Upload gambar | Multer (disk storage) + validasi isi file |
| Welcome email otomatis | Nodemailer + Mailtrap Sandbox |
| Anti brute-force | `express-rate-limit` |
| Header keamanan | `helmet` |

---

## 1. Cara Menjalankan

```bash
# 1. Install dependency
npm install

# 2. Salin file environment, lalu isi nilainya
cp .env.example .env
#    - DATABASE_URL  : koneksi MySQL kamu
#    - JWT_SECRET    : string acak panjang
#    - MAILTRAP_*    : kredensial Mailtrap (lihat bagian 3)

# 3. Buat tabel di database
npx prisma db push          # cepat, cocok untuk tugas
# atau: npx prisma migrate dev --name init

# 4. Isi data awal (2 user, 8 region, 24 biji kopi)
npm run db:seed

# 5. Jalankan server
npm run dev                 # auto-restart (nodemon)
# atau: npm start
```

Server berjalan di `http://localhost:3000`.
Akun demo hasil seed: `demo@kopinusantara.test` / `Password123` dan `budi@kopinusantara.test` / `Password123`.

Buat `JWT_SECRET` acak dengan:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

## 2. Struktur Folder

```
TPM_BE_MiniProject3_Theodore-Evan_Back-End/
├── prisma/
│   ├── schema.prisma        # User, Region, CoffeeBean + enum RoastLevel
│   └── seed.js
├── src/
│   ├── config/
│   │   ├── multer.js        # aturan penyimpanan & filter upload
│   │   └── mailer.js        # transporter Nodemailer + template welcome email
│   ├── controllers/
│   │   ├── authController.js
│   │   └── itemController.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   └── itemRoutes.js
│   ├── middlewares/
│   │   ├── authMiddleware.js   # validasi JWT
│   │   ├── upload.js           # pembungkus Multer + cek isi file
│   │   ├── rateLimiter.js
│   │   └── errorHandler.js     # satu pintu semua error
│   ├── utils/                  # prismaClient, AppError, asyncHandler, response, fileCleanup
│   ├── app.js                  # rakitan Express
│   └── server.js               # titik masuk (listen + graceful shutdown)
├── uploads/.gitkeep            # isi folder tidak masuk Git
├── .env.example
├── postman_collection.json
└── README.md
```

---

## 3. Setup Mailtrap (Email Sandbox)

1. Daftar di <https://mailtrap.io> lalu buka **Email Testing → Inboxes**.
2. Buka inbox (atau buat baru) → tab **SMTP Settings** → pilih integrasi **Nodemailer**.
3. Salin `Host`, `Port`, `Username`, `Password` ke `.env` (`MAILTRAP_HOST`, `MAILTRAP_PORT`, `MAILTRAP_USER`, `MAILTRAP_PASS`).
4. Register user baru, lalu cek inbox Mailtrap: email "Selamat datang di Kopi Nusantara ☕" akan muncul.

**Tahan banting:** jika kredensial kosong atau Mailtrap down, registrasi **tetap sukses**. Error email hanya dicatat di log, aplikasi tidak crash.

---

## 4. Daftar Endpoint

### Auth
| Method | Endpoint | Auth | Keterangan |
|---|---|---|---|
| POST | `/api/auth/register` | - | Buat akun (password di-hash), kirim welcome email |
| POST | `/api/auth/login` | - | Mengembalikan JWT |
| GET | `/api/auth/me` | Bearer | Profil user dari token |

### Coffee Beans
| Method | Endpoint | Auth | Keterangan |
|---|---|---|---|
| GET | `/api/beans` | - | Daftar + pagination, search, filter, sort |
| GET | `/api/beans/stats/summary` | - | Ringkasan jumlah & rata-rata harga per region |
| GET | `/api/beans/mine` | Bearer | Koleksi milik user yang login |
| GET | `/api/beans/:id` | - | Detail |
| POST | `/api/beans` | Bearer | Tambah (`multipart/form-data`, gambar opsional) |
| PUT / PATCH | `/api/beans/:id` | Bearer + **pemilik** | Ubah (boleh sebagian, boleh ganti gambar) |
| DELETE | `/api/beans/:id` | Bearer + **pemilik** | Hapus (file gambar ikut dihapus) |
| GET | `/api/regions` | - | Daftar region |

**Query `GET /api/beans`:** `page`, `limit` (maks 50), `search` (nama / catatan rasa), `regionId`, `roastLevel` (`LIGHT|MEDIUM|DARK`), `minPrice`, `maxPrice`, `sort` (`newest|oldest|price_asc|price_desc|name_asc`).

**Field form-data `POST/PUT /api/beans`:** `name`, `price`, `regionId`, `roastLevel`, `flavorNotes`, `description`, `image` (file), dan khusus update `removeImage=true` untuk menghapus gambar tanpa menggantinya.

### Format respons

```jsonc
// sukses
{ "success": true, "message": "…", "data": { … }, "meta": { "page": 1, "limit": 10, "total": 24, "totalPages": 3 } }

// gagal
{ "success": false, "code": "FORBIDDEN_NOT_OWNER", "message": "…", "errors": ["…"] }
```

### Kode error autentikasi (semuanya HTTP 401)
| `code` | Arti |
|---|---|
| `TOKEN_MISSING` | Header `Authorization` tidak ada |
| `TOKEN_MALFORMED` | Bukan format `Bearer <token>` |
| `TOKEN_INVALID` | Token rusak / salah tanda tangan / pemilik token sudah dihapus |
| `TOKEN_EXPIRED` | Token benar tapi masa berlakunya habis |

---

## 5. Keputusan Desain (kenapa dibuat begini)

**Keamanan**
- **Pesan login seragam.** "Email salah" dan "password salah" sama-sama menjawab `Email atau password salah.` dan waktu responsnya disamakan (hash palsu), supaya penyerang tidak bisa menebak email mana yang terdaftar.
- **Rate limit login hanya menghitung percobaan gagal** (`skipSuccessfulRequests`). User asli tidak ikut terkunci, penebak password otomatis terblokir (429).
- **`bcryptjs`** dipakai karena algoritmanya sama dengan `bcrypt`, tapi tanpa kompilasi native sehingga `npm install` tidak gagal di Windows.
- **Password tidak pernah ikut respons.** Relasi `user` pada bean hanya mengambil `id` dan `name`.
- **Server menolak menyala** jika `JWT_SECRET` kosong atau terlalu pendek.

**Upload**
- **Validasi berlapis:** (1) mimetype, (2) batas ukuran (default 2 MB), (3) **magic bytes**, yaitu isi file dibaca langsung. File `virus.txt` yang di-rename `foto.png` tetap ditolak (415).
- **Nama file dibuat server** (`bean-<waktu>-<acak>.jpg`), bukan dari nama asli user, sehingga tidak ada tabrakan nama dan path traversal.
- **`authenticate` dipasang sebelum `uploadImage`**, jadi request tanpa token ditolak sebelum satu byte pun ditulis ke disk.
- Database hanya menyimpan **nama file**; `imageUrl` lengkap dibentuk saat respons, jadi domain bisa berubah tanpa migrasi data.

**Siklus file (syarat no. 4)**
| Situasi | Yang terjadi pada file |
|---|---|
| Update dengan gambar baru, DB sukses | Gambar **lama dihapus**, gambar baru dipakai |
| Update/POST gagal (validasi, 403, 404, query DB error) | Gambar **baru dihapus** |
| DB gagal menyimpan | Gambar baru dihapus, gambar lama tetap aman |
| Bean dihapus | Record dihapus dulu, lalu file fisik |

Gambar lama sengaja dihapus **setelah** DB sukses. Kalau dihapus lebih dulu lalu update gagal, user kehilangan gambarnya.

**Ownership**
- Pengecekan `bean.userId !== req.user.id` → **403** (bukan 404), sesuai ketentuan tugas. Id diambil dari token, bukan dari body, sehingga tidak bisa dipalsukan.

**Lain-lain**
- `GET /api/beans/mine` ditulis **di atas** `/:id`; kalau terbalik, kata "mine" akan dibaca sebagai id.
- Welcome email **tidak di-await**, jadi Mailtrap yang lambat tidak memperlambat respons register.
- Semua error melewati satu `errorHandler` (format seragam, error Prisma dipetakan ke 409/404/400, dan file yang terlanjur diunggah ikut dibersihkan sebagai jaring pengaman).

---

## 6. Pengujian

Import `postman_collection.json` ke Postman atau Thunder Client. Isinya **34 request** dalam 5 folder, lengkap dengan test script otomatis:

1. **Auth**: register (sukses, duplikat 409, tidak valid 400), login (sukses, password salah, email tak terdaftar). Token tersimpan otomatis.
2. **Protected route**: token valid, hilang, ngawur, format salah.
3. **Beans**: list/filter/stats, tambah bean dengan dan tanpa gambar, file bukan gambar (415), data tidak valid (400), region tidak ada.
4. **Ownership**: User B mencoba PUT/DELETE bean milik A (**403**), pemilik berhasil ubah, ganti gambar, dan hapus.
5. **Rate limit**: kirim login salah berulang sampai **429**.

Catatan penggunaan:
- Jalankan folder **berurutan** (atau pakai Collection Runner). `emailA`, `emailB`, `tokenA`, `tokenB`, `beanId` diisi otomatis.
- Request upload (**3.5, 3.7, 3.8, 4.3, 4.5**) berisi field `image` bertipe *File*. Pilih file dulu sebelum menekan Send.
- Setelah skenario upload, buka folder `uploads/` untuk melihat bukti siklus file: file palsu tidak tersimpan, file lama hilang setelah diganti.
- Untuk menguji `TOKEN_EXPIRED` secara manual, set `JWT_EXPIRES_IN=10s` di `.env`, login, tunggu 10 detik, lalu akses `/api/auth/me`.
- Folder rate limit sebaiknya dijalankan terakhir. Restart server untuk mereset penghitung.

---

## 7. Checklist Syarat Tugas

- [x] Repository baru Week 3 (salinan Week 2 + fitur baru)
- [x] Model `User` + relasi 1-N ke data Week 2, ownership 403
- [x] `/api/auth/register` (bcrypt) dan `/api/auth/login` (JWT)
- [x] Middleware JWT: 401 token hilang / invalid / kedaluwarsa
- [x] `express-rate-limit` pada login & register
- [x] Multer: hanya gambar, ukuran dibatasi, disimpan di disk, nama file di DB
- [x] Cleanup file lama saat update, hapus file baru jika DB gagal
- [x] Nodemailer + Mailtrap via `.env`, welcome email setelah register, tidak crash saat email gagal
- [x] `postman_collection.json` (skenario positif & negatif)
- [x] `uploads/` di-ignore, `.env.example` + `schema.prisma` disertakan
