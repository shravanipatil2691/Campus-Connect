const bcrypt = require('bcrypt');
const { validationResult } = require('express-validator');
const mongoose = require('mongoose');
const User = require('../models/User');
const Notice = require('../models/Notice');
const Event = require('../models/Event');
const Resource = require('../models/Resource');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Group = require('../models/Group');
const Notification = require('../models/Notification');
const ContactMessage = require('../models/ContactMessage');
const SiteSetting = require('../models/SiteSetting');
const ActivityLog = require('../models/ActivityLog');
const Report = require('../models/Report');
const exportToCSV = require('../utils/csvGenerator');
const getPagination = require('../utils/pagination');
const { uploadBufferToGridFS } = require('../utils/gridfs');

/**
 * Helper to record an immutable audit log entry on every admin write.
 */
async function logAudit(req, action, targetType, targetId, summary = '') {
    try {
        await ActivityLog.create({
            admin: req.session.user._id,
            action,
            targetType,
            targetId: String(targetId || ''),
            summary
        });
    } catch (err) {
        console.error('AuditLog error:', err.message);
    }
}

/**
 * Helper to find active users matching a department ('All' = everyone).
 */
async function getMatchingUsers(department) {
    const query = { isActive: true, isBlocked: { $ne: true } };
    if (department && department !== 'All') {
        query.department = department;
    }
    return User.find(query, '_id').lean();
}

exports.getOverview = async (req, res) => {
    try {
        const [
            studentCount,
            facultyCount,
            noticeCount,
            pendingResourceCount,
            totalResourceCount,
            totalEventCount,
            recentLogs,
            usersByDept,
            resourcesByMonth
        ] = await Promise.all([
            User.countDocuments({ role: 'student' }),
            User.countDocuments({ role: 'faculty' }),
            Notice.countDocuments(),
            Resource.countDocuments({ status: 'pending' }),
            Resource.countDocuments(),
            Event.countDocuments(),
            ActivityLog.find().sort({ createdAt: -1 }).limit(8).populate('admin', 'name').lean(),
            User.aggregate([
                { $match: { role: 'student' } },
                { $group: { _id: { $ifNull: ['$department', 'General'] }, count: { $sum: 1 } } },
                { $sort: { count: -1 } },
                { $limit: 8 }
            ]),
            Resource.aggregate([
                { $group: { _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } }, count: { $sum: 1 } } },
                { $sort: { '_id.year': 1, '_id.month': 1 } },
                { $limit: 12 }
            ])
        ]);

        res.render('admin/overview', {
            title: 'Admin Dashboard - Campus Connect',
            stats: { studentCount, facultyCount, noticeCount, pendingResourceCount, totalResourceCount, totalEventCount },
            recentLogs,
            chartData: { usersByDept, resourcesByMonth }
        });
    } catch (err) {
        console.error('Admin Overview Error:', err);
        req.flash('error_msg', 'Could not load admin overview.');
        res.redirect('/dashboard');
    }
};

// -------------------- NOTICES --------------------
exports.getNotices = async (req, res) => {
    try {
        const { q = '', category = 'All', status = 'All', page = 1 } = req.query;
        const query = {};
        if (category && category !== 'All') query.category = category;
        if (status && status !== 'All') query.status = status;
        if (q.trim()) {
            query.$or = [
                { title: { $regex: q.trim(), $options: 'i' } },
                { description: { $regex: q.trim(), $options: 'i' } }
            ];
        }

        const limit = 10;
        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const [totalItems, notices] = await Promise.all([
            Notice.countDocuments(query),
            Notice.find(query)
                .sort({ isPinned: -1, createdAt: -1 })
                .skip((pageNum - 1) * limit)
                .limit(limit)
                .populate('author', 'name')
                .populate('updatedBy', 'name')
                .lean()
        ]);
        const pagination = getPagination(pageNum, limit, totalItems);

        res.render('admin/notices', {
            title: 'Manage Notices - Admin',
            notices,
            pagination,
            filters: { q, category, status }
        });
    } catch (err) {
        console.error('Admin getNotices Error:', err);
        req.flash('error_msg', 'Could not load notices.');
        res.redirect('/admin');
    }
};

