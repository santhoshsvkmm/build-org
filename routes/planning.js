const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/planningController');
const { protect, requirePermission } = require('../middleware/auth');

router.use(protect);

// Permits
router.get('/permits',                     requirePermission('project:read'), ctrl.getPermits);
router.post('/permits',                    requirePermission('project:update'), ctrl.createPermit);
router.put('/permits/:id',                 requirePermission('project:update'), ctrl.updatePermit);
router.patch('/permits/:id/checklist/:itemId', requirePermission('project:update'), ctrl.updateChecklistItem);
router.delete('/permits/:id',              requirePermission('project:update'), ctrl.deletePermit);

// RFIs
router.get('/rfis',                        requirePermission('task:read'), ctrl.getRFIs);
router.post('/rfis',                       requirePermission('task:create'), ctrl.createRFI);
router.put('/rfis/:id',                    requirePermission('task:update'), ctrl.updateRFI);
router.post('/rfis/:id/responses',         requirePermission('task:update'), ctrl.addRFIResponse);
router.delete('/rfis/:id',                 requirePermission('task:delete'), ctrl.deleteRFI);

// Change Orders
router.get('/change-orders',               requirePermission('project:read'), ctrl.getChangeOrders);
router.post('/change-orders',              requirePermission('project:update'), ctrl.createChangeOrder);
router.put('/change-orders/:id',           requirePermission('project:update'), ctrl.updateChangeOrder);

// Weather
router.get('/weather',                     requirePermission('project:read'), ctrl.getWeatherLogs);
router.post('/weather',                    requirePermission('project:update'), ctrl.createWeatherLog);
router.put('/weather/:id',                 requirePermission('project:update'), ctrl.updateWeatherLog);

// Lookahead
router.get('/lookahead',                   requirePermission('task:read'), ctrl.getLookahead);
router.post('/lookahead',                  requirePermission('task:create'), ctrl.createLookaheadTask);
router.put('/lookahead/:id',               requirePermission('task:update'), ctrl.updateLookaheadTask);
router.delete('/lookahead/:id',            requirePermission('task:delete'), ctrl.deleteLookaheadTask);
router.post('/lookahead/sync',             requirePermission('task:create'), ctrl.syncFromSchedule);

module.exports = router;
