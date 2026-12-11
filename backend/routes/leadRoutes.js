const express = require('express');
const {
  addLeadNote,
  createLead,
  getLeads,
  updateLead,
  updateLeadStatus,
} = require('../controllers/leadController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();
const leadRoles = ['admin', 'sales_manager', 'sales_representative'];

router.get('/', authenticateToken, authorizeRoles(...leadRoles), getLeads);
router.post('/', authenticateToken, authorizeRoles(...leadRoles), createLead);
router.put('/:id/status', authenticateToken, authorizeRoles(...leadRoles), updateLeadStatus);
router.post('/:id/notes', authenticateToken, authorizeRoles(...leadRoles), addLeadNote);
router.put('/:id', authenticateToken, authorizeRoles(...leadRoles), updateLead);

module.exports = router;