exports.createNotice = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        req.flash('error_msg', errors.array()[0].msg);
        return res.redirect('/admin/notices');
    }

    try {
        const { title, description, category, isPinned, isUrgent, status, department, deadline, expiresAt } = req.body;
        let attachment = { path: '', originalName: '' };
        if (req.file) {
            const url = req.file.buffer
                ? await uploadBufferToGridFS(req.file.buffer, req.file.originalname, req.file.mimetype)
                : `/uploads/attachments/${req.file.filename}`;
            attachment = { path: url, originalName: req.file.originalname };
        }

        const notice = await Notice.create({
            title,
            description,
            category,
            isPinned: isPinned === 'on',
            isUrgent: isUrgent === 'on',
            status: status === 'draft' ? 'draft' : 'published',
            department: (department || 'All').trim() || 'All',
            deadline: deadline ? new Date(deadline) : null,
            expiresAt: expiresAt ? new Date(expiresAt) : null,
            attachment,
            author: req.session.user._id
        });

        if (notice.status === 'published' && notice.isUrgent) {
            const targets = await getMatchingUsers(notice.department);
            if (targets.length > 0) {
                await Notification.insertMany(targets.map((u) => ({
                    user: u._id,
                    type: 'notice',
                    message: `Urgent Notice: "${notice.title.substring(0, 50)}"`,
                    link: `/notices/${notice._id}`
                })));
            }
        }

        await logAudit(req, `Created notice "${notice.title}"`, 'Notice', notice._id, `${notice.category} (${notice.status})`);
        req.flash('success_msg', `Notice ${notice.status === 'draft' ? 'saved as draft' : 'published'} successfully!`);
        res.redirect('/admin/notices');
    } catch (err) {
        console.error('createNotice Error:', err);
        req.flash('error_msg', 'Error creating notice.');
        res.redirect('/admin/notices');
    }
};

exports.editNotice = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        req.flash('error_msg', errors.array()[0].msg);
        return res.redirect('/admin/notices');
    }

    try {
        const { title, description, category, isPinned, isUrgent, status, department, deadline, expiresAt } = req.body;
        const update = {
            title,
            description,
            category,
            isPinned: isPinned === 'on',
            isUrgent: isUrgent === 'on',
            status: status === 'draft' ? 'draft' : 'published',
            department: (department || 'All').trim() || 'All',
            deadline: deadline ? new Date(deadline) : null,
            expiresAt: expiresAt ? new Date(expiresAt) : null,
            updatedBy: req.session.user._id
        };

        if (req.file) {
            const url = req.file.buffer
                ? await uploadBufferToGridFS(req.file.buffer, req.file.originalname, req.file.mimetype)
                : `/uploads/attachments/${req.file.filename}`;
            update.attachment = { path: url, originalName: req.file.originalname };
        }

        await Notice.findByIdAndUpdate(req.params.id, { $set: update });
        await logAudit(req, `Updated notice "${title}"`, 'Notice', req.params.id);
        req.flash('success_msg', 'Notice updated successfully.');
        res.redirect('/admin/notices');
    } catch (err) {
        console.error('editNotice Error:', err);
        req.flash('error_msg', 'Error updating notice.');
        res.redirect('/admin/notices');
    }
};

exports.togglePinNotice = async (req, res) => {
    try {
        const notice = await Notice.findById(req.params.id);
        if (notice) {
            notice.isPinned = !notice.isPinned;
            notice.updatedBy = req.session.user._id;
            await notice.save();
            await logAudit(req, `${notice.isPinned ? 'Pinned' : 'Unpinned'} notice "${notice.title}"`, 'Notice', notice._id);
            req.flash('success_msg', `Notice ${notice.isPinned ? 'pinned' : 'unpinned'}.`);
        }
    } catch (err) {
        req.flash('error_msg', 'Could not update pin state.');
    }
    res.redirect('/admin/notices');
};

