import express from 'express';
import bcrypt from 'bcryptjs';
import { Role, User, emailPattern, passwordPattern, phonePattern } from './models.js';
import { activeRecords, fail, input, isId, issue, listing, pageMeta, roleSummary, textMatches, userView, validate } from './http.js';
import { authenticate, checkPermission, requirePermission } from './auth.js';
import { findRole, findUser, forbidSelf, preserveSuperAdmin, requireSubset, serializeWrite } from './rbac.js';

export const users = express.Router();
users.use(authenticate);

function validateFields(fields) {
  const errors = [];
  if ('email' in fields && !textMatches(fields.email, emailPattern)) errors.push(issue('email', 'Email không đúng định dạng.'));
  if ('fullName' in fields && !textMatches(fields.fullName, /^[\s\S]{2,100}$/)) errors.push(issue('fullName', 'Họ tên phải dài từ 2 đến 100 ký tự.'));
  if ('phone' in fields && fields.phone !== null && !textMatches(fields.phone, phonePattern)) errors.push(issue('phone', 'Số điện thoại phải theo định dạng E.164.'));
  if ('status' in fields && !['active', 'locked'].includes(fields.status)) errors.push(issue('status', 'Trạng thái phải là active hoặc locked.'));
  return errors;
}

function normalize(fields) {
  if (typeof fields.email === 'string') fields.email = fields.email.toLowerCase();
  if (fields.phone === '') fields.phone = null;
  return fields;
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

users.get('/', requirePermission('users:read'), async (req, res) => {
  const { page, limit, skip, sort, search } = listing(req.query, ['fullName', 'email', 'createdAt', 'lastLoginAt'], '-createdAt', {
    status: value => ['active', 'locked'].includes(value),
    roleId: isId,
  });
  const filter = { status: req.query.status ?? activeRecords };
  if (search) filter.$or = [{ fullName: search }, { email: search }];
  if (req.query.roleId) filter.roles = req.query.roleId;
  const [data, total] = await Promise.all([
    User.find(filter).sort(sort).skip(skip).limit(limit).populate('roles'),
    User.countDocuments(filter),
  ]);
  res.json({ data: data.map(userView), meta: pageMeta(page, limit, total) });
});

users.post('/', requirePermission('users:create'), async (req, res, next) => {
  const { password, roleIds, ...fields } = normalize(input(req.body, ['email', 'fullName', 'phone', 'password', 'roleIds']));
  const errors = validateFields({ email: fields.email, fullName: fields.fullName, ...fields });
  if (!textMatches(password, passwordPattern) || Buffer.byteLength(password) > 72) {
    errors.push(issue('password', 'Cần 8 ký tự trở lên, chữ hoa, số và ký tự đặc biệt, tối đa 72 byte.', 'WEAK_PASSWORD'));
  }
  if (roleIds !== undefined && (!Array.isArray(roleIds) || !roleIds.every(isId))) errors.push(issue('roleIds', 'Danh sách vai trò phải gồm ID hợp lệ.'));
  validate(errors);
  req.validatedUser = { fields, roleIds, passwordHash: await bcrypt.hash(password, 10) };
  next();
}, write('users:create', async (req, res, actor) => {
  const { fields, roleIds, passwordHash } = req.validatedUser;
  let roles;
  if (roleIds !== undefined) checkPermission(actor, 'roles:assign');
  if (roleIds?.length) {
    const ids = [...new Set(roleIds.map(id => id.toLowerCase()))];
    roles = await Role.find({ _id: { $in: ids } });
    if (roles.length !== ids.length) fail(400, 'ROLE_NOT_FOUND', 'Danh sách có vai trò không tồn tại.');
    requireSubset(actor, roles.flatMap(role => role.permissions));
  } else {
    const member = await Role.findOne({ code: 'member' });
    if (!member) fail(500, 'INTERNAL_ERROR', 'Vai trò mặc định chưa được khởi tạo.');
    roles = [member];
  }
  const user = await User.create({ ...fields, passwordHash, roles: roles.map(role => role._id) });
  await user.populate('roles');
  res.location('/api/v1/users/' + user.id).status(201).json(userView(user));
}));

users.get('/:userId', requirePermission('users:read'), async (req, res) => {
  res.json(userView(await findUser(req.params.userId)));
});

users.patch('/:userId', requirePermission('users:update'), write('users:update', async (req, res, actor) => {
  const user = await findUser(req.params.userId);
  const fields = normalize(input(req.body, ['fullName', 'phone', 'email', 'status']));
  validate(validateFields(fields));
  if (fields.status === 'locked') {
    forbidSelf(actor, user);
    await preserveSuperAdmin(user);
  }
  user.set(fields);
  await user.save();
  res.json(userView(user));
}));

users.delete('/:userId', requirePermission('users:delete'), write('users:delete', async (req, res, actor) => {
  const user = await findUser(req.params.userId);
  forbidSelf(actor, user);
  await preserveSuperAdmin(user);
  user.status = 'deleted';
  await user.save();
  res.sendStatus(204);
}));

users.get('/:userId/roles', requirePermission('users:read'), async (req, res) => {
  const { roles } = await findUser(req.params.userId);
  res.json({ data: roles.map(roleSummary), meta: { totalItems: roles.length } });
});

users.put('/:userId/roles/:roleId', requirePermission('roles:assign'), write('roles:assign', async (req, res, actor) => {
  const user = await findUser(req.params.userId);
  const role = await findRole(req.params.roleId);
  requireSubset(actor, role.permissions);
  await User.updateOne({ _id: user._id }, { $addToSet: { roles: role._id } });
  res.sendStatus(204);
}));

users.delete('/:userId/roles/:roleId', requirePermission('roles:assign'), write('roles:assign', async (req, res, actor) => {
  const user = await findUser(req.params.userId);
  const role = await findRole(req.params.roleId);
  forbidSelf(actor, user);
  requireSubset(actor, role.permissions);
  await preserveSuperAdmin(user, role);
  await User.updateOne({ _id: user._id }, { $pull: { roles: role._id } });
  res.sendStatus(204);
}));
