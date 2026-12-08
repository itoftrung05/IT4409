import mongoose from 'mongoose';

const { Schema } = mongoose;
export const emailPattern = /^\S+@\S+\.\S+$/;
export const phonePattern = /^\+[1-9]\d{7,14}$/;
export const passwordPattern = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
export const roleCodePattern = /^[a-z][a-z0-9-]{2,49}$/;

const permission = new Schema({
  code: { type: String, required: true, unique: true },
  resource: { type: String, required: true },
  action: { type: String, required: true },
  description: { type: String, required: true },
});
const role = new Schema({
  code: { type: String, required: true, match: roleCodePattern, unique: true, immutable: true },
  name: { type: String, required: true, trim: true, minLength: 2, maxLength: 100 },
  description: { type: String, default: '' },
  isSystem: { type: Boolean, default: false, immutable: true },
  permissions: { type: [String], default: [] },
}, { timestamps: true });
const user = new Schema({
  email: { type: String, required: true, unique: true, trim: true, lowercase: true, match: emailPattern },
  fullName: { type: String, required: true, trim: true, minLength: 2, maxLength: 100 },
  phone: { type: String, default: null, match: phonePattern },
  passwordHash: { type: String, required: true, select: false },
  status: { type: String, enum: ['active', 'locked', 'deleted'], default: 'active' },
  roles: [{ type: Schema.Types.ObjectId, ref: 'Role' }],
  lastLoginAt: { type: Date, default: null },
}, { timestamps: true });
user.index({ roles: 1, status: 1 });

export const Permission = mongoose.model('Permission', permission);
export const Role = mongoose.model('Role', role);
export const User = mongoose.model('User', user);
