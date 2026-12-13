const express = require('express');
const { companySummary, assistant, search } = require('../controllers/aiController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { aiRateLimit } = require('../middleware/aiRateLimitMiddleware');

const router = express.Router();
const aiRoles = ['admin', 'sales_manager', 'sales_representative'];
const companyRoles = [...aiRoles, 'marketing_manager'];

router.post('/company-summary', authenticateToken, authorizeRoles(...companyRoles), aiRateLimit, companySummary);
router.post('/assistant', authenticateToken, authorizeRoles(...aiRoles), aiRateLimit, assistant);
router.post('/search', authenticateToken, authorizeRoles(...companyRoles), aiRateLimit, search);

module.exports = router;
