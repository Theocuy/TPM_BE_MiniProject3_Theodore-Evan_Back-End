const AppError = require('../utils/AppError');
const { safeUnlink } = require('../utils/fileCleanup');

// Dipasang setelah semua route: menangkap request ke URL yang tidak ada.
const notFound = (req, res, next) => {
  next(new AppError(`Route ${req.method} ${req.originalUrl} tidak ditemukan.`, 404, 'ROUTE_NOT_FOUND'));
};

// Satu pintu untuk SEMUA error, jadi format responsnya selalu sama:
// { success:false, code, message, errors? }
// eslint-disable-next-line no-unused-vars
const errorHandler = async (err, req, res, next) => {
  // Jaring pengaman terakhir: kalau ada file yang baru diunggah tapi request berakhir
  // error, hapus file itu supaya tidak jadi sampah di server.
  if (req.file) await safeUnlink(req.file.filename);

  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Terjadi kesalahan pada server.';
  let errors;

  if (err instanceof AppError) {
    status = err.statusCode;
    code = err.code;
    message = err.message;
    errors = err.details;
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Body request bukan JSON yang valid.';
  } else if (err.code === 'P2002') {
    status = 409;
    code = 'DUPLICATE';
    message = 'Data dengan nilai tersebut sudah ada.';
  } else if (err.code === 'P2025') {
    status = 404;
    code = 'NOT_FOUND';
    message = 'Data tidak ditemukan.';
  } else if (err.code === 'P2003') {
    status = 400;
    code = 'INVALID_REFERENCE';
    message = 'Data terkait (relasi) tidak valid.';
  } else if (err.name === 'PrismaClientInitializationError') {
    status = 503;
    code = 'DATABASE_UNAVAILABLE';
    message = 'Database tidak dapat dihubungi.';
  } else {
    console.error('[error]', err);
    if (process.env.NODE_ENV !== 'production') message = err.message || message;
  }

  const body = { success: false, code, message };
  if (errors) body.errors = errors;
  res.status(status).json(body);
};

module.exports = { notFound, errorHandler };
