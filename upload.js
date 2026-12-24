const fs = require('fs');
const multer = require('multer');
const { upload, MAX_MB } = require('../config/multer');
const AppError = require('../utils/AppError');
const { safeUnlink } = require('../utils/fileCleanup');

const singleImage = upload.single('image');

// Cek "tanda tangan" (magic bytes) di awal file.
// Mimetype dari client bisa dipalsukan (rename virus.exe jadi foto.jpg),
// tapi isi file asli tidak bisa berbohong.
const detectImageType = (buf) => {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (
    buf.length >= 8 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'png';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
};

const readHeader = async (filePath) => {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(12);
    await handle.read(buf, 0, 12, 0);
    return buf;
  } finally {
    await handle.close();
  }
};

// Middleware upload: field form-data harus bernama "image".
const uploadImage = (req, res, next) => {
  singleImage(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new AppError(`Ukuran gambar maksimal ${MAX_MB} MB.`, 413, 'FILE_TOO_LARGE'));
        }
        if (err.code === 'LIMIT_UNEXPECTED_FILE') {
          return next(new AppError('Nama field file harus "image" dan hanya boleh 1 file.', 400, 'UNEXPECTED_FILE_FIELD'));
        }
        return next(new AppError(`Upload gagal: ${err.message}`, 400, 'UPLOAD_ERROR'));
      }
      return next(err);
    }

    if (!req.file) return next(); // upload bersifat opsional

    try {
      const header = await readHeader(req.file.path);
      if (!detectImageType(header)) {
        await safeUnlink(req.file.filename);
        req.file = undefined;
        return next(new AppError('Isi file bukan gambar yang valid.', 415, 'INVALID_FILE_CONTENT'));
      }
      return next();
    } catch (e) {
      await safeUnlink(req.file && req.file.filename);
      return next(e);
    }
  });
};

module.exports = uploadImage;
