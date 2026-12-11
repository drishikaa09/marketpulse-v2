const express = require('express');
const { createContact, getContacts } = require('../controllers/contactController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();
const contactRoles = [
  'admin',
  'sales_manager',
  'sales_representative',
  'marketing_manager',
];

router.get('/', authenticateToken, authorizeRoles(...contactRoles), getContacts);
router.post(
  '/',
  authenticateToken,
  authorizeRoles('admin', 'sales_manager', 'sales_representative'),
  createContact
);

module.exports = router;
