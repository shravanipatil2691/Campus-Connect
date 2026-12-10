const express = require('express');
const router = express.Router();
const apiController = require('../controllers/apiController');
const { isAuthenticated } = require('../middleware/auth');

router.get('/search', isAuthenticated, apiController.ajaxSearch);
router.get('/notifications', isAuthenticated, apiController.getNotifications);
router.post('/notifications/read-all', isAuthenticated, apiController.markNotificationsRead);
router.post('/bookmark/:id', isAuthenticated, apiController.toggleBookmark);
router.post('/rsvp/:id', isAuthenticated, apiController.toggleRSVP);

module.exports = router;
