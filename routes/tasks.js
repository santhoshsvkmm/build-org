const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/taskController');
const { protect, requireProjectAccess } = require('../middleware/auth');

router.use(protect);

router.get('/gantt/:projectId', ctrl.getGanttData);
router.patch('/bulk',           ctrl.bulkUpdateTasks);

router
  .route('/')
  .get(ctrl.getTasks)
  .post(ctrl.createTask);

router
  .route('/:id')
  .get(ctrl.getTask)
  .put(ctrl.updateTask)
  .patch(ctrl.updateTask)
  .delete(ctrl.deleteTask);

router.post('/:id/comments', ctrl.addComment);

module.exports = router;
