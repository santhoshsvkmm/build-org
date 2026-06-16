const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const AppError = require('../utils/AppError');
const logger = require('../config/logger');

// Populate role and resolve permissions for a user
const populateAndResolve = async (userId) => {
  const user = await User.findById(userId)
    .select('+password')
    .populate('roleRef', 'name slug permissions color isSystem isActive');
  if (user) user.resolvePermissions();
  return user;
};

// ── protect ───────────────────────────────────────────────────────────────────
const protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) return next(new AppError('Not authenticated. Please log in.', 401));

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await populateAndResolve(decoded.id);

    if (!user)            return next(new AppError('User no longer exists.', 401));
    if (!user.isActive)   return next(new AppError('Account deactivated. Contact administrator.', 401));
    if (user.passwordChangedAfter(decoded.iat))
      return next(new AppError('Password recently changed. Please log in again.', 401));

    user.lastLogin = new Date();
    user.loginCount = (user.loginCount || 0) + 1;
    await user.save({ validateBeforeSave: false });

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') return next(new AppError('Token expired.', 401));
    if (err.name === 'JsonWebTokenError') return next(new AppError('Invalid token.', 401));
    logger.error('Auth error:', err);
    return next(new AppError('Authentication error.', 401));
  }
};

// ── authorize: check roleName ─────────────────────────────────────────────────
const authorize = (...roles) => (req, res, next) => {
  if (!req.user) return next(new AppError('Not authenticated.', 401));
  if (!roles.includes(req.user.roleName))
    return next(new AppError(`Role '${req.user.roleName}' cannot perform this action.`, 403));
  next();
};

// ── requirePermission: fine-grained ──────────────────────────────────────────
const requirePermission = (...permissions) => (req, res, next) => {
  if (!req.user) return next(new AppError('Not authenticated.', 401));
  // super_admin bypasses everything
  if (req.user.roleName === 'super_admin') return next();
  const missing = permissions.filter(p => !req.user.hasPermission(p));
  if (missing.length)
    return next(new AppError(`Missing permission(s): ${missing.join(', ')}`, 403));
  next();
};

// ── requireAnyPermission: OR logic ────────────────────────────────────────────
const requireAnyPermission = (...permissions) => (req, res, next) => {
  if (!req.user) return next(new AppError('Not authenticated.', 401));
  if (req.user.roleName === 'super_admin') return next();
  const has = permissions.some(p => req.user.hasPermission(p));
  if (!has)
    return next(new AppError(`Requires one of: ${permissions.join(', ')}`, 403));
  next();
};

// ── requireProjectAccess ──────────────────────────────────────────────────────
const requireProjectAccess = (minRole = 'viewer') => {
  const hierarchy = { viewer: 0, contractor: 1, engineer: 2, manager: 3 };
  return async (req, res, next) => {
    const { Project } = require('../models/Project');
    if (['super_admin','admin'].includes(req.user.roleName)) return next();

    const projectId = req.params.projectId || req.params.id || req.body.project;
    if (!projectId) return next();

    try {
      const project = await Project.findById(projectId);
      if (!project) return next(new AppError('Project not found.', 404));

      const membership = project.members.find(m => m.user.toString() === req.user._id.toString());
      const isOwner    = project.owner.toString() === req.user._id.toString();

      if (!membership && !isOwner)
        return next(new AppError('You are not a member of this project.', 403));

      const memberRole = isOwner ? 'manager' : membership.role;
      if ((hierarchy[memberRole] || 0) < (hierarchy[minRole] || 0))
        return next(new AppError(`Requires '${minRole}' project access.`, 403));

      req.project    = project;
      req.memberRole = memberRole;
      next();
    } catch (err) { next(err); }
  };
};

module.exports = { protect, authorize, requirePermission, requireAnyPermission, requireProjectAccess };
