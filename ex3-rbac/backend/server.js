import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { auth } from './auth.js';
import { users } from './users.js';
import { roles, permissions } from './roles.js';
import { Permission, Role, User } from './models.js';
import { fail, handleError } from './http.js';

const root = new URL('../', import.meta.url);
const origins = new Set((process.env.CORS_ORIGINS ?? '').split(',').map(value => value.trim()).filter(Boolean));
const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});
app.use('/api/v1', cors({
  origin: (origin, callback) => callback(null, !!origin && origins.has(origin)),
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['Location'],
  maxAge: 600,
}));
app.get('/health', (req, res) => {
  if (mongoose.connection.readyState !== 1) return res.status(503).json({ status: 'unavailable' });
  res.json({ status: 'ok' });
});

const api = express.Router();
api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
api.use(express.json({ limit: '64kb', strict: false }));
api.use(auth);
api.use('/users', users);
api.use('/roles', roles);
api.use('/permissions', permissions);
app.use('/api/v1', api);
app.get('/vendor/react.js', (req, res) => res.sendFile(fileURLToPath(new URL('node_modules/react/umd/react.production.min.js', root))));
app.get('/vendor/react-dom.js', (req, res) => res.sendFile(fileURLToPath(new URL('node_modules/react-dom/umd/react-dom.production.min.js', root))));
app.get('/vendor/axios.js', (req, res) => res.sendFile(fileURLToPath(new URL('node_modules/axios/dist/axios.min.js', root))));
app.use(express.static(fileURLToPath(new URL('frontend/', root))));
app.use((req, res) => fail(404, 'ENDPOINT_NOT_FOUND', 'Không tìm thấy đường dẫn.'));
app.use(handleError);

const port = Number(process.env.PORT || 3001);
const expiresIn = Number(process.env.JWT_EXPIRES_IN || 3600);
if (!process.env.MONGODB_URI || (process.env.JWT_SECRET?.length ?? 0) < 32 || !Number.isSafeInteger(expiresIn) || expiresIn < 1) {
  console.error('Cần MONGODB_URI, JWT_SECRET dài tối thiểu 32 ký tự và JWT_EXPIRES_IN hợp lệ.');
  process.exitCode = 1;
} else {
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    await Promise.all([Permission.init(), Role.init(), User.init()]);
    const server = app.listen(port, () => console.log('RBAC đang chạy ở cổng', port));
    const stop = () => server.close(async () => { await mongoose.disconnect(); });
    process.once('SIGTERM', stop);
    process.once('SIGINT', stop);
  } catch (error) {
    console.error('Không khởi động được ứng dụng:', error.name, error.code ?? '');
    await mongoose.disconnect();
    process.exitCode = 1;
  }
}
