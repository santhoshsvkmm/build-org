const { User } = require('../models/User');
const { Role } = require('../models/Role');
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

// Helper: can acting user manage target user?
const canManage = (actor, target) => {
  if (actor.roleName === 'super_admin') return true;
  if (actor.roleName === 'admin' && target.roleName !== 'super_admin') return true;
  return false;
};

// GET /api/users
exports.getUsers = async (req, res) => {
  const { page = 1, limit = 20, role, roleId, isActive, search, department, sortBy = '-createdAt' } = req.query;
  const filter = {};
  if (role)       filter.roleName = role;
  if (roleId)     filter.roleRef  = roleId;
  if (isActive !== undefined) filter.isActive = isActive === 'true';
  if (department) filter.department = { $regex: department, $options: 'i' };
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { company: { $regex: search, $options: 'i' } },
      { jobTitle: { $regex: search, $options: 'i' } },
    ];
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);
  const [users, total] = await Promise.all([
    User.find(filter)
      .populate('roleRef', 'name slug color permissions isSystem')
      .populate('invitedBy', 'name email')
      .select('-password -refreshToken -passwordResetToken')
      .skip(skip).limit(parseInt(limit)).sort(sortBy),
    User.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: users.map(u => u.toSafeObject()),
    pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) },
  });
};

// GET /api/users/:id
exports.getUser = async (req, res, next) => {
  const user = await User.findById(req.params.id)
    .populate('roleRef', 'name slug color permissions isSystem description')
    .populate('invitedBy', 'name email');
  if (!user) return next(new AppError('User not found.', 404));

  user.resolvePermissions();
  const recentLogs = await AuditLog.find({ actor: user._id }).sort('-createdAt').limit(10);

  res.json({ success: true, data: { ...user.toSafeObject(), recentActivity: recentLogs } });
};

// POST /api/users  (admin creates user)
exports.createUser = async (req, res, next) => {
  const { name, email, password, roleId, roleName: rName, company, phone, department, jobTitle, mustChangePassword } = req.body;

  // Resolve role
  let role;
  if (roleId) {
    role = await Role.findById(roleId);
  } else if (rName) {
    role = await Role.findOne({ slug: rName });
  }
  if (!role) return next(new AppError('Role not found.', 404));

  // Super_admin can only be created by super_admin
  if (role.slug === 'super_admin' && req.user.roleName !== 'super_admin')
    return next(new AppError('Only super admins can create super admin accounts.', 403));

  const user = await User.create({
    name, email,
    password: password || 'Temp@1234',
    roleRef: role._id,
    roleName: role.slug,
    company, phone, department, jobTitle,
    invitedBy: req.user._id,
    invitedAt: new Date(),
    mustChangePassword: mustChangePassword !== false,
  });

  await logAction(req, 'user.create', 'user', user._id, user.name, { role: role.name, email });
  await user.populate('roleRef', 'name slug color permissions');

  res.status(201).json({ success: true, data: user.toSafeObject() });
};

// PUT /api/users/:id
exports.updateUser = async (req, res, next) => {
  const target = await User.findById(req.params.id);
  if (!target) return next(new AppError('User not found.', 404));
  if (!canManage(req.user, target))
    return next(new AppError('You cannot manage this user.', 403));

  const { name, email, roleId, company, phone, department, jobTitle, bio, isActive,
          extraPermissions, deniedPermissions, preferences } = req.body;

  const changes = {};

  // Role change
  if (roleId && roleId !== target.roleRef?.toString()) {
    const newRole = await Role.findById(roleId);
    if (!newRole) return next(new AppError('Role not found.', 404));
    if (newRole.slug === 'super_admin' && req.user.roleName !== 'super_admin')
      return next(new AppError('Only super admins can assign super admin role.', 403));
    if (target.roleName === 'super_admin' && req.user.roleName !== 'super_admin')
      return next(new AppError('Only super admins can change super admin role.', 403));
    // Prevent self-demotion
    if (target._id.toString() === req.user._id.toString())
      return next(new AppError('You cannot change your own role.', 403));

    changes.role = { old: target.roleName, new: newRole.slug };
    target.roleRef  = newRole._id;
    target.roleName = newRole.slug;
  }

  // Extra/denied permissions
  if (extraPermissions !== undefined) {
    changes.extraPermissions = { old: target.extraPermissions, new: extraPermissions };
    target.extraPermissions = extraPermissions;
  }
  if (deniedPermissions !== undefined) {
    changes.deniedPermissions = { old: target.deniedPermissions, new: deniedPermissions };
    target.deniedPermissions = deniedPermissions;
  }

  if (name  !== undefined) { changes.name  = { old: target.name,  new: name  }; target.name  = name;  }
  if (email !== undefined) { changes.email = { old: target.email, new: email }; target.email = email; }
  if (isActive !== undefined) { changes.isActive = { old: target.isActive, new: isActive }; target.isActive = isActive; }

  if (company    !== undefined) target.company    = company;
  if (phone      !== undefined) target.phone      = phone;
  if (department !== undefined) target.department = department;
  if (jobTitle   !== undefined) target.jobTitle   = jobTitle;
  if (bio        !== undefined) target.bio        = bio;
  if (preferences !== undefined) target.preferences = { ...target.preferences, ...preferences };

  await target.save({ validateBeforeSave: false });
  await target.populate('roleRef', 'name slug color permissions');
  target.resolvePermissions();

  await logAction(req, 'user.update', 'user', target._id, target.name, changes);

  res.json({ success: true, data: target.toSafeObject() });
};

