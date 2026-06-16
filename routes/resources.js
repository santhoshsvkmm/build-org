const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/resourceController');
const { protect, requirePermission } = require('../middleware/auth');

router.use(protect);

router.get('/summary',                     requirePermission('report:read'), ctrl.getResourceSummary);
router.get('/histogram',                   requirePermission('report:read'), ctrl.getResourceHistogram);
router.get('/jit-alerts',                  requirePermission('report:read'), ctrl.getJITAlerts);

// Labor
router.get('/labor',                       requirePermission('project:read'), ctrl.getLabor);
router.post('/labor',                      requirePermission('project:update'), ctrl.createLabor);
router.put('/labor/:id',                   requirePermission('project:update'), ctrl.updateLabor);
router.delete('/labor/:id',                requirePermission('project:update'), ctrl.deleteLabor);

// Equipment
router.get('/equipment',                   requirePermission('project:read'), ctrl.getEquipment);
router.post('/equipment',                  requirePermission('project:update'), ctrl.createEquipment);
router.put('/equipment/:id',               requirePermission('project:update'), ctrl.updateEquipment);
router.post('/equipment/:id/maintenance',  requirePermission('project:update'), ctrl.addMaintenanceLog);

// Materials
router.get('/materials',                   requirePermission('project:read'), ctrl.getMaterials);
router.post('/materials',                  requirePermission('project:update'), ctrl.createMaterial);
router.put('/materials/:id',               requirePermission('project:update'), ctrl.updateMaterial);
router.delete('/materials/:id',            requirePermission('project:update'), ctrl.deleteMaterial);
router.post('/materials/:id/po',           requirePermission('project:update'), ctrl.addPurchaseOrder);

// Allocations
router.get('/allocations',                 requirePermission('project:read'), ctrl.getAllocations);
router.post('/allocations',                requirePermission('project:update'), ctrl.createAllocation);
router.delete('/allocations/:id',          requirePermission('project:update'), ctrl.deleteAllocation);

module.exports = router;
