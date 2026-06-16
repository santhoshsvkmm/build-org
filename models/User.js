const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Legacy static roles kept for backward-compat checks
const SYSTEM_ROLES = ['super_admin', 'admin', 'project_manager', 'site_engineer', 'contractor', 'viewer'];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String, required: [true, 'Name is required'],
      trim: true, maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String, required: [true, 'Email is required'],
      unique: true, lowercase: true, trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    password: {
      type: String, required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'], select: false,
    },
    // Reference to dynamic Role document
    roleRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Role',
    },
    // Kept for fast access / guards without populate
    roleName: {
      type: String,
      default: 'viewer',
    },
    // Extra permissions granted directly to this user (additive)
    extraPermissions: [{ type: String }],
    // Permissions explicitly revoked for this user
    deniedPermissions: [{ type: String }],

    department: { type: String, trim: true, maxlength: 100 },
    jobTitle:   { type: String, trim: true, maxlength: 100 },
    company:    { type: String, trim: true, maxlength: 100 },
    phone:      { type: String, trim: true, maxlength: 20 },
    avatar:     { type: String },
    bio:        { type: String, trim: true, maxlength: 500 },

    isActive:       { type: Boolean, default: true },
    isEmailVerified:{ type: Boolean, default: false },
    mustChangePassword: { type: Boolean, default: false },

    lastLogin:    { type: Date },
    loginCount:   { type: Number, default: 0 },
    passwordChangedAt: { type: Date },
    passwordResetToken:   { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    refreshToken:         { type: String, select: false },

    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    invitedAt: { type: Date },

    // 2FA (placeholder)
    twoFactorEnabled: { type: Boolean, default: false },

    projects: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Project' }],
    preferences: {
      notifications: { type: Boolean, default: true },
      theme: { type: String, enum: ['light','dark','system'], default: 'system' },
      timezone: { type: String, default: 'UTC' },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Computed permissions = role perms + extras − denied
userSchema.virtual('permissions').get(function () {
  if (this._resolvedPermissions) return this._resolvedPermissions;
  return this.extraPermissions || [];
});

// Called after populate('roleRef') to resolve final permissions
userSchema.methods.resolvePermissions = function () {
  const rolePerms = this.roleRef?.permissions || [];
  const merged = [...new Set([...rolePerms, ...(this.extraPermissions || [])])];
  this._resolvedPermissions = merged.filter(p => !(this.deniedPermissions || []).includes(p));
  return this._resolvedPermissions;
};

userSchema.methods.hasPermission = function (permission) {
  const perms = this._resolvedPermissions || this.resolvePermissions();
  // super_admin always has everything
  if (this.roleName === 'super_admin') return true;
  return perms.includes(permission);
};

userSchema.methods.hasRole = function (...roles) {
  return roles.includes(this.roleName);
};

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  if (!this.isNew) this.passwordChangedAt = Date.now() - 1000;
  next();
});

userSchema.methods.comparePassword = async function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.passwordChangedAfter = function (jwtIat) {
  if (this.passwordChangedAt) {
    return parseInt(this.passwordChangedAt.getTime() / 1000, 10) > jwtIat;
  }
  return false;
};

userSchema.methods.toSafeObject = function () {
  const obj = this.toObject({ virtuals: true });
  delete obj.password; delete obj.refreshToken;
  delete obj.passwordResetToken; delete obj.passwordResetExpires;
  return obj;
};

userSchema.index({ email: 1 });
userSchema.index({ roleName: 1 });
userSchema.index({ roleRef: 1 });
userSchema.index({ isActive: 1 });

const User = mongoose.model('User', userSchema);
module.exports = { User, SYSTEM_ROLES };
