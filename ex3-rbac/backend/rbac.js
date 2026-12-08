import { Role, User } from './models.js';
import { activeRecords, fail, isId } from './http.js';

export function requireSubset(actor, permissions) {
  if (permissions.some(permission => !actor.permissions.has(permission))) {
    fail(403, 'PRIVILEGE_ESCALATION', 'Thao tác có quyền vượt quá quyền được cấp.');
  }
}

export function forbidSelf(actor, user) {
  if (actor.id === String(user._id)) fail(403, 'SELF_ACTION_FORBIDDEN', 'Không thể thực hiện thao tác này trên tài khoản của bạn.');
}

export async function preserveSuperAdmin(user, role) {
  const superAdmin = user.roles.find(item => item.code === 'super-admin');
  if (user.status !== 'active' || !superAdmin || (role && role.code !== 'super-admin')) return;
  const other = await User.exists({ _id: { $ne: user._id }, roles: superAdmin._id, status: 'active' });
  if (!other) fail(409, 'LAST_SUPER_ADMIN', 'Phải còn ít nhất một quản trị viên tối cao đang hoạt động.');
}

export async function findUser(id) {
  const user = isId(id) && await User.findOne({ _id: id, status: activeRecords }).populate('roles');
  if (!user) fail(404, 'USER_NOT_FOUND', 'Không tìm thấy người dùng.');
  return user;
}

export async function findRole(id) {
  const role = isId(id) && await Role.findById(id);
  if (!role) fail(404, 'ROLE_NOT_FOUND', 'Không tìm thấy vai trò.');
  return role;
}

// Một tiến trình Express xử lý tuần tự các thao tác ghi ảnh hưởng đến bất biến RBAC.
let writeQueue = Promise.resolve();
export async function serializeWrite(action) {
  const previous = writeQueue;
  let release;
  writeQueue = new Promise(resolve => { release = resolve; });
  await previous;
  try {
    return await action();
  } finally {
    release();
  }
}
