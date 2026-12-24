const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

const DEMO_PASSWORD = 'Password123';

const USERS = [
  { name: 'Demo Barista', email: 'demo@kopinusantara.test' },
  { name: 'Budi Roaster', email: 'budi@kopinusantara.test' },
];

const REGIONS = [
  { name: 'Gayo', island: 'Sumatera' },
  { name: 'Mandailing', island: 'Sumatera' },
  { name: 'Lampung', island: 'Sumatera' },
  { name: 'Kintamani', island: 'Bali' },
  { name: 'Flores Bajawa', island: 'Nusa Tenggara' },
  { name: 'Toraja', island: 'Sulawesi' },
  { name: 'Java Preanger', island: 'Jawa' },
  { name: 'Wamena', island: 'Papua' },
];

// [nama, harga/250g, region, sangrai, catatan rasa, pemilik(0=Demo, 1=Budi)]
const BEANS = [
  ['Gayo Wine Natural', 98000, 'Gayo', 'LIGHT', 'Anggur merah, kakao, floral', 0],
  ['Gayo Highland Washed', 85000, 'Gayo', 'MEDIUM', 'Cokelat susu, rempah, body tebal', 0],
  ['Gayo Peaberry', 105000, 'Gayo', 'MEDIUM', 'Karamel, jeruk mandarin', 1],
  ['Mandailing Lintong', 90000, 'Mandailing', 'DARK', 'Tembakau, kayu manis, earthy', 1],
  ['Mandailing Golden', 95000, 'Mandailing', 'MEDIUM', 'Maple, kacang panggang', 0],
  ['Mandailing Honey Process', 102000, 'Mandailing', 'LIGHT', 'Madu, apel hijau, teh hitam', 1],
  ['Lampung Robusta Premium', 55000, 'Lampung', 'DARK', 'Pahit pekat, cokelat hitam', 0],
  ['Lampung Fine Robusta', 62000, 'Lampung', 'MEDIUM', 'Kacang almond, malt', 1],
  ['Lampung Semendo', 58000, 'Lampung', 'MEDIUM', 'Gula aren, karamel', 0],
  ['Kintamani Citrus', 92000, 'Kintamani', 'LIGHT', 'Jeruk bali, lemon, segar', 1],
  ['Kintamani Honey', 99000, 'Kintamani', 'MEDIUM', 'Madu, persik, lembut', 0],
  ['Kintamani Organic', 96000, 'Kintamani', 'LIGHT', 'Bunga melati, apel', 1],
  ['Flores Bajawa Washed', 94000, 'Flores Bajawa', 'MEDIUM', 'Cokelat, tembakau manis', 0],
  ['Flores Bajawa Natural', 101000, 'Flores Bajawa', 'LIGHT', 'Stroberi, rum, floral', 1],
  ['Flores Manggarai', 89000, 'Flores Bajawa', 'DARK', 'Kakao nib, rempah', 0],
  ['Toraja Sapan', 112000, 'Toraja', 'MEDIUM', 'Buah gelap, rempah, body penuh', 1],
  ['Toraja Kalosi', 108000, 'Toraja', 'DARK', 'Cokelat pahit, kayu manis', 0],
  ['Toraja Misty Mountain', 115000, 'Toraja', 'LIGHT', 'Blackcurrant, teh', 1],
  ['Java Preanger Honey', 88000, 'Java Preanger', 'MEDIUM', 'Madu, kacang, manis bersih', 0],
  ['Java Ijen Blue', 93000, 'Java Preanger', 'MEDIUM', 'Cokelat, caramel, rempah', 1],
  ['Java Malabar Natural', 97000, 'Java Preanger', 'LIGHT', 'Buah tropis, bunga', 0],
  ['Wamena Valley', 120000, 'Wamena', 'LIGHT', 'Blueberry, teh, asam lembut', 1],
  ['Wamena Organic', 118000, 'Wamena', 'MEDIUM', 'Cokelat, karamel, bersih', 0],
  ['Wamena Baliem', 125000, 'Wamena', 'MEDIUM', 'Buah merah, madu hutan', 1],
];

async function main() {
  console.log('🌱 Seeding Kopi Nusantara...');

  const hashed = await bcrypt.hash(DEMO_PASSWORD, 10);

  const users = [];
  for (const u of USERS) {
    users.push(
      await prisma.user.upsert({
        where: { email: u.email },
        update: {},
        create: { ...u, password: hashed },
      })
    );
  }

  const regionIds = {};
  for (const r of REGIONS) {
    const region = await prisma.region.upsert({ where: { name: r.name }, update: {}, create: r });
    regionIds[r.name] = region.id;
  }

  // Bersihkan bean lama supaya seeder aman dijalankan berulang (idempotent).
  await prisma.coffeeBean.deleteMany();
  await prisma.coffeeBean.createMany({
    data: BEANS.map(([name, price, region, roastLevel, flavorNotes, owner]) => ({
      name,
      price,
      roastLevel,
      flavorNotes,
      regionId: regionIds[region],
      userId: users[owner].id,
    })),
  });

  console.log(`✅ ${users.length} user, ${REGIONS.length} region, ${BEANS.length} biji kopi`);
  console.log(`🔑 Akun demo -> email: ${USERS[0].email} | password: ${DEMO_PASSWORD}`);
  console.log(`🔑 Akun kedua -> email: ${USERS[1].email} | password: ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error('❌ Seeding gagal:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
