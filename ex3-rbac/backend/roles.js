import express from 'express';
import { Permission, Role, User, roleCodePattern } from './models.js';
import { activeRecords, fail, input, issue, listing, pageMeta, roleView, textMatches, validate } from './http.js';
import { authenticate, checkPermission, requirePermission } from './auth.js';
import { findRole, requireSubset, serializeWrite } from './rbac.js';

export const roles = express.Router();
export const permissions = express.Router();
roles.use(authenticate);
permissions.use(authenticate);

function validateFields(fields) {
  const errors = [];
  if ('code' in fields && !textMatches(fields.code, roleCodePattern)) errors.push(issue('code', 'Mã phải có từ 3 đến 50 ký tự thường, số hoặc dấu gạch ngang, bắt đầu bằng chữ.'));
  if ('name' in fields && !textMatches(fields.name, /^[\s\S]{2,100}$/)) errors.push(issue('name', 'Tên phải dài từ 2 đến 100 ký tự.'));
  if ('description' in fields && typeof fields.description !== 'string') errors.push(issue('description', 'Mô tả phải là chuỗi.'));
  validate(errors);
}

async function validatePermissions(values) {
  if (!Array.isArray(values) || values.some(value => typeof value !== 'string')) {
    validate([issue('permissions', 'Quyền phải là danh sách mã.')]);
  }
  const codes = [...new Set(values)].sort();
  const count = await Permission.countDocuments({ code: { $in: codes } });
  if (count !== codes.length) fail(400, 'PERMISSION_NOT_FOUND', 'Danh sách có mã quyền không tồn tại.');
  return codes;
}

async function usage(role) {
  return User.countDocuments({ status: activeRecords, roles: role._id });
}

function protectSystem(role) {
  if (role.isSystem) fail(409, 'SYSTEM_ROLE_PROTECTED', 'Vai trò hệ thống được bảo vệ.');
}

function write(permission, action) {
  return async (req, res) => {
    await serializeWrite(async () => {
      const actor = await req.verifyActor();
      checkPermission(actor, permission);
      await action(req, res, actor);
    });
  };
}

roles.get('/', requirePermission('roles:read'), async (req, res) => {
  const { page, limit, skip, sort, search } = listing(req.query, ['name', 'code', 'createdAt'], 'name');
  const filter = search ? { $or: [{ name: search }, { code: search }] } : {};
  const [data, total] = await Promise.all([
    Role.find(filter).sort(sort).skip(skip).limit(limit),
    Role.countDocuments(filter),
  ]);
  const ids = data.map(role => role._id);
  const counts = await User.aggregate([
    { $match: { status: activeRecords, roles: { $in: ids } } },
    { $unwind: '$roles' },
    { $match: { roles: { $in: ids } } },
    { $group: { _id: '$roles', count: { $sum: 1 } } },
  ]);
  const byRole = new Map(counts.map(row => [String(row._id), row.count]));
  res.json({ data: data.map(role => roleView(role, byRole.get(role.id) ?? 0)), meta: pageMeta(page, limit, total) });
});

roles.post('/', requirePermission('roles:create'), write('roles:create', async (req, res, actor) => {
  const { permissions: requested = [], ...fields } = input(req.body, ['code', 'name', 'description', 'permissions']);
  validateFields({ code: fields.code, name: fields.name, ...fields });
  const codes = await validatePermissions(requested);
  requireSubset(actor, codes);
  const role = await Role.create({ ...fields, permissions: codes });
  res.location('/api/v1/roles/' + role.id).status(201).json(roleView(role, 0));
}));

roles.get('/:roleId', requirePermission('roles:read'), async (req, res) => {
  const role = await findRole(req.params.roleId);
  res.json(roleView(role, await usage(role)));
});

roles.patch('/:roleId', requirePermission('roles:update'), write('roles:update', async (req, res) => {
  const role = await findRole(req.params.roleId);
  const fields = input(req.body, ['name', 'description']);
  validateFields(fields);
  role.set(fields);
  await role.save();
  res.json(roleView(role, await usage(role)));
}));

roles.delete('/:roleId', requirePermission('roles:delete'), write('roles:delete', async (req, res) => {
  const role = await findRole(req.params.roleId);
  protectSystem(role);
  if (await usage(role)) fail(409, 'ROLE_IN_USE', 'Vai trò đang được gán cho người dùng.');
  await role.deleteOne();
  res.sendStatus(204);
}));

async function permissionList(filter, res) {
  const data = await Permission.find(filter).select('code resource action description -_id').sort('resource code');
  res.json({ data, meta: { totalItems: data.length } });
}

roles.get('/:roleId/permissions', requirePermission('roles:read'), async (req, res) => {
  const role = await findRole(req.params.roleId);
  await permissionList({ code: { $in: role.permissions } }, res);
});

roles.put('/:roleId/permissions', requirePermission('roles:update'), write('roles:update', async (req, res, actor) => {
  const role = await findRole(req.params.roleId);
  protectSystem(role);
  const { permissions: requested } = input(req.body, ['permissions']);
  const codes = await validatePermissions(requested);
  const changed = [...codes.filter(code => !role.permissions.includes(code)), ...role.permissions.filter(code => !codes.includes(code))];
  requireSubset(actor, changed);
  role.permissions = codes;
  await role.save();
  res.json(roleView(role, await usage(role)));
}));

permissions.get('/', requirePermission('permissions:read'), async (req, res) => {
  const { resource } = req.query;
  if (Object.keys(req.query).some(key => key !== 'resource') || (resource !== undefined && !['users', 'roles', 'permissions'].includes(resource))) {
    fail(400, 'INVALID_QUERY_PARAMETER', 'Tài nguyên phải là users, roles hoặc permissions.');
  }
  await permissionList(resource ? { resource } : {}, res);
});
