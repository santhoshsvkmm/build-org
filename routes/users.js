const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/userController');
const { protect, requirePermission, requireAnyPermission } = require('../middleware/auth');

router.use(protect);

router.get('/stats',       requirePermission('user:read'),   ctrl.getUserStats);
router.get('/audit-logs',  requirePermission('system:audit_logs'), ctrl.getAuditLogs);

router.route('/')
  .get(requirePermission('user:read'),   ctrl.getUsers)
  .post(requirePermission('user:create'), ctrl.createUser);

router.route('/:id')
  .get(requirePermission('user:read'),   ctrl.getUser)
  .put(requirePermission('user:update'), ctrl.updateUser)
  .delete(requirePermission('user:delete'), ctrl.deleteUser);

router.patch('/:id/toggle-status', requirePermission('user:update'),       ctrl.toggleStatus);
router.post('/:id/reset-password', requirePermission('user:update'),       ctrl.resetPassword);

module.exports = router;
