// Express 4 tidak menangkap error dari fungsi async secara otomatis.
// Pembungkus ini meneruskan error ke errorHandler lewat next(err).
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;
