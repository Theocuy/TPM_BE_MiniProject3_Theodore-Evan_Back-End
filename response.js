// Format respons sukses yang seragam:
// { success: true, message, data?, meta? }
const send = (res, status, message, data, meta) => {
  const body = { success: true, message };
  if (data !== undefined) body.data = data;
  if (meta !== undefined) body.meta = meta;
  return res.status(status).json(body);
};

const ok = (res, message, data, meta) => send(res, 200, message, data, meta);
const created = (res, message, data) => send(res, 201, message, data);

module.exports = { ok, created };
