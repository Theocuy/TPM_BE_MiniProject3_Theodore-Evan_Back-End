const express = require('express');
const {
  listBeans,
  listMyBeans,
  getBean,
  getStats,
  createBean,
  updateBean,
  deleteBean,
} = require('../controllers/itemController');
const { authenticate } = require('../middlewares/authMiddleware');
const uploadImage = require('../middlewares/upload');

const router = express.Router();

// ---- Publik (tanpa token) ----
router.get('/', listBeans);
router.get('/stats/summary', getStats);

// ---- Terproteksi ----
// PENTING: route statis ('/mine') harus di atas '/:id', kalau tidak "mine" dibaca sebagai id.
router.get('/mine', authenticate, listMyBeans);

router.get('/:id', getBean);

// authenticate SELALU sebelum uploadImage: request tanpa token ditolak
// sebelum Multer sempat menulis file apa pun ke disk.
router.post('/', authenticate, uploadImage, createBean);
router.put('/:id', authenticate, uploadImage, updateBean);
router.patch('/:id', authenticate, uploadImage, updateBean);
router.delete('/:id', authenticate, deleteBean);

module.exports = router;
