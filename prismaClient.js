const { PrismaClient } = require('@prisma/client');

// Satu instance saja untuk seluruh aplikasi, supaya koneksi database tidak menumpuk.
const prisma = new PrismaClient();

module.exports = prisma;
