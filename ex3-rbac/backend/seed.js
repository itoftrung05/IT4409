import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { Permission, Role, User, emailPattern, passwordPattern } from './models.js';

const catalog = {
  'users:read': 'Xem danh sách và chi tiết người dùng',
  'users:create': 'Tạo người dùng',
  'users:update': 'Sửa thông tin, khóa và mở khóa tài khoản',
  'users:delete': 'Xóa mềm người dùng',
  'roles:read': 'Xem vai trò và quyền của vai trò',
  'roles:create': 'Tạo vai trò',
  'roles:update': 'Sửa vai trò và thay bộ quyền',
  'roles:delete': 'Xóa vai trò',
  'roles:assign': 'Gán và gỡ vai trò người dùng',
  'permissions:read': 'Xem danh mục quyền',
};
const auditor = ['users:read', 'roles:read', 'permissions:read'];
const systemRoles = [
  ['super-admin', 'Quản trị viên tối cao', Object.keys(catalog)],
  ['user-manager', 'Quản lý người dùng', [...auditor, 'users:create', 'users:update', 'roles:assign']],
  ['auditor', 'Kiểm toán viên', auditor],
  ['member', 'Thành viên', []],
];

const { ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD, DEMO_PASSWORD, MONGODB_URI } = process.env;
const demo = process.env.SEED_DEMO === 'true';
const strong = value => typeof value === 'string' && passwordPattern.test(value) && Buffer.byteLength(value) <= 72;

async function seedAccount(email, fullName, passwordHash, roles) {
  await User.updateOne({ email }, { $setOnInsert: { fullName, passwordHash, roles, status: 'active' } }, { upsert: true });
}

if (!MONGODB_URI || !emailPattern.test(ADMIN_EMAIL ?? '') || !ADMIN_NAME?.trim() || !strong(ADMIN_PASSWORD) || (demo && !strong(DEMO_PASSWORD))) {
  console.error('Kiểm tra MONGODB_URI, ADMIN_EMAIL, ADMIN_NAME và mật khẩu seed theo .env.example.');
  process.exitCode = 1;
} else {
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    await Promise.all([Permission.init(), Role.init(), User.init()]);
    for (const [code, description] of Object.entries(catalog)) {
      const [resource, action] = code.split(':');
      await Permission.updateOne({ code }, { $set: { resource, action, description } }, { upsert: true });
    }
    const ids = new Map();
    for (const [code, name, permissions] of systemRoles) {
      const role = await Role.findOneAndUpdate({ code }, { $setOnInsert: { name, isSystem: true, permissions: permissions.sort() } }, { upsert: true, returnDocument: 'after' });
      ids.set(code, role._id);
    }
    if (demo) {
      const sampleRole = await Role.findOneAndUpdate({ code: 'tro-giang' }, {
        $setOnInsert: { name: 'Trợ giảng', description: 'Xem danh sách người dùng', permissions: ['users:read'] },
      }, { upsert: true, returnDocument: 'after' });
      const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
      await seedAccount('manager@example.test', 'Nguyễn Minh Anh', hash, [ids.get('user-manager')]);
      await seedAccount('auditor@example.test', 'Trần Hà Linh', hash, [ids.get('auditor')]);
      await seedAccount('member@example.test', 'Lê Thanh Bình', hash, [ids.get('member')]);
      await seedAccount('tutor@example.test', 'Nguyễn Hải Nam', hash, [sampleRole._id, ids.get('member')]);
      await seedAccount('mai.nguyen@example.test', 'Nguyễn Hoàng Mai', hash, [ids.get('member')]);
      await seedAccount('lan.tran@example.test', 'Trần Ngọc Lan', hash, [ids.get('member')]);
    }
    await seedAccount(ADMIN_EMAIL.toLowerCase(), ADMIN_NAME.trim(), await bcrypt.hash(ADMIN_PASSWORD, 10), [ids.get('super-admin')]);
    console.log('Đã khởi tạo danh mục quyền, vai trò và tài khoản cấu hình.');
  } catch (error) {
    console.error('Seed không thành công:', error.name, error.code ?? '');
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
