const express = require('express');
const {
  createCompany,
  deleteCompany,
  getCompanies,
  getCompanyById,
  updateCompany,
} = require('../controllers/companyController');
const { getCompanyIntent } = require('../controllers/activityController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();

router.get('/', authenticateToken, getCompanies);
router.get('/:id/intent', authenticateToken, getCompanyIntent);
router.get('/:id', authenticateToken, getCompanyById);
router.post('/', authenticateToken, authorizeRoles('admin', 'sales_manager'), createCompany);
router.put('/:id', authenticateToken, authorizeRoles('admin', 'sales_manager'), updateCompany);
router.delete('/:id', authenticateToken, authorizeRoles('admin'), deleteCompany);

module.exports = router;
