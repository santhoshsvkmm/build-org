const { Labor, Equipment, Material, Allocation } = require('../models/Resource');
const AppError = require('../utils/AppError');

// ─── LABOR ────────────────────────────────────────────────────────────────────
exports.getLabor = async (req, res) => {
  const { trade, skill, isActive = 'true', projectId } = req.query;
  const filter = {};
  if (trade) filter.trade = trade;
  if (isActive !== undefined) filter.isActive = isActive === 'true';
  if (projectId) filter.currentProject = projectId;
  if (skill) filter.skills = { $in: [skill] };
  const labor = await Labor.find(filter).populate('currentProject','name').sort('name');
  res.json({ success: true, data: labor });
};

exports.createLabor = async (req, res) => {
  const labor = await Labor.create(req.body);
  res.status(201).json({ success: true, data: labor });
};

exports.updateLabor = async (req, res, next) => {
  const labor = await Labor.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!labor) return next(new AppError('Labor record not found.', 404));
  res.json({ success: true, data: labor });
};

exports.deleteLabor = async (req, res, next) => {
  const labor = await Labor.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
  if (!labor) return next(new AppError('Labor record not found.', 404));
  res.json({ success: true, message: 'Labor deactivated.' });
};

// ─── EQUIPMENT ────────────────────────────────────────────────────────────────
exports.getEquipment = async (req, res) => {
  const { status, category, projectId } = req.query;
  const filter = { isActive: true };
  if (status) filter.status = status;
  if (category) filter.category = category;
  if (projectId) filter.currentProject = projectId;
  const equipment = await Equipment.find(filter).populate('currentProject','name').sort('name');
  res.json({ success: true, data: equipment });
};

exports.createEquipment = async (req, res) => {
  const eq = await Equipment.create(req.body);
  res.status(201).json({ success: true, data: eq });
};

exports.updateEquipment = async (req, res, next) => {
  const eq = await Equipment.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (!eq) return next(new AppError('Equipment not found.', 404));
  res.json({ success: true, data: eq });
};

exports.addMaintenanceLog = async (req, res, next) => {
  const eq = await Equipment.findById(req.params.id);
  if (!eq) return next(new AppError('Equipment not found.', 404));
  eq.maintenanceLogs.push(req.body);
  if (req.body.status === 'scheduled' || req.body.status === 'in_progress') {
    eq.status = 'maintenance';
  }
  if (req.body.nextDueDate) eq.nextMaintenanceDate = req.body.nextDueDate;
  await eq.save();
  res.json({ success: true, data: eq });
};

// ─── MATERIALS ────────────────────────────────────────────────────────────────
exports.getMaterials = async (req, res) => {
  const { projectId, phase, procurementStatus, category } = req.query;
  const filter = {};
  if (projectId) filter.project = projectId;
  if (phase) filter.phase = phase;
  if (procurementStatus) filter.procurementStatus = procurementStatus;
  if (category) filter.category = category;
  const materials = await Material.find(filter).populate('linkedTask','name status').sort('category');
  res.json({ success: true, data: materials });
};

exports.createMaterial = async (req, res) => {
  // Compute order-by-date if requiredByDate and leadTimeDays given
  const body = { ...req.body };
  if (body.requiredByDate && body.leadTimeDays) {
    const req_date = new Date(body.requiredByDate);
    body.orderByDate = new Date(req_date.getTime() - body.leadTimeDays * 86400000);
  }
  const mat = await Material.create(body);
  res.status(201).json({ success: true, data: mat });
};

exports.updateMaterial = async (req, res, next) => {
  const mat = await Material.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (!mat) return next(new AppError('Material not found.', 404));
  res.json({ success: true, data: mat });
};

exports.deleteMaterial = async (req, res, next) => {
  const mat = await Material.findByIdAndDelete(req.params.id);
  if (!mat) return next(new AppError('Material not found.', 404));
  res.json({ success: true, message: 'Material deleted.' });
};

exports.addPurchaseOrder = async (req, res, next) => {
  const mat = await Material.findById(req.params.id);
  if (!mat) return next(new AppError('Material not found.', 404));
  mat.purchaseOrders.push(req.body);
  mat.quantityOrdered += req.body.orderedQty || 0;
  if (mat.quantityOrdered > 0) mat.procurementStatus = 'ordered';
  await mat.save();
  res.json({ success: true, data: mat });
};

