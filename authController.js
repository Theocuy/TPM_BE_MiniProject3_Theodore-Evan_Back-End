const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../utils/prismaClient');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { ok, created } = require('../utils/response');
const { sendWelcomeEmail } = require('../config/mailer');

const SALT_ROUNDS = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Hash palsu untuk menyamakan waktu respons saat email tidak ditemukan.
// Tanpa ini, penyerang bisa menebak email mana yang terdaftar dari kecepatan respons.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', SALT_ROUNDS);

const signToken = (user) =>
  jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });

// POST /api/auth/register
const register = asyncHandler(async (req, res) => {
  const name = String(req.body.name ?? '').trim();
  const email = String(req.body.email ?? '').trim().toLowerCase();
  const password = String(req.body.password ?? '');

  const errors = [];
  if (name.length < 2 || name.length > 100) errors.push('name harus 2-100 karakter');
  if (!EMAIL_REGEX.test(email) || email.length > 150) errors.push('email tidak valid');
  if (password.length < 8 || password.length > 72) {
    // 72 = batas byte bcrypt; lebih dari itu dipotong diam-diam
    errors.push('password harus 8-72 karakter');
  }
  if (errors.length) throw new AppError('Validasi gagal.', 400, 'VALIDATION_ERROR', errors);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new AppError('Email sudah terdaftar.', 409, 'EMAIL_TAKEN');

  const hashed = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await prisma.user.create({
    data: { name, email, password: hashed },
    select: { id: true, name: true, email: true, createdAt: true },
  });

  // Welcome email sengaja TIDAK di-await: respons registrasi tidak menunggu Mailtrap,
  // dan kalau Mailtrap error, user tetap sukses terdaftar (sendWelcomeEmail tidak pernah throw).
  sendWelcomeEmail(user);

  return created(res, 'Registrasi berhasil. Selamat datang di Kopi Nusantara!', user);
});

// POST /api/auth/login
const login = asyncHandler(async (req, res) => {
  const email = String(req.body.email ?? '').trim().toLowerCase();
  const password = String(req.body.password ?? '');

  if (!email || !password) {
    throw new AppError('Email dan password wajib diisi.', 400, 'VALIDATION_ERROR');
  }

  const user = await prisma.user.findUnique({ where: { email } });
  const match = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);

  // Pesan sengaja dibuat sama untuk "email salah" dan "password salah".
  if (!user || !match) {
    throw new AppError('Email atau password salah.', 401, 'INVALID_CREDENTIALS');
  }

  return ok(res, 'Login berhasil.', {
    token: signToken(user),
    tokenType: 'Bearer',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
    user: { id: user.id, name: user.name, email: user.email },
  });
});

// GET /api/auth/me  (route terproteksi paling sederhana untuk mengetes token)
const me = asyncHandler(async (req, res) => {
  const beanCount = await prisma.coffeeBean.count({ where: { userId: req.user.id } });
  return ok(res, 'Profil berhasil diambil.', { ...req.user, beanCount });
});

module.exports = { register, login, me };
