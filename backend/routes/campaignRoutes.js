const express = require('express');
const {
  addCampaignCompanies,
  createCampaign,
  deleteCampaign,
  getCampaignAnalytics,
  getCampaignById,
  getCampaignCompanies,
  getCampaignMatches,
  getCampaigns,
  removeCampaignCompany,
  updateCampaign,
} = require('../controllers/campaignController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();
const readCampaignRoles = ['admin', 'marketing_manager', 'sales_manager'];
const writeCampaignRoles = ['admin', 'marketing_manager'];

router.get('/', authenticateToken, authorizeRoles(...readCampaignRoles), getCampaigns);
router.post('/', authenticateToken, authorizeRoles(...writeCampaignRoles), createCampaign);
router.get('/:id/matches', authenticateToken, authorizeRoles(...readCampaignRoles), getCampaignMatches);
router.get('/:id/companies', authenticateToken, authorizeRoles(...readCampaignRoles), getCampaignCompanies);
router.post('/:id/companies', authenticateToken, authorizeRoles(...writeCampaignRoles), addCampaignCompanies);
router.delete(
  '/:id/companies/:companyId',
  authenticateToken,
  authorizeRoles(...writeCampaignRoles),
  removeCampaignCompany
);
router.get('/:id/analytics', authenticateToken, authorizeRoles(...readCampaignRoles), getCampaignAnalytics);
router.get('/:id', authenticateToken, authorizeRoles(...readCampaignRoles), getCampaignById);
router.put('/:id', authenticateToken, authorizeRoles(...writeCampaignRoles), updateCampaign);
router.delete('/:id', authenticateToken, authorizeRoles(...writeCampaignRoles), deleteCampaign);

module.exports = router;
