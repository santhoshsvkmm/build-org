const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/projectController');
const { protect, authorize, requireProjectAccess } = require('../middleware/auth');

router.use(protect);

router.get('/dashboard', ctrl.getDashboardStats);

router
  .route('/')
  .get(ctrl.getProjects)
  .post(authorize('super_admin', 'admin', 'project_manager'), ctrl.createProject);

router
  .route('/:id')
  .get(requireProjectAccess('viewer'), ctrl.getProject)
  .put(requireProjectAccess('manager'), ctrl.updateProject)
  .delete(authorize('super_admin', 'admin'), ctrl.deleteProject);

// Phases
router.post('/:id/phases',                  requireProjectAccess('manager'), ctrl.addPhase);
router.put('/:id/phases/:phaseId',          requireProjectAccess('manager'), ctrl.updatePhase);
router.delete('/:id/phases/:phaseId',       requireProjectAccess('manager'), ctrl.deletePhase);

// Members
router.post('/:id/members',                 requireProjectAccess('manager'), ctrl.addMember);
router.put('/:id/members/:userId',          requireProjectAccess('manager'), ctrl.updateMember);
router.delete('/:id/members/:userId',       requireProjectAccess('manager'), ctrl.removeMember);

module.exports = router;
