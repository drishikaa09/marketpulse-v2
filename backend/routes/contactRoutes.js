const express = require('express');
const {
  createContact,
  deleteContact,
  getContactById,
  getContacts,
  updateContact,
} = require('../controllers/contactController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();
const contactRoles = [
  'admin',
  'sales_manager',
  'sales_representative',
  'marketing_manager',
];
const writeContactRoles = ['admin', 'sales_manager', 'sales_representative'];

router.get('/', authenticateToken, authorizeRoles(...contactRoles), getContacts);
router.get('/:id', authenticateToken, authorizeRoles(...contactRoles), getContactById);
router.post('/', authenticateToken, authorizeRoles(...writeContactRoles), createContact);
router.put('/:id', authenticateToken, authorizeRoles(...writeContactRoles), updateContact);
router.delete('/:id', authenticateToken, authorizeRoles(...writeContactRoles), deleteContact);

module.exports = router;
