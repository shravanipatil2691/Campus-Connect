const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { isAuthenticated, requireRole } = require('../middleware/auth');
const { noticeValidation, eventValidation, adminUserValidation } = require('../middleware/validators');
const upload = require('../config/multer');

router.use(isAuthenticated);

// Overview, Notices, Events: accessible to Admin and Faculty
router.get('/', requireRole('admin', 'faculty'), adminController.getOverview);

router.get('/notices', requireRole('admin', 'faculty'), adminController.getNotices);
router.post('/notices', requireRole('admin', 'faculty'), upload.single('attachment'), noticeValidation, adminController.createNotice);
router.post('/notices/:id/edit', requireRole('admin', 'faculty'), upload.single('attachment'), noticeValidation, adminController.editNotice);
router.post('/notices/:id/pin', requireRole('admin', 'faculty'), adminController.togglePinNotice);
router.post('/notices/:id/publish', requireRole('admin', 'faculty'), adminController.togglePublishNotice);
router.post('/notices/:id/delete', requireRole('admin', 'faculty'), adminController.deleteNotice);

router.get('/events', requireRole('admin', 'faculty'), adminController.getEvents);
router.post('/events', requireRole('admin', 'faculty'), eventValidation, adminController.createEvent);
router.post('/events/:id/edit', requireRole('admin', 'faculty'), eventValidation, adminController.editEvent);
router.get('/events/:id/attendees', requireRole('admin', 'faculty'), adminController.getEventAttendees);
router.post('/events/:id/attendees/:userId/remove', requireRole('admin', 'faculty'), adminController.removeEventAttendee);
router.get('/events/:id/attendees/export', requireRole('admin', 'faculty'), adminController.exportEventAttendees);
router.post('/events/:id/delete', requireRole('admin', 'faculty'), adminController.deleteEvent);

// Admin-only routes
router.use(requireRole('admin'));

router.get('/users', adminController.getUsers);
router.post('/users', adminUserValidation, adminController.createUser);
router.post('/users/:id/edit', adminController.editUser);
router.post('/users/:id/toggle', adminController.toggleUserBlock);
router.post('/users/:id/reset-password', adminController.resetUserPassword);
router.post('/users/:id/delete', adminController.deleteUser);

router.get('/resources', adminController.getResources);
router.post('/resources/upload', upload.single('file'), adminController.adminUploadResource);
router.post('/resources/:id/approve', adminController.approveResource);
router.post('/resources/:id/reject', adminController.rejectResource);
router.post('/resources/:id/delete', adminController.deleteResource);

router.get('/community', adminController.getCommunity);
router.post('/community/:id/pin', adminController.togglePinPost);
router.post('/community/:id/delete', adminController.deletePost);
router.post('/community/comments/:id/delete', adminController.deleteComment);

router.get('/groups', adminController.getGroups);
router.post('/groups/:id/delete', adminController.deleteGroup);

router.get('/messages', adminController.getMessages);
router.post('/messages/:id/delete', adminController.deleteMessage);

router.get('/settings', adminController.getSettings);
router.post('/settings', adminController.postSettings);

router.get('/logs', adminController.getLogs);
router.get('/health', adminController.getHealth);
router.post('/reset-demo', adminController.resetDemoData);
router.get('/export/:type', adminController.exportCSV);

module.exports = router;