exports.togglePublishNotice = async (req, res) => {
    try {
        const notice = await Notice.findById(req.params.id);
        if (notice) {
            notice.status = notice.status === 'draft' ? 'published' : 'draft';
            notice.updatedBy = req.session.user._id;
            await notice.save();
            await logAudit(req, `Set notice "${notice.title}" to ${notice.status}`, 'Notice', notice._id);
            req.flash('success_msg', `Notice is now ${notice.status}.`);
        }
    } catch (err) {
        req.flash('error_msg', 'Could not update publish status.');
    }
    res.redirect('/admin/notices');
};

exports.deleteNotice = async (req, res) => {
    try {
        await Notice.findByIdAndDelete(req.params.id);
        await logAudit(req, `Deleted notice ${req.params.id}`, 'Notice', req.params.id);
        req.flash('success_msg', 'Notice deleted successfully.');
    } catch (err) {
        req.flash('error_msg', 'Could not delete notice.');
    }
    res.redirect('/admin/notices');
};

// -------------------- EVENTS --------------------
exports.getEvents = async (req, res) => {
    try {
        const { q = '', status = 'All' } = req.query;
        const query = {};
        if (status && status !== 'All') query.status = status;
        if (q.trim()) {
            query.$or = [
                { title: { $regex: q.trim(), $options: 'i' } },
                { venue: { $regex: q.trim(), $options: 'i' } }
            ];
        }
        const events = await Event.find(query).sort({ date: -1 }).populate('author', 'name').lean();
        res.render('admin/events', { title: 'Manage Events - Admin', events, filters: { q, status } });
    } catch (err) {
        req.flash('error_msg', 'Could not load events.');
        res.redirect('/admin');
    }
};

exports.createEvent = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        req.flash('error_msg', errors.array()[0].msg);
        return res.redirect('/admin/events');
    }

    try {
        const { title, description, category, date, endDate, time, venue, capacity, status, department } = req.body;
        const parsedCap = parseInt(capacity, 10);
        const event = await Event.create({
            title,
            description,
            category: category || 'General',
            date: new Date(date),
            endDate: endDate ? new Date(endDate) : null,
            time: time || '10:00 AM',
            venue,
            capacity: Number.isNaN(parsedCap) ? 100 : Math.max(0, parsedCap),
            status: status === 'draft' ? 'draft' : 'published',
            department: (department || 'All').trim() || 'All',
            author: req.session.user._id
        });

        if (event.status === 'published') {
            const targets = await getMatchingUsers(event.department);
            if (targets.length > 0) {
                await Notification.insertMany(targets.map((u) => ({
                    user: u._id,
                    type: 'event',
                    message: `New Campus Event: "${event.title.substring(0, 50)}"`,
                    link: `/events/${event._id}`
                })));
            }
        }

        await logAudit(req, `Created event "${event.title}"`, 'Event', event._id, `${event.status} • ${event.venue}`);
        req.flash('success_msg', `Event ${event.status === 'draft' ? 'saved as draft' : 'published'} successfully!`);
        res.redirect('/admin/events');
    } catch (err) {
        console.error('createEvent Error:', err);
        req.flash('error_msg', 'Error creating event.');
        res.redirect('/admin/events');
    }
};

exports.editEvent = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        req.flash('error_msg', errors.array()[0].msg);
        return res.redirect('/admin/events');
    }

    try {
        const { title, description, category, date, endDate, time, venue, capacity, status, department } = req.body;
        const parsedCap = parseInt(capacity, 10);
        await Event.findByIdAndUpdate(req.params.id, {
            $set: {
                title,
                description,
                category: category || 'General',
                date: new Date(date),
                endDate: endDate ? new Date(endDate) : null,
                time: time || '10:00 AM',
                venue,
                capacity: Number.isNaN(parsedCap) ? 100 : Math.max(0, parsedCap),
                status: status === 'draft' ? 'draft' : 'published',
                department: (department || 'All').trim() || 'All'
            }
        });
        await logAudit(req, `Updated event "${title}"`, 'Event', req.params.id);
        req.flash('success_msg', 'Event updated successfully.');
    } catch (err) {
        req.flash('error_msg', 'Error updating event.');
    }
    res.redirect('/admin/events');
};

