const jwt = require('jsonwebtoken');
const prisma = require('../utils/prismaClient');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// Memvalidasi header:  Authorization: Bearer <token>
// Tiga kondisi gagal dibedakan lewat field "code", semuanya HTTP 401:
//   TOKEN_MISSING / TOKEN_MALFORMED -> header tidak ada atau formatnya salah
//   TOKEN_INVALID                   -> token rusak, salah tanda tangan, atau user sudah tidak ada
//   TOKEN_EXPIRED                   -> token valid tapi masa berlakunya habis
const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;

  if (!header) {
    throw new AppError(
      'Token tidak ditemukan. Sertakan header "Authorization: Bearer <token>".',
      401,
      'TOKEN_MISSING'
    );
  }

  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new AppError('Format header salah. Gunakan "Authorization: Bearer <token>".', 401, 'TOKEN_MALFORMED');
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Token sudah kedaluwarsa. Silakan login ulang.', 401, 'TOKEN_EXPIRED');
    }
    throw new AppError('Token tidak valid.', 401, 'TOKEN_INVALID');
  }

  // Pastikan pemilik token masih ada (misal akun sudah dihapus setelah token dibuat).
  const user = await prisma.user.findUnique({
    where: { id: payload.id },
    select: { id: true, name: true, email: true },
  });
  if (!user) {
    throw new AppError('Pengguna pemilik token ini sudah tidak ada.', 401, 'TOKEN_INVALID');
  }

  req.user = user;
  next();
});

module.exports = { authenticate };
