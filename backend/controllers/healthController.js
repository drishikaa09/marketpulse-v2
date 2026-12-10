/**
 * Return API health status.
 */
const getHealthStatus = (req, res) => {
  res.status(200).json({
    success: true,
    message: 'MarketPulse API is running',
  });
};

module.exports = {
  getHealthStatus,
};
