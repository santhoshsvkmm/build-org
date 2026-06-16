const { Task } = require('../models/Task');
const { Project } = require('../models/Project');
const AppError = require('../utils/AppError');

// ── List tasks ────────────────────────────────────────────────────────────────
exports.getTasks = async (req, res) => {
  const { projectId, status, priority, assignedTo, phase, page = 1, limit = 50 } = req.query;

  const filter = { isArchived: false };
  if (projectId) filter.project = projectId;
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (assignedTo) filter.assignedTo = assignedTo;
  if (phase) filter.phase = phase;

  const skip = (parseInt(page) - 1) * parseInt(limit);
  const [tasks, total] = await Promise.all([
    Task.find(filter)
      .populate('assignedTo', 'name email avatar')
      .populate('createdBy', 'name email')
      .populate('dependencies', 'name status progress')
      .skip(skip)
      .limit(parseInt(limit))
      .sort('startDate'),
    Task.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: tasks,
    pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) },
  });
};

// ── Get single task ───────────────────────────────────────────────────────────
exports.getTask = async (req, res, next) => {
  const task = await Task.findById(req.params.id)
    .populate('assignedTo', 'name email avatar role')
    .populate('createdBy', 'name email')
    .populate('dependencies', 'name status progress startDate endDate')
    .populate('comments.author', 'name avatar')
    .populate('revisions.revisedBy', 'name email');

  if (!task) return next(new AppError('Task not found.', 404));
  res.json({ success: true, data: task });
};

// ── Create task ───────────────────────────────────────────────────────────────
exports.createTask = async (req, res, next) => {
  const project = await Project.findById(req.body.project);
  if (!project) return next(new AppError('Project not found.', 404));

  // Resolve phaseName from phase id
  if (req.body.phase) {
    const phase = project.phases.id(req.body.phase);
    if (phase) req.body.phaseName = phase.name;
  }

  const task = await Task.create({ ...req.body, createdBy: req.user._id });
  await task.populate('assignedTo', 'name email avatar');
  res.status(201).json({ success: true, data: task });
};

// ── Update task ───────────────────────────────────────────────────────────────
exports.updateTask = async (req, res, next) => {
  const task = await Task.findById(req.params.id);
  if (!task) return next(new AppError('Task not found.', 404));

  // Record revisions for key fields
  const trackedFields = ['startDate', 'endDate', 'status', 'progress', 'assignedTo'];
  const revisions = [];

  trackedFields.forEach((field) => {
    if (req.body[field] !== undefined) {
      const oldVal = task[field];
      const newVal = req.body[field];
      const changed = JSON.stringify(oldVal) !== JSON.stringify(newVal);
      if (changed) {
        revisions.push({
          revisedBy: req.user._id,
          field,
          oldValue: oldVal,
          newValue: newVal,
          reason: req.body.revisionReason || '',
        });
      }
    }
  });

  if (revisions.length) task.revisions.push(...revisions);

  Object.assign(task, req.body);
  await task.save();

  // Recalculate parent project phase progress
  if (task.phase) {
    const project = await Project.findById(task.project);
    if (project) {
      const phaseTasks = await Task.find({ project: task.project, phase: task.phase, isArchived: false });
      if (phaseTasks.length) {
        const avg = phaseTasks.reduce((s, t) => s + t.progress, 0) / phaseTasks.length;
        const phase = project.phases.id(task.phase);
        if (phase) {
          phase.progress = Math.round(avg);
          phase.status = avg === 100 ? 'completed' : avg > 0 ? 'in_progress' : 'not_started';
        }
        project.recalculateProgress();
        await project.save();
      }
    }
  }

  await task.populate('assignedTo', 'name email avatar');
  res.json({ success: true, data: task });
};

// ── Delete task ───────────────────────────────────────────────────────────────
exports.deleteTask = async (req, res, next) => {
  const task = await Task.findByIdAndUpdate(req.params.id, { isArchived: true }, { new: true });
  if (!task) return next(new AppError('Task not found.', 404));
  res.json({ success: true, message: 'Task archived successfully.' });
};

// ── Bulk update tasks ─────────────────────────────────────────────────────────
exports.bulkUpdateTasks = async (req, res, next) => {
  const { taskIds, updates } = req.body;
  if (!taskIds?.length) return next(new AppError('No task IDs provided.', 400));

  await Task.updateMany({ _id: { $in: taskIds } }, { $set: updates });
  res.json({ success: true, message: `${taskIds.length} tasks updated.` });
};

// ── Add comment ───────────────────────────────────────────────────────────────
exports.addComment = async (req, res, next) => {
  const task = await Task.findById(req.params.id);
  if (!task) return next(new AppError('Task not found.', 404));

  task.comments.push({ author: req.user._id, text: req.body.text });
  await task.save();
  await task.populate('comments.author', 'name avatar');
  res.status(201).json({ success: true, data: task.comments });
};

// ── Gantt data: all tasks for a project, structured by phase ─────────────────
exports.getGanttData = async (req, res, next) => {
  const { projectId } = req.params;
  const project = await Project.findById(projectId).lean();
  if (!project) return next(new AppError('Project not found.', 404));

  const tasks = await Task.find({ project: projectId, isArchived: false })
    .populate('assignedTo', 'name avatar')
    .sort('startDate')
    .lean({ virtuals: true });

  // Group tasks by phase
  const phaseMap = {};
  project.phases.forEach((p) => {
    phaseMap[p._id.toString()] = { ...p, tasks: [] };
  });

  const unphased = [];
  tasks.forEach((t) => {
    const key = t.phase?.toString();
    if (key && phaseMap[key]) {
      phaseMap[key].tasks.push(t);
    } else {
      unphased.push(t);
    }
  });

  res.json({
    success: true,
    data: {
      project,
      phases: Object.values(phaseMap),
      unphased,
    },
  });
};
