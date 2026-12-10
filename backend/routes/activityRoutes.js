const express = require('express');
const { listActivities, recordActivity } = require('../controllers/activityController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { requireTrackingKey } = require('../middleware/trackingKeyMiddleware');

const router = express.Router();

router.post('/', requireTrackingKey, recordActivity);
router.get('/', authenticateToken, listActivities);

module.exports = router;
