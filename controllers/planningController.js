const { Permit } = require('../models/Permit');
const { RFI } = require('../models/RFI');
const { ChangeOrder } = require('../models/ChangeOrder');
const { WeatherLog } = require('../models/WeatherLog');
const { LookaheadTask } = require('../models/LookaheadTask');
const { Task } = require('../models/Task');
const AppError = require('../utils/AppError');

// ─── PERMITS ─────────────────────────────────────────────────────────────────
exports.getPermits = async (req, res) => {
  const { projectId, status, type } = req.query;
  const filter = {};
  if (projectId) filter.project = projectId;
  if (status) filter.status = status;
  if (type) filter.type = type;
  const permits = await Permit.find(filter).populate('assignedTo','name email').populate('createdBy','name').sort('-createdAt');
  res.json({ success: true, data: permits });
};

exports.createPermit = async (req, res) => {
  const permit = await Permit.create({ ...req.body, createdBy: req.user._id });
  res.status(201).json({ success: true, data: permit });
};

exports.updatePermit = async (req, res, next) => {
  const permit = await Permit.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!permit) return next(new AppError('Permit not found.', 404));
  res.json({ success: true, data: permit });
};

exports.updateChecklistItem = async (req, res, next) => {
  const permit = await Permit.findById(req.params.id);
  if (!permit) return next(new AppError('Permit not found.', 404));
  const item = permit.checklist.id(req.params.itemId);
  if (!item) return next(new AppError('Checklist item not found.', 404));
  item.checked = req.body.checked;
  if (req.body.checked) { item.checkedBy = req.user._id; item.checkedAt = new Date(); }
  if (req.body.notes) item.notes = req.body.notes;
  await permit.save();
  res.json({ success: true, data: permit });
};

exports.deletePermit = async (req, res, next) => {
  const permit = await Permit.findByIdAndDelete(req.params.id);
  if (!permit) return next(new AppError('Permit not found.', 404));
  res.json({ success: true, message: 'Permit deleted.' });
};

// ─── RFIs ─────────────────────────────────────────────────────────────────────
exports.getRFIs = async (req, res) => {
  const { projectId, status, priority } = req.query;
  const filter = {};
  if (projectId) filter.project = projectId;
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  const rfis = await RFI.find(filter)
    .populate('submittedBy','name avatar').populate('assignedTo','name')
    .sort('-createdAt');
  res.json({ success: true, data: rfis });
};

exports.createRFI = async (req, res) => {
  // Auto-number
  const count = await RFI.countDocuments({ project: req.body.project });
  const rfi = await RFI.create({ ...req.body, rfiNumber: `RFI-${String(count+1).padStart(4,'0')}`, submittedBy: req.user._id });
  await rfi.populate('submittedBy','name avatar');
  res.status(201).json({ success: true, data: rfi });
};

exports.updateRFI = async (req, res, next) => {
  const rfi = await RFI.findById(req.params.id);
  if (!rfi) return next(new AppError('RFI not found.', 404));
  Object.assign(rfi, req.body);
  if (req.body.status === 'closed' && !rfi.closedAt) { rfi.closedAt = new Date(); rfi.closedBy = req.user._id; }
  if (req.body.status === 'answered' && !rfi.answeredAt) rfi.answeredAt = new Date();
  await rfi.save();
  await rfi.populate('submittedBy','name avatar');
  res.json({ success: true, data: rfi });
};

exports.addRFIResponse = async (req, res, next) => {
  const rfi = await RFI.findById(req.params.id);
  if (!rfi) return next(new AppError('RFI not found.', 404));
  rfi.responses.push({ author: req.user._id, text: req.body.text, attachments: req.body.attachments || [] });
  if (rfi.status === 'open') rfi.status = 'pending_review';
  await rfi.save();
  await rfi.populate('responses.author','name avatar');
  res.json({ success: true, data: rfi });
};

exports.deleteRFI = async (req, res, next) => {
  const rfi = await RFI.findByIdAndDelete(req.params.id);
  if (!rfi) return next(new AppError('RFI not found.', 404));
  res.json({ success: true, message: 'RFI deleted.' });
};

// ─── CHANGE ORDERS ────────────────────────────────────────────────────────────
exports.getChangeOrders = async (req, res) => {
  const { projectId, status } = req.query;
  const filter = {};
  if (projectId) filter.project = projectId;
  if (status) filter.status = status;
  const cos = await ChangeOrder.find(filter)
    .populate('submittedBy','name').populate('approvedBy','name')
    .sort('-createdAt');
  res.json({ success: true, data: cos });
};

