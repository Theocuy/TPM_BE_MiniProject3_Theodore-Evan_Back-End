const prisma = require('../utils/prismaClient');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { ok, created } = require('../utils/response');
const { safeUnlink } = require('../utils/fileCleanup');

const ROAST_LEVELS = ['LIGHT', 'MEDIUM', 'DARK'];

// Relasi yang ikut diambil. Untuk user HANYA id & name (password tidak boleh bocor).
const INCLUDE = {
  region: { select: { id: true, name: true, island: true } },
  user: { select: { id: true, name: true } },
};

const SORTS = {
  newest: { createdAt: 'desc' },
  oldest: { createdAt: 'asc' },
  price_asc: { price: 'asc' },
  price_desc: { price: 'desc' },
  name_asc: { name: 'asc' },
};

// Database hanya menyimpan nama file; URL lengkap dibentuk saat respons dikirim.
const toDTO = (bean) => {
  const base = process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
  return { ...bean, imageUrl: bean.image ? `${base}/uploads/${bean.image}` : null };
};

const parseId = (raw) => {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new AppError('ID harus berupa angka positif.', 400, 'INVALID_ID');
  return id;
};

// Validasi input. Pada multipart/form-data semua field datang sebagai string,
// jadi angka dikonversi dulu. partial=true dipakai untuk update (field boleh sebagian).
const parseBeanInput = (body, { partial = false } = {}) => {
  const errors = [];
  const data = {};

  if (!partial || body.name !== undefined) {
    const name = String(body.name ?? '').trim();
    if (name.length < 3 || name.length > 100) errors.push('name harus 3-100 karakter');
    else data.name = name;
  }

  if (!partial || body.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isInteger(price) || price <= 0 || price > 100000000) {
      errors.push('price harus bilangan bulat positif (Rupiah)');
    } else data.price = price;
  }

  if (!partial || body.regionId !== undefined) {
    const regionId = Number(body.regionId);
    if (!Number.isInteger(regionId) || regionId <= 0) errors.push('regionId harus berupa angka');
    else data.regionId = regionId;
  }

  if (body.roastLevel !== undefined && body.roastLevel !== '') {
    const roast = String(body.roastLevel).toUpperCase();
    if (!ROAST_LEVELS.includes(roast)) errors.push(`roastLevel harus salah satu dari: ${ROAST_LEVELS.join(', ')}`);
    else data.roastLevel = roast;
  }

  if (body.flavorNotes !== undefined) {
    const notes = String(body.flavorNotes).trim();
    if (notes.length > 255) errors.push('flavorNotes maksimal 255 karakter');
    else data.flavorNotes = notes || null;
  }

  if (body.description !== undefined) {
    const desc = String(body.description).trim();
    if (desc.length > 2000) errors.push('description maksimal 2000 karakter');
    else data.description = desc || null;
  }

  if (errors.length) throw new AppError('Validasi gagal.', 400, 'VALIDATION_ERROR', errors);
  return data;
};

const assertRegionExists = async (regionId) => {
  const region = await prisma.region.findUnique({ where: { id: regionId } });
  if (!region) throw new AppError(`Region dengan id ${regionId} tidak ditemukan.`, 400, 'REGION_NOT_FOUND');
};

const findBeanOr404 = async (id) => {
  const bean = await prisma.coffeeBean.findUnique({ where: { id }, include: INCLUDE });
  if (!bean) throw new AppError('Biji kopi tidak ditemukan.', 404, 'BEAN_NOT_FOUND');
  return bean;
};

// OWNERSHIP: hanya pemilik yang boleh mengubah/menghapus. Selain itu -> 403.
const assertOwner = (bean, user, action) => {
  if (bean.userId !== user.id) {
    throw new AppError(
      `Kamu tidak berhak ${action} data milik pengguna lain.`,
      403,
      'FORBIDDEN_NOT_OWNER'
    );
  }
};

// ---------- READ ----------

