const analyticsService = require('../services/analyticsService');

const getDashboard = async (req, res) => {
  const dashboard = await analyticsService.getDashboard(req.user);
  return res.status(200).json({
    success: true,
    data: dashboard,
  });
};

module.exports = { getDashboard };
