const nodemailer = require('nodemailer');

let transporter = null;

// Transporter dibuat sekali saja (lazy), dan hanya kalau kredensial Mailtrap lengkap.
// Timeout dipasang supaya Mailtrap yang lambat tidak menggantung proses.
const getTransporter = () => {
  if (transporter) return transporter;

  const { MAILTRAP_HOST, MAILTRAP_PORT, MAILTRAP_USER, MAILTRAP_PASS } = process.env;
  if (!MAILTRAP_HOST || !MAILTRAP_USER || !MAILTRAP_PASS) return null;

  transporter = nodemailer.createTransport({
    host: MAILTRAP_HOST,
    port: Number(MAILTRAP_PORT) || 2525,
    auth: { user: MAILTRAP_USER, pass: MAILTRAP_PASS },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
  });
  return transporter;
};

const escapeHtml = (str) =>
  String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const welcomeHtml = (name) => `
<div style="font-family:Georgia,'Times New Roman',serif;background:#f5efe6;padding:32px;">
  <div style="max-width:520px;margin:0 auto;background:#fffaf3;border:1px solid #e3d5c1;border-radius:14px;overflow:hidden;">
    <div style="background:#3b2417;color:#f5efe6;padding:28px 32px;">
      <div style="font-size:12px;letter-spacing:3px;text-transform:uppercase;color:#d9a566;">Kopi Nusantara</div>
      <h1 style="margin:8px 0 0;font-size:26px;font-weight:normal;">Selamat datang, ${escapeHtml(name)}!</h1>
    </div>
    <div style="padding:28px 32px;color:#3b2417;line-height:1.7;font-size:15px;">
      <p>Akunmu sudah aktif. Mulai sekarang kamu bisa mencatat biji kopi dari seluruh penjuru Nusantara, dari Gayo yang hangat sampai Kintamani yang segar.</p>
      <p style="margin:24px 0 8px;font-weight:bold;">Yang bisa kamu lakukan:</p>
      <ul style="padding-left:20px;margin:0;">
        <li>Menambahkan biji kopi beserta foto dan catatan rasa</li>
        <li>Mengubah atau menghapus koleksi milikmu sendiri</li>
        <li>Menjelajahi katalog kopi dari pengguna lain</li>
      </ul>
      <p style="margin-top:24px;color:#8a6a4f;font-size:13px;">Salam seduh,<br/>Tim Kopi Nusantara</p>
    </div>
  </div>
</div>`;

// Mengembalikan true/false dan TIDAK PERNAH melempar error.
// Ini jaminan untuk syarat "aplikasi tidak boleh crash kalau email gagal terkirim".
const sendWelcomeEmail = async ({ name, email }) => {
  try {
    const mailer = getTransporter();
    if (!mailer) {
      console.warn('[mailer] Kredensial Mailtrap belum diisi di .env, welcome email dilewati.');
      return false;
    }

    const info = await mailer.sendMail({
      from: process.env.MAIL_FROM || '"Kopi Nusantara" <no-reply@kopinusantara.test>',
      to: email,
      subject: 'Selamat datang di Kopi Nusantara ☕',
      text: `Halo ${name}, akunmu di Kopi Nusantara sudah aktif. Selamat mencatat biji kopi favoritmu!`,
      html: welcomeHtml(name),
    });

    console.log(`[mailer] Welcome email terkirim ke ${email} (id: ${info.messageId})`);
    return true;
  } catch (err) {
    console.error(`[mailer] Gagal mengirim welcome email ke ${email}: ${err.message}`);
    return false;
  }
};

module.exports = { sendWelcomeEmail };