const buildList = (onlyMine) =>
  asyncHandler(async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const { search, regionId, roastLevel, minPrice, maxPrice, sort } = req.query;

    const where = {};
    if (onlyMine) where.userId = req.user.id;
    if (search) {
      where.OR = [{ name: { contains: String(search) } }, { flavorNotes: { contains: String(search) } }];
    }
    if (regionId) where.regionId = parseId(regionId);
    if (roastLevel) {
      const roast = String(roastLevel).toUpperCase();
      if (!ROAST_LEVELS.includes(roast)) throw new AppError('roastLevel tidak valid.', 400, 'VALIDATION_ERROR');
      where.roastLevel = roast;
    }
    if (minPrice || maxPrice) {
      where.price = {};
      if (minPrice) where.price.gte = Number(minPrice) || 0;
      if (maxPrice) where.price.lte = Number(maxPrice) || 0;
    }

    const [total, beans] = await prisma.$transaction([
      prisma.coffeeBean.count({ where }),
      prisma.coffeeBean.findMany({
        where,
        include: INCLUDE,
        orderBy: SORTS[sort] || SORTS.newest,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return ok(res, onlyMine ? 'Koleksi milikmu berhasil diambil.' : 'Daftar biji kopi berhasil diambil.', beans.map(toDTO), {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  });

const listBeans = buildList(false);
const listMyBeans = buildList(true);

const getBean = asyncHandler(async (req, res) => {
  const bean = await findBeanOr404(parseId(req.params.id));
  return ok(res, 'Detail biji kopi berhasil diambil.', toDTO(bean));
});

const listRegions = asyncHandler(async (req, res) => {
  const regions = await prisma.region.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { beans: true } } },
  });
  return ok(res, 'Daftar region berhasil diambil.', regions);
});

// Ringkasan koleksi: jumlah & rata-rata harga per region, serta sebaran tingkat sangrai.
const getStats = asyncHandler(async (req, res) => {
  const [total, byRegion, byRoast, regions] = await Promise.all([
    prisma.coffeeBean.count(),
    prisma.coffeeBean.groupBy({ by: ['regionId'], _count: { _all: true }, _avg: { price: true } }),
    prisma.coffeeBean.groupBy({ by: ['roastLevel'], _count: { _all: true } }),
    prisma.region.findMany({ select: { id: true, name: true } }),
  ]);

  const regionName = Object.fromEntries(regions.map((r) => [r.id, r.name]));

  return ok(res, 'Ringkasan koleksi berhasil diambil.', {
    totalBeans: total,
    perRegion: byRegion
      .map((r) => ({
        region: regionName[r.regionId],
        count: r._count._all,
        averagePrice: Math.round(r._avg.price || 0),
      }))
      .sort((a, b) => b.count - a.count),
    perRoastLevel: Object.fromEntries(byRoast.map((r) => [r.roastLevel, r._count._all])),
  });
});

// ---------- CREATE ----------

const createBean = asyncHandler(async (req, res) => {
  // File SUDAH tersimpan di disk oleh Multer sebelum controller ini jalan.
  // Karena itu setiap jalur gagal di bawah wajib menghapusnya (siklus file no. 3).
  const newImage = req.file ? req.file.filename : null;

  try {
    const data = parseBeanInput(req.body);
    await assertRegionExists(data.regionId);

    const bean = await prisma.coffeeBean.create({
      data: { ...data, image: newImage, userId: req.user.id },
      include: INCLUDE,
    });

    return created(res, 'Biji kopi berhasil ditambahkan.', toDTO(bean));
  } catch (err) {
    await safeUnlink(newImage);
    throw err;
  }
});

// ---------- UPDATE ----------

const updateBean = asyncHandler(async (req, res) => {
  const newImage = req.file ? req.file.filename : null;
  let committed = false; // true = database sudah berhasil berubah

  try {
    const id = parseId(req.params.id);
    const existing = await findBeanOr404(id);
    assertOwner(existing, req.user, 'mengubah'); // gagal di sini -> file baru ikut dibuang

    const data = parseBeanInput(req.body, { partial: true });
    if (data.regionId) await assertRegionExists(data.regionId);

    const removeImage = String(req.body.removeImage).toLowerCase() === 'true';
    if (newImage) data.image = newImage;
    else if (removeImage) data.image = null;

    if (Object.keys(data).length === 0) {
      throw new AppError('Tidak ada data yang diubah.', 400, 'EMPTY_UPDATE');
    }

    const updated = await prisma.coffeeBean.update({ where: { id }, data, include: INCLUDE });
    committed = true;

    // Siklus file no. 2: gambar lama dibersihkan SETELAH database sukses,
    // supaya kalau update gagal, gambar lama tetap aman.
    if ((newImage || removeImage) && existing.image) await safeUnlink(existing.image);

    return ok(res, 'Biji kopi berhasil diperbarui.', toDTO(updated));
  } catch (err) {
    if (!committed) await safeUnlink(newImage);
    throw err;
  }
});

// ---------- DELETE ----------

const deleteBean = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const existing = await findBeanOr404(id);
  assertOwner(existing, req.user, 'menghapus');

  await prisma.coffeeBean.delete({ where: { id } });
  await safeUnlink(existing.image); // hapus file fisik hanya setelah record terhapus

  return ok(res, 'Biji kopi berhasil dihapus.', { id });
});

module.exports = {
  listBeans,
  listMyBeans,
  getBean,
  listRegions,
  getStats,
  createBean,
  updateBean,
  deleteBean,
};
