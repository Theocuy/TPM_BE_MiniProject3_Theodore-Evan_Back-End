// Error "yang kita sengaja lempar" (400, 401, 403, 404, dst).
// errorHandler.js membedakannya dari bug tak terduga (500).
class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

module.exports = AppError;
