require('dotenv').config(); // harus paling atas: config lain membaca process.env saat di-require

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const authRoutes = require('./routes/authRoutes');
const itemRoutes = require('./routes/itemRoutes');
const { listRegions } = require('./controllers/itemController');
const { apiLimiter } = require('./middlewares/rateLimiter');
const { notFound, errorHandler } = require('./middlewares/errorHandler');
const { UPLOAD_DIR } = require('./utils/fileCleanup');

const app = express();

// Header keamanan standar. cross-origin diizinkan agar frontend Week 1 (Live Server,
// origin berbeda) bisa menampilkan gambar dari /uploads.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Gambar yang diunggah bisa diakses lewat  http://localhost:3000/uploads/<nama-file>
app.use('/uploads', express.static(UPLOAD_DIR, { index: false, maxAge: '7d' }));

app.get('/', (req, res) => {
  res.json({
    name: 'Kopi Nusantara API',
    version: '3.0.0',
    status: 'running',
    endpoints: {
      auth: ['POST /api/auth/register', 'POST /api/auth/login', 'GET /api/auth/me'],
      beans: [
        'GET /api/beans',
        'GET /api/beans/mine',
        'GET /api/beans/stats/summary',
        'GET /api/beans/:id',
        'POST /api/beans',
        'PUT /api/beans/:id',
        'DELETE /api/beans/:id',
      ],
      regions: ['GET /api/regions'],
    },
  });
});

app.get('/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

app.use('/api', apiLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/beans', itemRoutes);
app.get('/api/regions', listRegions);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
