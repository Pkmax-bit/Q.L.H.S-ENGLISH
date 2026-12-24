// Express 5 tự chuyển promise bị reject sang errorHandler nên không cần try/catch.
const courses = require('../services/courses.service');
const orders = require('../services/courseOrders.service');
const response = require('../utils/response');

const listPublished = async (req, res) => response.success(res, await courses.listPublished());
const getPublished = async (req, res) => response.success(res, await courses.getPublished(req.params.slug));
const getPreviewLesson = async (req, res) => response.success(
  res, await courses.getPreviewLesson(req.params.slug, req.params.lessonId),
);

const createOrder = async (req, res) => response.created(
  res, await orders.create(req.params.slug, req.body || {}, req.user), 'Đã tạo đơn',
);
const trackOrder = async (req, res) => response.success(
  res, await orders.track(req.params.code, req.get('X-Order-Token')),
);
const listMyOrders = async (req, res) => response.success(res, await orders.listMine(req.user.id));

const adminList = async (req, res) => response.success(res, await courses.listAll());
const adminGet = async (req, res) => response.success(res, await courses.getById(req.params.id));
const adminCreate = async (req, res) => response.created(
  res, await courses.create(req.body || {}), 'Đã tạo khóa học',
);
const adminUpdate = async (req, res) => response.success(
  res, await courses.update(req.params.id, req.body || {}), 'Đã lưu khóa học',
);
const adminRemove = async (req, res) => {
  await courses.remove(req.params.id);
  return response.success(res, null, 'Đã xóa khóa học');
};

const adminListOrders = async (req, res) => {
  const { data, pagination } = await orders.list(req.query);
  return response.success(res, data, 'Success', 200, pagination);
};
const adminSummary = async (req, res) => response.success(res, await orders.getSummary());
const adminConfirmOrder = async (req, res) => response.success(
  res, await orders.confirm(req.params.id, req.user.id, req.body?.admin_note), 'Đã xác nhận đơn',
);
const adminCancelOrder = async (req, res) => response.success(
  res, await orders.cancel(req.params.id, req.body?.admin_note), 'Đã hủy đơn',
);

module.exports = {
  listPublished, getPublished, getPreviewLesson,
  createOrder, trackOrder, listMyOrders,
  adminList, adminGet, adminCreate, adminUpdate, adminRemove,
  adminListOrders, adminSummary, adminConfirmOrder, adminCancelOrder,
};
