const { Project } = require('../models/Project');
const { Task } = require('../models/Task');
const { User } = require('../models/User');
const { ROLES } = require('../models/User');

const isAdmin = (user) => [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(user.role);

// ── Overall summary report ────────────────────────────────────────────────────
exports.getSummaryReport = async (req, res) => {
  const projectFilter = isAdmin(req.user)
    ? { isArchived: false }
    : { isArchived: false, $or: [{ owner: req.user._id }, { 'members.user': req.user._id }] };

  const [
    projectCount,
    projectsByStatus,
    tasksByStatus,
    atRiskTasks,
    delayedTasks,
    upcomingDeadlines,
    workerStats,
  ] = await Promise.all([
    Project.countDocuments(projectFilter),

    Project.aggregate([
      { $match: projectFilter },
      { $group: { _id: '$status', count: { $sum: 1 }, avgProgress: { $avg: '$progress' } } },
    ]),

    Task.aggregate([
      { $match: { isArchived: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),

    Task.find({ status: 'at_risk', isArchived: false })
      .populate('project', 'name')
      .populate('assignedTo', 'name')
      .limit(10)
      .sort('endDate'),

    Task.find({ status: 'delayed', isArchived: false })
      .populate('project', 'name')
      .populate('assignedTo', 'name')
      .limit(10)
      .sort('endDate'),

    Task.find({
      isArchived: false,
      status: { $nin: ['completed', 'cancelled'] },
      endDate: { $gte: new Date(), $lte: new Date(Date.now() + 7 * 86400000) },
    })
      .populate('project', 'name')
      .populate('assignedTo', 'name')
      .sort('endDate')
      .limit(15),

    User.aggregate([
      { $group: { _id: '$role', count: { $sum: 1 }, active: { $sum: { $cond: ['$isActive', 1, 0] } } } },
    ]),
  ]);

  res.json({
    success: true,
    data: {
      projectCount,
      projectsByStatus,
      tasksByStatus,
      atRiskTasks,
      delayedTasks,
      upcomingDeadlines,
      workerStats,
      generatedAt: new Date(),
    },
  });
};

// ── Project-level report ──────────────────────────────────────────────────────
exports.getProjectReport = async (req, res, next) => {
  const { projectId } = req.params;
  const AppError = require('../utils/AppError');

  const project = await Project.findById(projectId)
    .populate('owner', 'name email')
    .populate('members.user', 'name email role');
  if (!project) return next(new AppError('Project not found.', 404));

  const [tasksByPhase, tasksByStatus, tasksByPriority, recentRevisions] = await Promise.all([
    Task.aggregate([
      { $match: { project: project._id, isArchived: false } },
      { $group: { _id: '$phaseName', count: { $sum: 1 }, avgProgress: { $avg: '$progress' }, totalCostEstimate: { $sum: '$costEstimate' }, totalCostActual: { $sum: '$costActual' } } },
    ]),
    Task.aggregate([
      { $match: { project: project._id, isArchived: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Task.aggregate([
      { $match: { project: project._id, isArchived: false } },
      { $group: { _id: '$priority', count: { $sum: 1 } } },
    ]),
    Task.find({ project: project._id, 'revisions.0': { $exists: true } })
      .populate('revisions.revisedBy', 'name')
      .select('name revisions')
      .sort('-updatedAt')
      .limit(20),
  ]);

  const totalTasks = await Task.countDocuments({ project: project._id, isArchived: false });
  const completedTasks = await Task.countDocuments({ project: project._id, status: 'completed', isArchived: false });

  res.json({
    success: true,
    data: {
      project,
      totalTasks,
      completedTasks,
      completionRate: totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0,
      tasksByPhase,
      tasksByStatus,
      tasksByPriority,
      recentRevisions,
      generatedAt: new Date(),
    },
  });
};

// ── Schedule variance report ──────────────────────────────────────────────────
exports.getScheduleVariance = async (req, res) => {
  const { projectId } = req.query;
  const filter = { isArchived: false, baselineEndDate: { $exists: true } };
  if (projectId) filter.project = projectId;

  const tasks = await Task.find(filter)
    .populate('project', 'name')
    .populate('assignedTo', 'name')
    .lean({ virtuals: true });

  const withVariance = tasks
    .map((t) => ({
      ...t,
      delayDays: Math.ceil((new Date(t.endDate) - new Date(t.baselineEndDate)) / 86400000),
    }))
    .filter((t) => t.delayDays !== 0)
    .sort((a, b) => b.delayDays - a.delayDays);

  res.json({ success: true, data: withVariance });
};
