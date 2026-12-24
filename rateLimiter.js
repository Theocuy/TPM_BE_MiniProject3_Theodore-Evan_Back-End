const rateLimit = require('express-rate-limit');

const WINDOW_15_MIN = 15 * 60 * 1000;
const AUTH_MAX = Number(process.env.AUTH_RATE_LIMIT_MAX) || 10;

const buildLimiter = (options, message) =>
  rateLimit({
    standardHeaders: true, // kirim header RateLimit-* standar
    legacyHeaders: false,
    handler: (req, res) =>
      res.status(429).json({ success: false, code: 'RATE_LIMITED', message }),
    ...options,
  });

// LOGIN: yang dihitung hanya percobaan GAGAL (skipSuccessfulRequests).
// User asli yang salah ketik password beberapa kali tidak terkunci selamanya,
// tapi penebak password otomatis (brute-force) akan terblokir.
const loginLimiter = buildLimiter(
  { windowMs: WINDOW_15_MIN, max: AUTH_MAX, skipSuccessfulRequests: true },
  'Terlalu banyak percobaan login yang gagal. Coba lagi dalam 15 menit.'
);

// REGISTER: semua request dihitung, supaya tidak bisa dipakai membuat akun massal.
const registerLimiter = buildLimiter(
  { windowMs: WINDOW_15_MIN, max: AUTH_MAX },
  'Terlalu banyak percobaan registrasi dari alamat ini. Coba lagi dalam 15 menit.'
);

// Pengaman umum untuk seluruh /api (jauh lebih longgar).
const apiLimiter = buildLimiter(
  { windowMs: 60 * 1000, max: 120 },
  'Terlalu banyak request. Pelan-pelan dulu, ya.'
);

module.exports = { loginLimiter, registerLimiter, apiLimiter };
