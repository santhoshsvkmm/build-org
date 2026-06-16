const { body } = require('express-validator');
const { User } = require('../models/User');
const { Role } = require('../models/Role');
const { AuditLog } = require('../models/AuditLog');
const AppError = require('../utils/AppError');
const { createAndSendTokens, verifyRefreshToken, signAccessToken } = require('../utils/tokens');

exports.registerValidators = [
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 100 }),
  body('email').isEmail().withMessage('Valid email required').normalizeEmail(),
  body('password').isLength({ min: 8 }).withMessage('Min 8 characters')
    .matches(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/).withMessage('Must include uppercase, lowercase, number'),
];
exports.loginValidators = [
  body('email').isEmail().withMessage('Valid email required').normalizeEmail(),
  body('password').notEmpty().withMessage('Password required'),
];

exports.register = async (req, res, next) => {
  const { name, email, password, company, phone } = req.body;

  // Default role: viewer
  const viewerRole = await Role.findOne({ slug: 'viewer' });
  if (!viewerRole) return next(new AppError('System not initialised. Run seed script.', 500));

  const user = await User.create({
    name, email, password,
    roleRef: viewerRole._id, roleName: 'viewer',
    company, phone,
  });
  await user.populate('roleRef', 'name slug color permissions');
  user.resolvePermissions();

  await createAndSendTokens(user, 201, res);
};

exports.login = async (req, res, next) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email })
    .select('+password +refreshToken')
    .populate('roleRef', 'name slug color permissions isSystem');

  if (!user || !(await user.comparePassword(password)))
    return next(new AppError('Invalid email or password.', 401));
  if (!user.isActive)
    return next(new AppError('Account deactivated. Contact administrator.', 401));

  user.resolvePermissions();

  await AuditLog.create({
    actor: user._id, actorName: user.name, actorRole: user.roleName,
    action: 'user.login', resource: 'user', resourceId: user._id,
    ip: req.ip, userAgent: req.headers['user-agent'],
  }).catch(() => {});

  await createAndSendTokens(user, 200, res);
};

exports.refreshToken = async (req, res, next) => {
  const { refreshToken } = req.body;
  if (!refreshToken) return next(new AppError('Refresh token required.', 400));
  try {
    const decoded = verifyRefreshToken(refreshToken);
    const user = await User.findById(decoded.id).select('+refreshToken');
    if (!user || user.refreshToken !== refreshToken)
      return next(new AppError('Invalid refresh token.', 401));
    const accessToken = signAccessToken(user._id);
    res.json({ success: true, accessToken });
  } catch {
    return next(new AppError('Invalid or expired refresh token.', 401));
  }
};

exports.getMe = async (req, res) => {
  const user = await User.findById(req.user._id)
    .populate('roleRef', 'name slug color permissions description isSystem');
  user.resolvePermissions();
  res.json({ success: true, user: user.toSafeObject() });
};

exports.updateProfile = async (req, res) => {
  const { name, company, phone, bio, department, jobTitle, preferences } = req.body;
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { name, company, phone, bio, department, jobTitle, preferences },
    { new: true, runValidators: true }
  ).populate('roleRef', 'name slug color permissions');
  user.resolvePermissions();
  res.json({ success: true, user: user.toSafeObject() });
};

exports.updatePassword = async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword)
    return next(new AppError('Current and new password required.', 400));

  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword)))
    return next(new AppError('Current password incorrect.', 401));
  if (newPassword.length < 8)
    return next(new AppError('New password must be at least 8 characters.', 400));

  user.password = newPassword;
  user.mustChangePassword = false;
  await user.save();

  await user.populate('roleRef', 'name slug color permissions');
  user.resolvePermissions();
  await createAndSendTokens(user, 200, res);
};

exports.logout = async (req, res) => {
  const user = await User.findById(req.user._id).select('+refreshToken');
  user.refreshToken = undefined;
  await user.save({ validateBeforeSave: false });
  res.json({ success: true, message: 'Logged out.' });
};
