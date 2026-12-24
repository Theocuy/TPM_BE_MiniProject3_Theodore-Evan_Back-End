const fs = require('fs');
const path = require('path');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Hapus file di folder uploads. Aman dipanggil berkali-kali:
// - nama kosong  -> diam saja
// - file sudah tidak ada (ENOENT) -> diam saja
// - path.basename mencegah path traversal ("../../etc/passwd")
const safeUnlink = async (filename) => {
  if (!filename) return;
  try {
    await fs.promises.unlink(path.join(UPLOAD_DIR, path.basename(filename)));
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error(`[cleanup] Gagal menghapus file ${filename}:`, err.message);
    }
  }
};

module.exports = { UPLOAD_DIR, safeUnlink };
