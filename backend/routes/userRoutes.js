const express = require('express');
const {
  createUser,
  deactivateUser,
  getMe,
  getUserById,
  getUsers,
  updateMe,
  updateMyPassword,
  updateUser,
} = require('../controllers/userController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();
const authenticate = authenticateToken;
const adminOnly = [authenticateToken, authorizeRoles('admin')];

router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, updateMe);
router.patch('/me/password', authenticate, updateMyPassword);

router.get('/', ...adminOnly, getUsers);
router.post('/', ...adminOnly, createUser);
router.get('/:id', ...adminOnly, getUserById);
router.put('/:id', ...adminOnly, updateUser);
router.patch('/:id/deactivate', ...adminOnly, deactivateUser);

module.exports = router;