exports.createChangeOrder = async (req, res) => {
  const count = await ChangeOrder.countDocuments({ project: req.body.project });
  const co = await ChangeOrder.create({
    ...req.body,
    coNumber: `CO-${String(count+1).padStart(4,'0')}`,
    submittedBy: req.user._id,
  });
  res.status(201).json({ success: true, data: co });
};

exports.updateChangeOrder = async (req, res, next) => {
  const co = await ChangeOrder.findById(req.params.id);
  if (!co) return next(new AppError('Change order not found.', 404));
  if (req.body.status === 'approved' && co.status !== 'approved') {
    co.approvedBy = req.user._id;
    co.approvedAt = new Date();
    // If schedule recalculation requested, push schedule impact to linked tasks
    if (co.recalculateSchedule && co.scheduleImpactDays && co.linkedTasks?.length) {
      for (const taskId of co.linkedTasks) {
        const task = await Task.findById(taskId);
        if (task) {
          task.endDate = new Date(task.endDate.getTime() + co.scheduleImpactDays * 86400000);
          task.revisions.push({ revisedBy: req.user._id, field: 'endDate', oldValue: task.endDate, newValue: task.endDate, reason: `CO: ${co.coNumber}` });
          await task.save();
        }
      }
    }
  }
  Object.assign(co, req.body);
  await co.save();
  await co.populate('submittedBy','name');
  res.json({ success: true, data: co });
};

// ─── WEATHER LOG ──────────────────────────────────────────────────────────────
exports.getWeatherLogs = async (req, res) => {
  const { projectId, limit = 30 } = req.query;
  const filter = {};
  if (projectId) filter.project = projectId;
  const logs = await WeatherLog.find(filter).populate('loggedBy','name').sort('-date').limit(parseInt(limit));
  res.json({ success: true, data: logs });
};

exports.createWeatherLog = async (req, res) => {
  const log = await WeatherLog.create({ ...req.body, loggedBy: req.user._id });
  await log.populate('loggedBy','name');
  res.status(201).json({ success: true, data: log });
};

exports.updateWeatherLog = async (req, res, next) => {
  const log = await WeatherLog.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (!log) return next(new AppError('Weather log not found.', 404));
  res.json({ success: true, data: log });
};

// ─── LOOKAHEAD ────────────────────────────────────────────────────────────────
exports.getLookahead = async (req, res) => {
  const { projectId, weeks = 3, startDate } = req.query;
  const filter = { project: projectId };
  if (startDate) {
    const start = new Date(startDate);
    const end = new Date(start); end.setDate(end.getDate() + parseInt(weeks) * 7);
    filter.plannedDate = { $gte: start, $lte: end };
  }
  const tasks = await LookaheadTask.find(filter)
    .populate('assignedTo','name avatar').populate('sourceTask','name status progress')
    .sort('plannedDate');
  res.json({ success: true, data: tasks });
};

exports.createLookaheadTask = async (req, res) => {
  const task = await LookaheadTask.create(req.body);
  await task.populate('assignedTo','name avatar');
  res.status(201).json({ success: true, data: task });
};

exports.updateLookaheadTask = async (req, res, next) => {
  const task = await LookaheadTask.findByIdAndUpdate(req.params.id, req.body, { new: true })
    .populate('assignedTo','name avatar');
  if (!task) return next(new AppError('Lookahead task not found.', 404));
  res.json({ success: true, data: task });
};

exports.deleteLookaheadTask = async (req, res, next) => {
  const task = await LookaheadTask.findByIdAndDelete(req.params.id);
  if (!task) return next(new AppError('Lookahead task not found.', 404));
  res.json({ success: true, message: 'Task deleted.' });
};

// Sync from master schedule
exports.syncFromSchedule = async (req, res) => {
  const { projectId, weeks = 3 } = req.body;
  const start = new Date();
  const end = new Date(); end.setDate(end.getDate() + parseInt(weeks) * 7);

  const masterTasks = await Task.find({
    project: projectId, isArchived: false,
    startDate: { $gte: start, $lte: end },
    status: { $nin: ['completed','cancelled'] },
  }).limit(100);

  let created = 0;
  for (const mt of masterTasks) {
    const exists = await LookaheadTask.findOne({ sourceTask: mt._id, project: projectId });
    if (!exists) {
      await LookaheadTask.create({
        project: projectId, sourceTask: mt._id,
        title: mt.name, plannedDate: mt.startDate,
        duration: Math.ceil((mt.endDate - mt.startDate) / 86400000),
        status: 'backlog', priority: mt.priority,
      });
      created++;
    }
  }
  res.json({ success: true, message: `Synced ${created} tasks from master schedule.` });
};