// ─── JIT ALERTS ───────────────────────────────────────────────────────────────
exports.getJITAlerts = async (req, res) => {
  const { projectId } = req.query;
  const filter = { procurementStatus: 'not_ordered' };
  if (projectId) filter.project = projectId;
  const today = new Date();
  const alertDate = new Date(today.getTime() + 14 * 86400000); // 14 days ahead
  filter.orderByDate = { $lte: alertDate };
  const materials = await Material.find(filter).populate('linkedTask','name startDate');
  res.json({ success: true, data: materials });
};

// ─── ALLOCATIONS & CONFLICT DETECTION ────────────────────────────────────────
exports.getAllocations = async (req, res) => {
  const { projectId, resourceType, resourceId } = req.query;
  const filter = {};
  if (projectId) filter.project = projectId;
  if (resourceType) filter.resourceType = resourceType;
  if (resourceId) filter.resourceId = resourceId;
  const allocs = await Allocation.find(filter).populate('project','name').populate('task','name');
  res.json({ success: true, data: allocs });
};

exports.createAllocation = async (req, res, next) => {
  // Check for conflicts
  const { resourceId, startDate, endDate, resourceType } = req.body;
  const conflict = await Allocation.findOne({
    resourceId,
    $or: [
      { startDate: { $lte: new Date(endDate) }, endDate: { $gte: new Date(startDate) } },
    ],
    _id: { $ne: req.params?.id },
  });

  const alloc = await Allocation.create({
    ...req.body,
    hasConflict: !!conflict,
  });

  if (conflict) {
    return res.status(201).json({
      success: true, data: alloc,
      warning: `⚠ Resource conflict detected with allocation on ${conflict.project}`,
      conflict,
    });
  }
  res.status(201).json({ success: true, data: alloc });
};

exports.deleteAllocation = async (req, res, next) => {
  const alloc = await Allocation.findByIdAndDelete(req.params.id);
  if (!alloc) return next(new AppError('Allocation not found.', 404));
  res.json({ success: true, message: 'Allocation removed.' });
};

// Resource histogram (workload by date range)
exports.getResourceHistogram = async (req, res) => {
  const { resourceType, startDate, endDate } = req.query;
  const filter = {};
  if (resourceType) filter.resourceType = resourceType;
  if (startDate && endDate) filter.startDate = { $lte: new Date(endDate) }, filter.endDate = { $gte: new Date(startDate) };
  const allocs = await Allocation.find(filter).populate('project','name').populate('task','name');

  // Group by resourceId and detect conflicts
  const byResource = {};
  allocs.forEach(a => {
    const key = a.resourceId.toString();
    if (!byResource[key]) byResource[key] = { allocations: [], conflicts: [] };
    byResource[key].allocations.push(a);
  });

  // Detect overlaps
  Object.keys(byResource).forEach(key => {
    const arr = byResource[key].allocations.sort((a, b) => a.startDate - b.startDate);
    for (let i = 0; i < arr.length - 1; i++) {
      if (arr[i].endDate >= arr[i+1].startDate) {
        byResource[key].conflicts.push({ a: arr[i]._id, b: arr[i+1]._id });
      }
    }
  });

  res.json({ success: true, data: byResource });
};

// ─── RESOURCE SUMMARY ─────────────────────────────────────────────────────────
exports.getResourceSummary = async (req, res) => {
  const [
    totalLabor, availableLabor, totalEquipment, equipmentByStatus,
    jitAlerts, maintenanceDue,
  ] = await Promise.all([
    Labor.countDocuments({ isActive: true }),
    Labor.countDocuments({ isActive: true, currentProject: null }),
    Equipment.countDocuments({ isActive: true }),
    Equipment.aggregate([{ $match: { isActive: true } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Material.countDocuments({ procurementStatus: 'not_ordered', orderByDate: { $lte: new Date(Date.now() + 14*86400000) } }),
    Equipment.countDocuments({ nextMaintenanceDate: { $lte: new Date(Date.now() + 7*86400000) }, status: { $ne: 'maintenance' } }),
  ]);
  res.json({ success: true, data: { totalLabor, availableLabor, totalEquipment, equipmentByStatus, jitAlerts, maintenanceDue } });
};
