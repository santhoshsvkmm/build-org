const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/roleController');
const { protect, requirePermission, authorize } = require('../middleware/auth');

router.use(protect);

router.get('/permissions', requirePermission('role:read'), ctrl.getAllPermissions);

router.route('/')
  .get(requirePermission('role:read'), ctrl.getRoles)
  .post(requirePermission('role:create'), ctrl.createRole);

router.route('/:id')
  .get(requirePermission('role:read'), ctrl.getRole)
  .put(requirePermission('role:update'), ctrl.updateRole)
  .delete(requirePermission('role:delete'), ctrl.deleteRole);

router.post('/:id/duplicate', requirePermission('role:create'), ctrl.duplicateRole);
router.get('/:id/users',      requirePermission('role:read'),   ctrl.getRoleUsers);

module.exports = router;
