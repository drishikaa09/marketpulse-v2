const express = require('express');
const {
  createTask,
  deleteTask,
  getTaskById,
  getTasks,
  updateTask,
  updateTaskStatus,
} = require('../controllers/taskController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();
const taskRoles = ['admin', 'sales_manager', 'sales_representative'];

router.get('/', authenticateToken, authorizeRoles(...taskRoles), getTasks);
router.post('/', authenticateToken, authorizeRoles(...taskRoles), createTask);
router.get('/:id', authenticateToken, authorizeRoles(...taskRoles), getTaskById);
router.put('/:id', authenticateToken, authorizeRoles(...taskRoles), updateTask);
router.patch(
  '/:id/status',
  authenticateToken,
  authorizeRoles(...taskRoles),
  updateTaskStatus
);
router.delete('/:id', authenticateToken, authorizeRoles(...taskRoles), deleteTask);

module.exports = router;