// DELETE (soft) /api/users/:id
exports.deleteUser = async (req, res, next) => {
  if (req.params.id === req.user._id.toString())
    return next(new AppError('You cannot delete your own account.', 403));

  const target = await User.findById(req.params.id);
  if (!target) return next(new AppError('User not found.', 404));
  if (!canManage(req.user, target)) return next(new AppError('Cannot manage this user.', 403));

  target.isActive = false;
  await target.save({ validateBeforeSave: false });
  await logAction(req, 'user.delete', 'user', target._id, target.name, { isActive: false });

  res.json({ success: true, message: 'User deactivated.' });
};

// PATCH /api/users/:id/toggle-status
exports.toggleStatus = async (req, res, next) => {
  const target = await User.findById(req.params.id);
  if (!target) return next(new AppError('User not found.', 404));
  if (target._id.toString() === req.user._id.toString())
    return next(new AppError('Cannot change your own status.', 403));

  target.isActive = !target.isActive;
  await target.save({ validateBeforeSave: false });
  await logAction(req, target.isActive ? 'user.activate' : 'user.deactivate', 'user', target._id, target.name, { isActive: target.isActive });
  await target.populate('roleRef', 'name slug color');

  res.json({ success: true, message: `User ${target.isActive ? 'activated' : 'deactivated'}.`, data: target.toSafeObject() });
};

// POST /api/users/:id/reset-password
exports.resetPassword = async (req, res, next) => {
  const target = await User.findById(req.params.id);
  if (!target) return next(new AppError('User not found.', 404));
  if (!canManage(req.user, target)) return next(new AppError('Cannot manage this user.', 403));

  const tempPassword = req.body.tempPassword || 'Temp@' + Math.random().toString(36).slice(2, 8);
  target.password = tempPassword;
  target.mustChangePassword = true;
  await target.save();

  await logAction(req, 'user.reset_password', 'user', target._id, target.name, {});
  res.json({ success: true, message: 'Password reset.', tempPassword });
};

// GET /api/users/stats
exports.getUserStats = async (req, res) => {
  const [total, active, byRole, newThisMonth, recentLogins] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ isActive: true }),
    User.aggregate([
      { $group: { _id: '$roleName', count: { $sum: 1 }, active: { $sum: { $cond: ['$isActive',1,0] } } } },
    ]),
    User.countDocuments({ createdAt: { $gte: new Date(new Date().setDate(1)) } }),
    User.countDocuments({ lastLogin: { $gte: new Date(Date.now() - 7*86400000) } }),
  ]);
  res.json({ success: true, data: { total, active, inactive: total - active, byRole, newThisMonth, recentLogins } });
};

// GET /api/users/audit-logs
exports.getAuditLogs = async (req, res) => {
  const { page = 1, limit = 30, userId, resource, action } = req.query;
  const filter = {};
  if (userId)   filter.actor    = userId;
  if (resource) filter.resource = resource;
  if (action)   filter.action   = { $regex: action, $options: 'i' };

  const skip = (parseInt(page) - 1) * parseInt(limit);
  const [logs, total] = await Promise.all([
    AuditLog.find(filter).populate('actor','name email avatar roleName').sort('-createdAt').skip(skip).limit(parseInt(limit)),
    AuditLog.countDocuments(filter),
  ]);

  res.json({ success: true, data: logs, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
};
