const { Role, ALL_PERMISSIONS } = require('../models/Role');
const { User } = require('../models/User');
const { AuditLog } = require('../models/AuditLog');
const AppError = require('../utils/AppError');

const logAction = async (req, action, resource, resourceId, resourceName, changes) => {
  try {
    await AuditLog.create({
      actor: req.user._id, actorName: req.user.name, actorRole: req.user.roleName,
      action, resource, resourceId, resourceName, changes,
      ip: req.ip, userAgent: req.headers['user-agent'],
    });
  } catch {}
};

// GET /api/roles/permissions — all possible permissions grouped
exports.getAllPermissions = (req, res) => {
  const groups = {};
  ALL_PERMISSIONS.forEach(p => {
    if (!groups[p.group]) groups[p.group] = [];
    groups[p.group].push(p);
  });
  res.json({ success: true, data: { permissions: ALL_PERMISSIONS, groups } });
};

// GET /api/roles
exports.getRoles = async (req, res) => {
  const { includeInactive } = req.query;
  const filter = includeInactive === 'true' ? {} : { isActive: true };

  const roles = await Role.find(filter)
    .populate('createdBy', 'name email')
    .sort({ isSystem: -1, name: 1 });

  // Attach live user counts
  const counts = await User.aggregate([
    { $match: { isActive: true } },
    { $group: { _id: '$roleRef', count: { $sum: 1 } } },
  ]);
  const countMap = {};
  counts.forEach(c => { if (c._id) countMap[c._id.toString()] = c.count; });

  const result = roles.map(r => ({
    ...r.toObject({ virtuals: true }),
    userCount: countMap[r._id.toString()] || 0,
  }));

  res.json({ success: true, data: result });
};

// GET /api/roles/:id
exports.getRole = async (req, res, next) => {
  const role = await Role.findById(req.params.id).populate('createdBy', 'name email');
  if (!role) return next(new AppError('Role not found.', 404));

  const users = await User.find({ roleRef: role._id, isActive: true })
    .select('name email avatar roleName')
    .limit(20);

  res.json({ success: true, data: { ...role.toObject({ virtuals: true }), users } });
};

// POST /api/roles
exports.createRole = async (req, res, next) => {
  const { name, description, permissions, color, canBeGrantedBy } = req.body;

  if (!name) return next(new AppError('Role name is required.', 400));

  // Validate permissions exist
  const validKeys = ALL_PERMISSIONS.map(p => p.key);
  const invalid = (permissions || []).filter(p => !validKeys.includes(p));
  if (invalid.length) return next(new AppError(`Invalid permissions: ${invalid.join(', ')}`, 400));

  const role = await Role.create({
    name, description, permissions: permissions || [],
    color: color || '#4f8ef7', canBeGrantedBy: canBeGrantedBy || [],
    isSystem: false, createdBy: req.user._id,
  });

  await logAction(req, 'role.create', 'role', role._id, role.name, { permissions });

  res.status(201).json({ success: true, data: role });
};

// PUT /api/roles/:id
exports.updateRole = async (req, res, next) => {
  const role = await Role.findById(req.params.id);
  if (!role) return next(new AppError('Role not found.', 404));
  if (role.isSystem && req.user.roleName !== 'super_admin')
    return next(new AppError('System roles can only be modified by Super Admin.', 403));

  const { name, description, permissions, color, canBeGrantedBy, isActive } = req.body;

  // Validate permissions
  if (permissions) {
    const validKeys = ALL_PERMISSIONS.map(p => p.key);
    const invalid = permissions.filter(p => !validKeys.includes(p));
    if (invalid.length) return next(new AppError(`Invalid permissions: ${invalid.join(', ')}`, 400));
  }

  const changes = {};
  if (name        !== undefined && name        !== role.name)        changes.name        = { old: role.name, new: name };
  if (permissions !== undefined)                                      changes.permissions = { old: role.permissions, new: permissions };
  if (isActive    !== undefined && isActive    !== role.isActive)    changes.isActive    = { old: role.isActive, new: isActive };

  Object.assign(role, { name, description, permissions, color, canBeGrantedBy, isActive });
  if (name) role.slug = name.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
  await role.save();

  await logAction(req, 'role.update', 'role', role._id, role.name, changes);

  // If permissions changed, re-resolve for all users with this role
  // (permissions are re-resolved on next request via populate)

  res.json({ success: true, data: role });
};

// DELETE /api/roles/:id
exports.deleteRole = async (req, res, next) => {
  const role = await Role.findById(req.params.id);
  if (!role) return next(new AppError('Role not found.', 404));
  if (role.isSystem) return next(new AppError('Cannot delete system roles.', 400));

  // Move affected users to viewer role
  const viewerRole = await Role.findOne({ slug: 'viewer' });
  if (viewerRole) {
    await User.updateMany({ roleRef: role._id }, {
      roleRef: viewerRole._id, roleName: 'viewer',
    });
  }

  await Role.findByIdAndDelete(req.params.id);
  await logAction(req, 'role.delete', 'role', role._id, role.name, {});

  res.json({ success: true, message: 'Role deleted. Affected users moved to Viewer.' });
};

// POST /api/roles/:id/duplicate
exports.duplicateRole = async (req, res, next) => {
  const source = await Role.findById(req.params.id);
  if (!source) return next(new AppError('Role not found.', 404));

  const copy = await Role.create({
    name:         `${source.name} (Copy)`,
    description:  source.description,
    permissions:  source.permissions,
    color:        source.color,
    canBeGrantedBy: source.canBeGrantedBy,
    isSystem:     false,
    createdBy:    req.user._id,
  });

  await logAction(req, 'role.duplicate', 'role', copy._id, copy.name, { sourceId: source._id });
  res.status(201).json({ success: true, data: copy });
};

// GET /api/roles/:id/users
exports.getRoleUsers = async (req, res, next) => {
  const role = await Role.findById(req.params.id);
  if (!role) return next(new AppError('Role not found.', 404));

  const { page = 1, limit = 20 } = req.query;
  const skip = (parseInt(page) - 1) * parseInt(limit);

  const [users, total] = await Promise.all([
    User.find({ roleRef: role._id }).select('name email avatar isActive lastLogin createdAt roleName department jobTitle').skip(skip).limit(parseInt(limit)).sort('-createdAt'),
    User.countDocuments({ roleRef: role._id }),
  ]);

  res.json({ success: true, data: users.map(u => u.toSafeObject()), pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
};
