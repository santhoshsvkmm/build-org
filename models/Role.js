const mongoose = require('mongoose');

// All possible permissions across the system
const ALL_PERMISSIONS = [
  // ─── Users ────────────────────────────────────────────────────────────────
  { key: 'user:create',        label: 'Create users',           group: 'User Management' },
  { key: 'user:read',          label: 'View users',             group: 'User Management' },
  { key: 'user:update',        label: 'Edit users',             group: 'User Management' },
  { key: 'user:delete',        label: 'Delete/deactivate users',group: 'User Management' },
  { key: 'user:manage_roles',  label: 'Assign roles to users',  group: 'User Management' },
  { key: 'role:create',        label: 'Create custom roles',    group: 'Role Management' },
  { key: 'role:read',          label: 'View roles',             group: 'Role Management' },
  { key: 'role:update',        label: 'Edit custom roles',      group: 'Role Management' },
  { key: 'role:delete',        label: 'Delete custom roles',    group: 'Role Management' },
  // ─── Projects ─────────────────────────────────────────────────────────────
  { key: 'project:create',     label: 'Create projects',        group: 'Projects' },
  { key: 'project:read',       label: 'View projects',          group: 'Projects' },
  { key: 'project:update',     label: 'Edit projects',          group: 'Projects' },
  { key: 'project:delete',     label: 'Delete/archive projects',group: 'Projects' },
  { key: 'project:manage_members', label: 'Manage project members', group: 'Projects' },
  { key: 'project:manage_phases',  label: 'Manage phases',      group: 'Projects' },
  // ─── Tasks ────────────────────────────────────────────────────────────────
  { key: 'task:create',        label: 'Create tasks',           group: 'Tasks' },
  { key: 'task:read',          label: 'View tasks',             group: 'Tasks' },
  { key: 'task:update',        label: 'Update tasks',           group: 'Tasks' },
  { key: 'task:delete',        label: 'Delete tasks',           group: 'Tasks' },
  { key: 'task:revise',        label: 'Revise task schedules',  group: 'Tasks' },
  { key: 'task:bulk_update',   label: 'Bulk update tasks',      group: 'Tasks' },
  // ─── Reports ──────────────────────────────────────────────────────────────
  { key: 'report:read',        label: 'View reports',           group: 'Reports' },
  { key: 'report:export',      label: 'Export reports',         group: 'Reports' },
  { key: 'report:advanced',    label: 'Advanced analytics',     group: 'Reports' },
  // ─── System ───────────────────────────────────────────────────────────────
  { key: 'system:audit_logs',  label: 'View audit logs',        group: 'System' },
  { key: 'system:settings',    label: 'Manage system settings', group: 'System' },
];

const roleSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Role name is required'],
      unique: true,
      trim: true,
      maxlength: [60, 'Role name cannot exceed 60 characters'],
    },
    slug: {
      type: String,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    permissions: [{
      type: String,
      enum: ALL_PERMISSIONS.map(p => p.key),
    }],
    // Who can grant this role to others
    canBeGrantedBy: [{
      type: String,   // role slugs
    }],
    color: {
      type: String,
      default: '#4f8ef7',
    },
    isSystem: {
      type: Boolean,
      default: false,  // system roles cannot be deleted
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    userCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Auto-generate slug from name
roleSchema.pre('save', function (next) {
  if (this.isModified('name') || this.isNew) {
    this.slug = this.name.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
  }
  next();
});

roleSchema.virtual('permissionGroups').get(function () {
  const groups = {};
  this.permissions.forEach(pKey => {
    const pDef = ALL_PERMISSIONS.find(p => p.key === pKey);
    if (!pDef) return;
    if (!groups[pDef.group]) groups[pDef.group] = [];
    groups[pDef.group].push(pDef);
  });
  return groups;
});

roleSchema.index({ slug: 1 });
roleSchema.index({ isSystem: 1 });

const Role = mongoose.model('Role', roleSchema);

module.exports = { Role, ALL_PERMISSIONS };
