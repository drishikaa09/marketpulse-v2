const express = require('express');
const { applyServerTrackingKey, trackDemoActivity } = require('../controllers/demoController');

const router = express.Router();
router.post('/track', applyServerTrackingKey, trackDemoActivity);

module.exports = router;
