const express = require('express');
const router = express.Router();
const noticesController = require('../controllers/noticesController');

// Publicly readable (published, non-expired notices)
router.get('/', noticesController.getNotices);
router.get('/:id', noticesController.getNoticeDetail);

module.exports = router;
