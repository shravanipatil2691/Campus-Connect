const Notice = require('../models/Notice');
const Event = require('../models/Event');
const Resource = require('../models/Resource');
const Post = require('../models/Post');
const Notification = require('../models/Notification');
const User = require('../models/User');

exports.getDashboard = async (req, res) => {
    try {
        const userId = req.session.user._id;
        const now = new Date();

        const [
            currentUser,
            unreadCount,
            upcomingEventsCount,
            myUploadsCount,
            notices,
            events,
            deadlines,
            topResources,
            topPosts,
            myUpcomingRsvps
        ] = await Promise.all([
            User.findById(userId).lean(),
            Notification.countDocuments({ user: userId, isRead: false }),
            Event.countDocuments({ date: { $gte: now } }),
            Resource.countDocuments({ uploadedBy: userId }),
            Notice.find()
                .sort({ isPinned: -1, isUrgent: -1, createdAt: -1 })
                .limit(5)
                .populate('author', 'name')
                .lean(),
            Event.find({ date: { $gte: now } })
                .sort({ date: 1 })
                .limit(4)
                .lean(),
            Notice.find({ deadline: { $gte: now } })
                .sort({ deadline: 1 })
                .limit(3)
                .lean(),
            Resource.find({ status: 'approved' })
                .sort({ downloads: -1, likes: -1 })
                .limit(3)
                .populate('uploadedBy', 'name')
                .lean(),
            Post.find()
                .sort({ commentCount: -1, createdAt: -1 })
                .limit(3)
                .populate('author', 'name')
                .lean(),
            Event.find({ attendees: userId, date: { $gte: now } })
                .sort({ date: 1 })
                .limit(4)
                .lean()
        ]);

        if (!currentUser) {
            req.session.destroy();
            return res.redirect('/auth/login');
        }

        const myBookmarksCount = currentUser.bookmarks ? currentUser.bookmarks.length : 0;

        // Calculate Profile Completion %
        let profileFields = [currentUser.name, currentUser.email, currentUser.course, currentUser.department, currentUser.year, currentUser.bio, currentUser.avatar];
        let filledFields = profileFields.filter(f => f && f !== '' && f !== '/images/default-avatar.png').length;
        let completionPercent = Math.round((filledFields / profileFields.length) * 100);

        res.render('dashboard/index', {
            title: 'Student Dashboard - Campus Connect',
            stats: { unreadCount, upcomingEventsCount, myBookmarksCount, myUploadsCount },
            notices,
            events,
            deadlines,
            topResources,
            topPosts,
            myUpcomingRsvps,
            completionPercent,
            userProfile: currentUser
        });
    } catch (err) {
        console.error('Dashboard Controller Error Stack:', err.stack || err);
        if (req.session && typeof req.flash === 'function') req.flash('error_msg', 'Could not load dashboard data.');
        res.redirect('/');
    }
};
