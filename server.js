const app = require('./app');
const prisma = require('./utils/prismaClient');

// Gagal cepat: lebih baik server menolak menyala daripada menandatangani token
// dengan secret kosong atau lemah.
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  console.error('[config] JWT_SECRET belum diisi atau terlalu pendek (minimal 16 karakter). Cek file .env');
  process.exit(1);
}

const PORT = Number(process.env.PORT) || 3000;
const server = app.listen(PORT, () => {
  console.log(`☕ Kopi Nusantara API v3 berjalan di http://localhost:${PORT}`);
});

// Matikan server dengan rapi (Ctrl+C): tutup koneksi HTTP lalu koneksi database.
const shutdown = async (signal) => {
  console.log(`\n[${signal}] Menutup server...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
