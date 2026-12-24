const multer = require('multer');
const crypto = require('crypto');
const AppError = require('../utils/AppError');
const { UPLOAD_DIR } = require('../utils/fileCleanup');

// Hanya format gambar umum. Key = mimetype, value = ekstensi yang KITA tentukan
// sendiri (bukan dari nama file asli milik user, yang bisa dipalsukan).
const ALLOWED_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MAX_MB = Number(process.env.MAX_FILE_SIZE_MB) || 2;

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    // Contoh hasil: bean-1766117520000-9f2c1a7b3d4e.jpg
    // Waktu + angka acak => unik, tidak menimpa file lain.
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    cb(null, `bean-${unique}${ALLOWED_MIME[file.mimetype]}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME[file.mimetype]) return cb(null, true);
  cb(
    new AppError(
      'Format file tidak didukung. Gunakan JPG, PNG, atau WEBP.',
      415,
      'INVALID_FILE_TYPE'
    )
  );
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 1 },
});

module.exports = { upload, MAX_MB };
