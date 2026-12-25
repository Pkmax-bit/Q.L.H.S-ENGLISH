const parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit) || 20));
  const offset = (page - 1) * limit;
  const sortBy = query.sortBy || 'created_at';
  const sortOrder = (query.sortOrder || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  // Dấu , ( ) " là cú pháp của .or() bên PostgREST, để nguyên thì tìm kiếm báo lỗi; _ khớp một ký tự bất kỳ
  const search = String(query.search || '').replace(/[,()"\\]/g, '_');

  return { page, limit, offset, sortBy, sortOrder, search };
};

const buildPaginationResponse = (total, page, limit) => {
  const totalPages = Math.ceil(total / limit);
  return {
    total,
    page,
    limit,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
};

module.exports = { parsePagination, buildPaginationResponse };
