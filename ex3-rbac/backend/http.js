import mongoose from 'mongoose';

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function fail(status, code, message, details) {
  throw new ApiError(status, code, message, details);
}

export const issue = (field, message, code = 'INVALID_VALUE') => ({ field, issue: code, message });
export const isId = value => typeof value === 'string' && mongoose.isObjectIdOrHexString(value);
export const activeRecords = { $ne: 'deleted' };
export const plainObject = value => value && typeof value === 'object' && !Array.isArray(value);
export const textMatches = (value, pattern) => typeof value === 'string' && pattern.test(value);
export const pageMeta = (page, limit, totalItems) => ({ page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) });

export function input(body, allowed) {
  if (!plainObject(body)) fail(400, 'VALIDATION_ERROR', 'Body phải là một đối tượng JSON.');
  const unexpected = Object.keys(body).filter(key => !allowed.includes(key));
  if (unexpected.length) {
    fail(400, 'VALIDATION_ERROR', 'Có trường không được phép.', unexpected.map(key => issue(key, 'Trường không được phép.', 'FIELD_NOT_ALLOWED')));
  }
  return Object.fromEntries(Object.entries(body).map(([key, value]) =>
    [key, typeof value === 'string' && key !== 'password' ? value.trim() : value]));
}

export function validate(details) {
  if (details.length) fail(400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.', details);
}

export function listing(query, sortable, defaultSort, filters = {}) {
  const { q, page = '1', limit = '10', sort = defaultSort } = query;
  const details = Object.keys(query)
    .filter(field => !['q', 'page', 'limit', 'sort', ...Object.keys(filters)].includes(field))
    .map(field => issue(field, 'Tham số không được hỗ trợ.'));
  const pageNumber = Number(page);
  const size = Number(limit);
  if (!textMatches(page, /^\d+$/) || !Number.isSafeInteger(pageNumber) || pageNumber < 1) details.push(issue('page', 'Trang phải là số nguyên dương.'));
  if (!textMatches(limit, /^\d+$/) || size < 1 || size > 100) details.push(issue('limit', 'Số dòng phải từ 1 đến 100.'));
  if (!Number.isSafeInteger((pageNumber - 1) * size)) details.push(issue('page', 'Số trang vượt giới hạn.'));
  const order = typeof sort === 'string' ? sort.replace(/^-/, '') : '';
  if (!sortable.includes(order)) details.push(issue('sort', 'Cột sắp xếp không hợp lệ.'));
  if (q !== undefined && (typeof q !== 'string' || q.trim().length < 2 || q.length > 200)) details.push(issue('q', 'Từ khóa dài từ 2 đến 200 ký tự.'));
  for (const [key, valid] of Object.entries(filters)) {
    if (query[key] !== undefined && !valid(query[key])) details.push(issue(key, 'Bộ lọc không hợp lệ.'));
  }
  if (details.length) fail(400, 'INVALID_QUERY_PARAMETER', 'Tham số truy vấn không hợp lệ.', details);
  const escaped = q?.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return {
    page: pageNumber, limit: size, skip: (pageNumber - 1) * size,
    sort: { [order]: sort.startsWith('-') ? -1 : 1, _id: 1 },
    search: escaped ? { $regex: escaped, $options: 'i' } : null,
  };
}

export function roleSummary(role) {
  return { id: String(role._id), code: role.code, name: role.name };
}

export function userView(user) {
  const { email, fullName, status, lastLoginAt, createdAt, updatedAt } = user;
  return {
    id: String(user._id), email, fullName, phone: user.phone ?? null, status,
    roles: user.roles.map(roleSummary), lastLoginAt: lastLoginAt ?? null, createdAt, updatedAt,
  };
}

export function roleView(role, userCount) {
  const { description, isSystem, permissions, createdAt, updatedAt } = role;
  return { ...roleSummary(role), description, isSystem, permissions, userCount, createdAt, updatedAt };
}

export function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.type === 'entity.parse.failed') error = new ApiError(400, 'MALFORMED_JSON', 'JSON không đúng cú pháp.');
  if (error.type === 'entity.too.large') error = new ApiError(400, 'VALIDATION_ERROR', 'Body vượt giới hạn 64 KB.');
  if (['charset.unsupported', 'encoding.unsupported'].includes(error.type)) {
    error = new ApiError(400, 'VALIDATION_ERROR', 'Định dạng mã hóa của body không được hỗ trợ.');
  }
  if (error.name === 'ValidationError' && error.errors) {
    error = new ApiError(400, 'VALIDATION_ERROR', 'Dữ liệu đầu vào không hợp lệ.',
      Object.values(error.errors).map(field => issue(field.path, 'Giá trị không hợp lệ.')));
  }
  if (error.code === 11000) {
    error = error.keyPattern?.email
      ? new ApiError(409, 'EMAIL_ALREADY_EXISTS', 'Email đã tồn tại.')
      : new ApiError(409, 'ROLE_CODE_EXISTS', 'Mã vai trò đã tồn tại.');
  }
  if (!(error instanceof ApiError)) {
    console.error('API error', error.name, error.code);
    error = new ApiError(500, 'INTERNAL_ERROR', 'Máy chủ gặp lỗi.');
  }
  const { status, code, message, details } = error;
  return res.status(status).json({ error: { code, message, ...(details && { details }) } });
}
