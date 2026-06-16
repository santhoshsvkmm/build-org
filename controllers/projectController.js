const { Project } = require('../models/Project');
const { Task } = require('../models/Task');
const { User } = require('../models/User');
const AppError = require('../utils/AppError');

// ── List projects ─────────────────────────────────────────────────────────────
exports.getProjects = async (req, res) => {
  const { page = 1, limit = 20, status, priority, search } = req.query;
const userModel = require('../models/User');
const ROLES = userModel.SYSTEM_ROLES;


  const filter = { isArchived: false };

  // Non-admins only see their own projects
  if (![ROLES.super_admin, ROLES.admin].includes(req.user.role)) {
    filter.$or = [
      { owner: req.user._id },
      { 'members.user': req.user._id },
    ];
  }

  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (search) filter.name = { $regex: search, $options: 'i' };

  const skip = (parseInt(page) - 1) * parseInt(limit);
  const [projects, total] = await Promise.all([
    Project.find(filter)
      .populate('owner', 'name email avatar')
      .populate('members.user', 'name email avatar role')
      .skip(skip)
      .limit(parseInt(limit))
      .sort('-updatedAt'),
    Project.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: projects,
    pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) },
  });
};

// ── Get single project ────────────────────────────────────────────────────────
exports.getProject = async (req, res, next) => {
  const project = await Project.findById(req.params.id)
    .populate('owner', 'name email avatar role')
    .populate('members.user', 'name email avatar role company');

  if (!project) return next(new AppError('Project not found.', 404));

  // Task summary
  const taskStats = await Task.aggregate([
    { $match: { project: project._id, isArchived: false } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  res.json({ success: true, data: { ...project.toObject({ virtuals: true }), taskStats } });
};

// ── Create project ────────────────────────────────────────────────────────────
exports.createProject = async (req, res) => {
  const project = await Project.create({ ...req.body, owner: req.user._id });
  res.status(201).json({ success: true, data: project });
};

// ── Update project ────────────────────────────────────────────────────────────
exports.updateProject = async (req, res, next) => {
  const project = await Project.findByIdAndUpdate(req.params.id, req.body, {
    new: true, runValidators: true,
  }).populate('owner', 'name email avatar').populate('members.user', 'name email avatar role');

  if (!project) return next(new AppError('Project not found.', 404));
  res.json({ success: true, data: project });
};

// ── Delete / archive project ──────────────────────────────────────────────────
exports.deleteProject = async (req, res, next) => {
  const project = await Project.findByIdAndUpdate(
    req.params.id, { isArchived: true }, { new: true }
  );
  if (!project) return next(new AppError('Project not found.', 404));
  res.json({ success: true, message: 'Project archived successfully.' });
};

// ── Manage phases ─────────────────────────────────────────────────────────────
exports.addPhase = async (req, res, next) => {
  const project = await Project.findById(req.params.id);
  if (!project) return next(new AppError('Project not found.', 404));
  project.phases.push(req.body);
  await project.save();
  res.status(201).json({ success: true, data: project });
};

exports.updatePhase = async (req, res, next) => {
  const project = await Project.findById(req.params.id);
  if (!project) return next(new AppError('Project not found.', 404));

  const phase = project.phases.id(req.params.phaseId);
  if (!phase) return next(new AppError('Phase not found.', 404));

  Object.assign(phase, req.body);
  project.recalculateProgress();
  await project.save();
  res.json({ success: true, data: project });
};

exports.deletePhase = async (req, res, next) => {
  const project = await Project.findById(req.params.id);
  if (!project) return next(new AppError('Project not found.', 404));
  project.phases = project.phases.filter(p => p._id.toString() !== req.params.phaseId);
  await project.save();
  res.json({ success: true, data: project });
};

// ── Manage members ────────────────────────────────────────────────────────────
exports.addMember = async (req, res, next) => {
  const { userId, role = 'viewer' } = req.body;

  const [project, user] = await Promise.all([
    Project.findById(req.params.id),
    User.findById(userId),
  ]);
  if (!project) return next(new AppError('Project not found.', 404));
  if (!user) return next(new AppError('User not found.', 404));

  const already = project.members.some(m => m.user.toString() === userId);
  if (already) return next(new AppError('User is already a member of this project.', 400));

  project.members.push({ user: userId, role });
  await project.save();

  await project.populate('members.user', 'name email avatar role');
  res.status(201).json({ success: true, data: project });
};

exports.updateMember = async (req, res, next) => {
  const project = await Project.findById(req.params.id);
  if (!project) return next(new AppError('Project not found.', 404));

  const member = project.members.find(m => m.user.toString() === req.params.userId);
  if (!member) return next(new AppError('Member not found.', 404));

  member.role = req.body.role || member.role;
  await project.save();
  res.json({ success: true, data: project });
};

exports.removeMember = async (req, res, next) => {
  const project = await Project.findById(req.params.id);
  if (!project) return next(new AppError('Project not found.', 404));

  project.members = project.members.filter(m => m.user.toString() !== req.params.userId);
  await project.save();
  res.json({ success: true, message: 'Member removed.' });
};

// ── Dashboard stats ───────────────────────────────────────────────────────────
exports.getDashboardStats = async (req, res) => {
  const { ROLES } = require('../models/User');
  const matchUser = [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(req.user.role)
    ? {}
    : { $or: [{ owner: req.user._id }, { 'members.user': req.user._id }] };

  const [projectStats, taskStats, recentProjects] = await Promise.all([
    Project.aggregate([
      { $match: { isArchived: false, ...matchUser } },
      { $group: { _id: '$status', count: { $sum: 1 }, avgProgress: { $avg: '$progress' } } },
    ]),
    Task.aggregate([
      { $match: { isArchived: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Project.find({ isArchived: false, ...matchUser })
      .populate('owner', 'name avatar')
      .sort('-updatedAt')
      .limit(5)
      .select('name status progress startDate endDate priority'),
  ]);

  res.json({ success: true, data: { projectStats, taskStats, recentProjects } });
};
