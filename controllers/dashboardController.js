const Notice = require('../models/Notice');
const Event = require('../models/Event');
const Resource = require('../models/Resource');
const Post = require('../models/Post');
const Notification = require('../models/Notification');
const User = require('../models/User');

exports.getDashboard = async (req, res) => {
    try {
        if (req.session && req.session.user && req.session.user.role === 'admin') {
            return res.redirect('/admin');
        }
        const userId = req.session.userId || (req.session.user && req.session.user._id);
        const isAdmin = req.session.user.role === 'admin';
        const now = new Date();
        const noticeVisible = Notice.visibleQuery(req.session.user);
        const eventUpcoming = Event.upcomingQuery(req.session.user);
        const resourceApproved = Resource.approvedQuery();

        const [
            currentUser,
            unreadCount,
            upcomingEventsCount,
            myUploadsCount,
            pendingResourcesCount,
            notices,
            events,
            deadlines,
            topResources,
            myUpcomingRsvps
        ] = await Promise.all([
            User.findById(userId)
                .select('name email course department year semester bio avatar bookmarks')
                .populate({ path: 'bookmarks.item', select: 'title category subject createdAt' })
                .lean(),
            Notification.countDocuments({ user: userId, isRead: false }),
            Event.countDocuments(eventUpcoming),
            Resource.countDocuments({ uploadedBy: userId }),
            isAdmin ? Resource.countDocuments({ status: 'pending' }) : Promise.resolve(0),
            Notice.find(noticeVisible)
                .select('title description category isPinned isUrgent author createdAt')
                .sort({ isPinned: -1, isUrgent: -1, createdAt: -1 })
                .limit(5)
                .populate('author', 'name')
                .lean(),
            Event.find(eventUpcoming)
                .select('title date time venue category attendees capacity')
                .sort({ date: 1 })
                .limit(4)
                .lean(),
            Notice.find({ $and: [noticeVisible, { deadline: { $gte: now } }] })
                .select('title deadline')
                .sort({ deadline: 1 })
                .limit(3)
                .lean(),
            Resource.find(resourceApproved)
                .select('title subject semester type downloads uploadedBy createdAt')
                .sort({ createdAt: -1 })
                .limit(4)
                .populate('uploadedBy', 'name')
                .lean(),
            Event.find({ $and: [eventUpcoming, { attendees: userId }] })
                .select('title date time venue')
                .sort({ date: 1 })
                .limit(4)
                .lean()
        ]);

        if (!currentUser) {
            req.session.destroy();
            return res.redirect('/auth/login');
        }

        const bookmarks = (currentUser.bookmarks || []).filter((b) => b.item).slice(0, 4);
        const myBookmarksCount = currentUser.bookmarks ? currentUser.bookmarks.length : 0;

        // Profile Completion % and next missing field
        const checks = [
            { label: 'Full name', ok: Boolean(currentUser.name) },
            { label: 'Course', ok: Boolean(currentUser.course) },
            { label: 'Department', ok: Boolean(currentUser.department) },
            { label: 'Year', ok: Boolean(currentUser.year) },
            { label: 'Bio', ok: Boolean(currentUser.bio && currentUser.bio.trim()) },
            { label: 'Avatar', ok: Boolean(currentUser.avatar && currentUser.avatar !== '/images/default-avatar.png') }
        ];
        const filledCount = checks.filter((c) => c.ok).length;
        const completionPercent = Math.round((filledCount / checks.length) * 100);
        const nextMissing = checks.find((c) => !c.ok);

        res.render('dashboard/index', {
            title: 'Dashboard - Campus Connect',
            stats: { unreadCount, upcomingEventsCount, myBookmarksCount, myUploadsCount, pendingResourcesCount },
            notices,
            events,
            deadlines,
            topResources,
            myUpcomingRsvps,
            recentBookmarks: bookmarks,
            completionPercent,
            nextMissingField: nextMissing ? nextMissing.label : null,
            userProfile: currentUser
        });
    } catch (err) {
        console.error('Dashboard Controller Error Stack:', err.stack || err);
        if (req.session && typeof req.flash === 'function') req.flash('error_msg', 'Could not load dashboard data.');
        res.redirect('/');
    }
};
