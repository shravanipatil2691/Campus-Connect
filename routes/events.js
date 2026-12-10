const express = require('express');
const router = express.Router();
const eventsController = require('../controllers/eventsController');

// Publicly readable (published events)
router.get('/', eventsController.getEvents);
router.get('/:id', eventsController.getEventDetail);
router.get('/:id/ics', eventsController.downloadICS);

module.exports = router;