exports.getEventAttendees = async (req, res) => {
    try {
        const event = await Event.findById(req.params.id).populate('attendees', 'name email department semester').lean();
        if (!event) {
            req.flash('error_msg', 'Event not found.');
            return res.redirect('/admin/events');
        }
        res.render('admin/event_attendees', { title: `Attendees - ${event.title}`, event });
    } catch (err) {
        req.flash('error_msg', 'Could not load event attendees.');
        res.redirect('/admin/events');
    }
};

exports.removeEventAttendee = async (req, res) => {
    try {
        await Event.findByIdAndUpdate(req.params.id, { $pull: { attendees: req.params.userId } });
        await logAudit(req, `Removed attendee ${req.params.userId} from event`, 'Event', req.params.id);
        req.flash('success_msg', 'Attendee removed.');
    } catch (err) {
        req.flash('error_msg', 'Could not remove attendee.');
    }
    res.redirect(`/admin/events/${req.params.id}/attendees`);
};

exports.exportEventAttendees = async (req, res) => {
    try {
        const event = await Event.findById(req.params.id).populate('attendees', 'name email department semester').lean();
        if (!event) return res.status(404).send('Event not found');
        const csv = exportToCSV(event.attendees || [], ['name', 'email', 'department', 'semester']);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="event_${event._id}_attendees.csv"`);
        res.send(csv);
    } catch (err) {
        res.status(500).send('Export failed');
    }
};

exports.deleteEvent = async (req, res) => {
    try {
        await Event.findByIdAndDelete(req.params.id);
        await logAudit(req, `Deleted event ${req.params.id}`, 'Event', req.params.id);
        req.flash('success_msg', 'Event deleted.');
    } catch (err) {
        req.flash('error_msg', 'Could not delete event.');
    }
    res.redirect('/admin/events');
};

// -------------------- USERS --------------------
exports.getUsers = async (req, res) => {
    try {
        const { q = '', role = 'All', department = 'All', page = 1 } = req.query;
        const query = {};
        if (role && role !== 'All') query.role = role;
        if (department && department !== 'All') query.department = department;
        if (q.trim()) {
            query.$or = [
                { name: { $regex: q.trim(), $options: 'i' } },
                { email: { $regex: q.trim(), $options: 'i' } }
            ];
        }

        const limit = 15;
        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const [totalItems, users, departments] = await Promise.all([
            User.countDocuments(query),
            User.find(query).sort({ createdAt: -1 }).skip((pageNum - 1) * limit).limit(limit).lean(),
            User.distinct('department')
        ]);
        const pagination = getPagination(pageNum, limit, totalItems);

        res.render('admin/users', {
            title: 'User Management - Admin',
            users,
            departments: departments.filter(Boolean),
            pagination,
            filters: { q, role, department }
        });
    } catch (err) {
        req.flash('error_msg', 'Could not load users.');
        res.redirect('/admin');
    }
};

exports.createUser = async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        req.flash('error_msg', errors.array()[0].msg);
        return res.redirect('/admin/users');
    }

    try {
        const { name, email, department, semester, role, password } = req.body;
        const normalizedEmail = email.toLowerCase().trim();
        const exists = await User.findOne({ email: normalizedEmail }).lean();
        if (exists) {
            req.flash('error_msg', 'A user with that email already exists.');
            return res.redirect('/admin/users');
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const safeRole = ['student', 'faculty', 'admin'].includes(role) ? role : 'student';
        const user = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            role: safeRole,
            department: (department || 'Computer Science').trim(),
            semester: parseInt(semester, 10) || 1,
            course: safeRole === 'student' ? 'B.Tech' : 'Faculty',
            isActive: true,
            isBlocked: false
        });

        await logAudit(req, `Added ${safeRole} "${user.name}" (${user.email})`, 'User', user._id);
        req.flash('success_msg', `${safeRole} account for ${user.name} created successfully!`);
    } catch (err) {
        console.error('createUser Error:', err);
        req.flash('error_msg', 'Could not create user.');
    }
    res.redirect('/admin/users');
};

exports.editUser = async (req, res) => {
    try {
        const { name, department, semester, role } = req.body;
        const target = await User.findById(req.params.id);
        if (!target) {
            req.flash('error_msg', 'User not found.');
            return res.redirect('/admin/users');
        }

        const newRole = ['student', 'faculty', 'admin'].includes(role) ? role : target.role;
        if (target.role === 'admin' && newRole !== 'admin') {
            const adminCount = await User.countDocuments({ role: 'admin' });
            if (adminCount <= 1) {
                req.flash('error_msg', 'Cannot demote the last administrator.');
                return res.redirect('/admin/users');
            }
        }
        if (target._id.toString() === req.session.user._id && newRole !== 'admin') {
            req.flash('error_msg', 'You cannot remove your own admin role.');
            return res.redirect('/admin/users');
        }

        target.name = name ? name.trim() : target.name;
        target.department = department !== undefined ? department.trim() : target.department;
        target.semester = semester ? (parseInt(semester, 10) || target.semester) : target.semester;
        target.role = newRole;
        await target.save();

        await logAudit(req, `Updated user "${target.name}"`, 'User', target._id);
        req.flash('success_msg', `Updated ${target.name}.`);
    } catch (err) {
        req.flash('error_msg', 'Could not update user.');
    }
    res.redirect('/admin/users');
};

exports.toggleUserBlock = async (req, res) => {
    try {
        if (req.params.id === req.session.user._id) {
            req.flash('error_msg', 'You cannot block your own account.');
            return res.redirect('/admin/users');
        }

        const user = await User.findById(req.params.id);
        if (user) {
            const nextBlocked = !(user.isBlocked || !user.isActive);
            user.isBlocked = nextBlocked;
            user.isActive = !nextBlocked;
            await user.save();
            await logAudit(req, `${nextBlocked ? 'Blocked' : 'Unblocked'} user "${user.name}"`, 'User', user._id);
            req.flash('success_msg', `User ${user.name} has been ${nextBlocked ? 'blocked' : 'unblocked'}.`);
        }
    } catch (err) {
        req.flash('error_msg', 'Could not toggle user block status.');
    }
    res.redirect('/admin/users');
};

exports.resetUserPassword = async (req, res) => {
    try {
        const { newPassword } = req.body;
        if (!newPassword || newPassword.length < 6) {
            req.flash('error_msg', 'New password must be at least 6 characters.');
            return res.redirect('/admin/users');
        }
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        const user = await User.findByIdAndUpdate(req.params.id, { $set: { password: hashedPassword } });
        if (user) {
            await logAudit(req, `Reset password for "${user.name}"`, 'User', user._id);
            req.flash('success_msg', `Password reset for ${user.name}.`);
        }
    } catch (err) {
        req.flash('error_msg', 'Could not reset password.');
    }
    res.redirect('/admin/users');
};

exports.deleteUser = async (req, res) => {
    try {
        if (req.params.id === req.session.user._id) {
            req.flash('error_msg', 'You cannot delete your own account.');
            return res.redirect('/admin/users');
        }
        const target = await User.findById(req.params.id);
        if (target && target.role === 'admin') {
            const adminCount = await User.countDocuments({ role: 'admin' });
            if (adminCount <= 1) {
                req.flash('error_msg', 'Cannot delete the last administrator.');
                return res.redirect('/admin/users');
            }
        }
        await User.findByIdAndDelete(req.params.id);
        await logAudit(req, `Deleted user ${req.params.id}`, 'User', req.params.id);
        req.flash('success_msg', 'User removed.');
    } catch (err) {
        req.flash('error_msg', 'Could not delete user.');
    }
    res.redirect('/admin/users');
};

// -------------------- RESOURCES --------------------
exports.getResources = async (req, res) => {
    const resources = await Resource.find().sort({ status: -1, createdAt: -1 }).populate('uploadedBy', 'name email').lean();
    res.render('admin/resources', { title: 'Resource Moderation - Admin', resources });
};

exports.adminUploadResource = async (req, res) => {
    try {
        const { title, description, subject, department, semester, type, linkUrl } = req.body;
        if (!title || !subject) {
            req.flash('error_msg', 'Title and subject are required.');
            return res.redirect('/admin/resources');
        }

        let filePath = '';
        let originalName = '';
        let size = 0;
        if (req.file) {
            originalName = req.file.originalname;
            size = req.file.size;
            filePath = req.file.buffer
                ? await uploadBufferToGridFS(req.file.buffer, originalName, req.file.mimetype)
                : `/uploads/resources/${req.file.filename}`;
        }

        const resource = await Resource.create({
            title: title.trim(),
            description: (description || title).trim(),
            subject: subject.trim(),
            department: (department || 'General').trim(),
            semester: parseInt(semester, 10) || 1,
            type: type || 'Notes',
            filePath,
            linkUrl: type === 'link' ? linkUrl : '',
            originalName,
            size,
            uploadedBy: req.session.user._id,
            status: 'approved'
        });

        await logAudit(req, `Uploaded & auto-approved resource "${resource.title}"`, 'Resource', resource._id);
        req.flash('success_msg', 'Resource uploaded and auto-approved!');
    } catch (err) {
        console.error('adminUploadResource Error:', err);
        req.flash('error_msg', 'Could not upload resource.');
    }
    res.redirect('/admin/resources');
};

exports.approveResource = async (req, res) => {
    const resource = await Resource.findByIdAndUpdate(req.params.id, { status: 'approved', rejectionReason: '' }, { new: true });
    if (resource) {
        await Notification.create({
            user: resource.uploadedBy,
            type: 'resource',
            message: `Your resource "${resource.title}" was approved!`,
            link: '/resources'
        });
        await logAudit(req, `Approved resource "${resource.title}"`, 'Resource', resource._id);
    }
    req.flash('success_msg', 'Resource approved!');
    res.redirect('/admin/resources');
};

exports.rejectResource = async (req, res) => {
    const { reason } = req.body;
    const finalReason = reason && reason.trim() ? reason.trim() : 'Does not meet guidelines';
    const resource = await Resource.findByIdAndUpdate(req.params.id, { status: 'rejected', rejectionReason: finalReason }, { new: true });
    if (resource) {
        await Notification.create({
            user: resource.uploadedBy,
            type: 'resource',
            message: `Your resource "${resource.title}" was rejected: ${finalReason}`,
            link: '/profile'
        });
        await logAudit(req, `Rejected resource "${resource.title}"`, 'Resource', resource._id, finalReason);
    }
    req.flash('success_msg', 'Resource rejected.');
    res.redirect('/admin/resources');
};

exports.deleteResource = async (req, res) => {
    await Resource.findByIdAndDelete(req.params.id);
    await logAudit(req, `Deleted resource ${req.params.id}`, 'Resource', req.params.id);
    req.flash('success_msg', 'Resource deleted.');
    res.redirect('/admin/resources');
};

// -------------------- COMMUNITY --------------------
exports.getCommunity = async (req, res) => {
    const [posts, comments] = await Promise.all([
        Post.find().sort({ isPinned: -1, createdAt: -1 }).populate('author', 'name').lean(),
        Comment.find().sort({ createdAt: -1 }).limit(30).populate('author', 'name').populate('post', 'title').lean()
    ]);
    res.render('admin/community', { title: 'Community Moderation - Admin', posts, comments });
};

exports.togglePinPost = async (req, res) => {
    const post = await Post.findById(req.params.id);
    if (post) {
        post.isPinned = !post.isPinned;
        await post.save();
        await logAudit(req, `${post.isPinned ? 'Pinned' : 'Unpinned'} post "${post.title}"`, 'Post', post._id);
        req.flash('success_msg', `Post ${post.isPinned ? 'pinned' : 'unpinned'}.`);
    }
    res.redirect('/admin/community');
};

exports.deletePost = async (req, res) => {
    await Post.findByIdAndDelete(req.params.id);
    await Comment.deleteMany({ post: req.params.id });
    await logAudit(req, `Deleted post ${req.params.id}`, 'Post', req.params.id);
    req.flash('success_msg', 'Post and its comments deleted.');
    res.redirect('/admin/community');
};

exports.deleteComment = async (req, res) => {
    const comment = await Comment.findByIdAndDelete(req.params.id);
    if (comment && comment.post) {
        await Post.findByIdAndUpdate(comment.post, { $inc: { commentCount: -1 } });
    }
    await logAudit(req, `Deleted comment ${req.params.id}`, 'Comment', req.params.id);
    req.flash('success_msg', 'Comment deleted.');
    res.redirect('/admin/community');
};

// -------------------- GROUPS, MESSAGES, SETTINGS, LOGS, HEALTH, CSV --------------------
exports.getGroups = async (req, res) => {
    const groups = await Group.find().populate('createdBy', 'name').lean();
    res.render('admin/groups', { title: 'Groups Management - Admin', groups });
};

exports.deleteGroup = async (req, res) => {
    await Group.findByIdAndDelete(req.params.id);
    await logAudit(req, `Deleted group ${req.params.id}`, 'Group', req.params.id);
    req.flash('success_msg', 'Group deleted.');
    res.redirect('/admin/groups');
};

exports.getMessages = async (req, res) => {
    const messages = await ContactMessage.find().sort({ createdAt: -1 }).lean();
    res.render('admin/messages', { title: 'Contact Messages - Admin', messages });
};

exports.deleteMessage = async (req, res) => {
    await ContactMessage.findByIdAndDelete(req.params.id);
    await logAudit(req, `Deleted contact message ${req.params.id}`, 'ContactMessage', req.params.id);
    req.flash('success_msg', 'Message deleted.');
    res.redirect('/admin/messages');
};

exports.getSettings = async (req, res) => {
    const setting = await SiteSetting.findOne({ key: 'announcement' }).lean();
    res.render('admin/settings', { title: 'Site Settings - Admin', announcement: setting ? setting.value : {} });
};

exports.postSettings = async (req, res) => {
    const { enabled, text, type } = req.body;
    await SiteSetting.findOneAndUpdate(
        { key: 'announcement' },
        { value: { enabled: enabled === 'on', text, type: type || 'info' } },
        { upsert: true, new: true }
    );
    await logAudit(req, 'Updated site announcement banner', 'SiteSetting', 'announcement');
    req.flash('success_msg', 'Site announcement updated!');
    res.redirect('/admin/settings');
};

exports.getLogs = async (req, res) => {
    const logs = await ActivityLog.find().sort({ createdAt: -1 }).limit(100).populate('admin', 'name').lean();
    res.render('admin/logs', { title: 'Activity Logs - Admin', logs });
};

exports.getHealth = async (req, res) => {
    const [users, notices, events, resources, posts, logs] = await Promise.all([
        User.countDocuments(),
        Notice.countDocuments(),
        Event.countDocuments(),
        Resource.countDocuments(),
        Post.countDocuments(),
        ActivityLog.countDocuments()
    ]);

    res.render('admin/health', {
        title: 'System Health - Admin',
        dbName: mongoose.connection && mongoose.connection.db ? mongoose.connection.db.databaseName : 'disconnected',
        readyState: mongoose.connection ? mongoose.connection.readyState : 0,
        counts: { users, notices, events, resources, posts, logs }
    });
};

exports.resetDemoData = async (req, res) => {
    if (String(process.env.DEMO_MODE || '').trim().toLowerCase() !== 'true') {
        req.flash('error_msg', 'Demo reset is only available when DEMO_MODE=true.');
        return res.redirect('/admin');
    }
    try {
        const seedDemoUsers = require('../seed/demo-users');
        await seedDemoUsers({ forceFullSeed: true });
        await logAudit(req, 'Reset demo data', 'System', 'demo');
        req.flash('success_msg', 'Demo data reset successfully!');
    } catch (err) {
        console.error('resetDemoData Error:', err);
        req.flash('error_msg', 'Failed to reset demo data.');
    }
    res.redirect('/admin');
};

exports.exportCSV = async (req, res) => {
    const type = req.params.type;
    if (type === 'users') {
        const users = await User.find({ role: { $in: ['student', 'faculty'] } }).lean();
        const csv = exportToCSV(users, ['name', 'email', 'role', 'course', 'department', 'semester', 'isActive', 'isBlocked']);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="campus_users.csv"');
        return res.send(csv);
    }
    res.status(400).send('Invalid export type');
};
