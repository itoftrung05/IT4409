import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from './models.js';
import { fail, input, isId, issue, userView, validate } from './http.js';
import { serializeWrite } from './rbac.js';

export const auth = express.Router();
export const permissionsFor = user => new Set(user.roles.flatMap(role => role.permissions));
const credentialsMessage = 'Email hoặc mật khẩu không đúng.';
const dummyHash = bcrypt.hashSync('No matching credentials', 10);

auth.post('/auth/tokens', async (req, res) => {
  const { grantType, email, password } = input(req.body, ['grantType', 'email', 'password']);
  const errors = [];
  if (grantType !== 'password') errors.push(issue('grantType', 'Giá trị phải là password.'));
  if (typeof email !== 'string' || !email) errors.push(issue('email', 'Vui lòng nhập email.'));
  if (typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) errors.push(issue('password', 'Mật khẩu thiếu hoặc vượt 72 byte.'));
  validate(errors);

  const user = await User.findOne({ email: email.toLowerCase(), status: { $ne: 'deleted' } }).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
  if (!user || !matches) fail(401, 'INVALID_CREDENTIALS', credentialsMessage);
  if (user.status === 'locked') fail(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa.');

  const login = await User.updateOne(
    { _id: user._id, email: user.email, status: 'active' },
    { $set: { lastLoginAt: new Date() } },
  );
  if (!login.matchedCount) {
    const current = await User.findById(user._id).select('email status');
    if (current?.email === user.email && current.status === 'locked') {
      fail(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa.');
    }
    fail(401, 'INVALID_CREDENTIALS', credentialsMessage);
  }
  const expiresIn = Number(process.env.JWT_EXPIRES_IN || 3600);
  const accessToken = jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET, { expiresIn, algorithm: 'HS256' });
  res.set('Cache-Control', 'no-store').json({ tokenType: 'Bearer', accessToken, expiresIn });
});

async function verifyActor(token) {
  let claims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (error) {
    if (error.name === 'TokenExpiredError') fail(401, 'TOKEN_EXPIRED', 'Phiên đăng nhập đã hết hạn.');
    fail(401, 'INVALID_TOKEN', 'Token không hợp lệ.');
  }
  if (!isId(claims?.sub)) fail(401, 'INVALID_TOKEN', 'Token không hợp lệ.');
  const user = await User.findById(claims.sub).populate('roles');
  if (!user || user.status === 'deleted') fail(401, 'INVALID_TOKEN', 'Tài khoản không còn hoạt động.');
  if (user.status === 'locked') fail(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa.');
  return { id: String(user._id), user, permissions: permissionsFor(user) };
}

export async function authenticate(req, res, next) {
  const authorization = req.get('Authorization');
  if (!authorization) fail(401, 'UNAUTHENTICATED', 'Yêu cầu đăng nhập.');
  const token = authorization.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) fail(401, 'INVALID_TOKEN', 'Token không hợp lệ.');
  req.verifyActor = () => verifyActor(token);
  req.actor = await req.verifyActor();
  next();
}

export function checkPermission(actor, permission) {
  if (!actor.permissions.has(permission)) fail(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.');
}

export function requirePermission(permission) {
  return (req, res, next) => {
    checkPermission(req.actor, permission);
    next();
  };
}

export function authorizedWrite(permission, action) {
  return async (req, res) => {
    await serializeWrite(async () => {
      const actor = await req.verifyActor();
      checkPermission(actor, permission);
      await action(req, res, actor);
    });
  };
}

auth.get('/me', authenticate, (req, res) => {
  res.set('Cache-Control', 'no-store').json({ ...userView(req.actor.user), permissions: [...req.actor.permissions].sort() });
});
