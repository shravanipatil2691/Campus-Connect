const Notice = require('../models/Notice');
const Event = require('../models/Event');
const Resource = require('../models/Resource');
const Post = require('../models/Post');
const User = require('../models/User');
const Group = require('../models/Group');
const Notification = require('../models/Notification');

exports.getNotifications = async (req, res) => {
    try {
        const userId = req.session.user._id;
        const [unreadCount, notifications] = await Promise.all([
            Notification.countDocuments({ user: userId, isRead: false }),
            Notification.find({ user: userId }).sort({ createdAt: -1 }).limit(5).lean()
        ]);
        res.json({ success: true, unreadCount, notifications });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
};

exports.markNotificationsRead = async (req, res) => {
    try {
        await Notification.updateMany({ user: req.session.user._id, isRead: false }, { $set: { isRead: true } });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
};

exports.ajaxSearch = async (req, res) => {
    try {
        const query = req.query.q || '';
        if (query.trim().length < 2) {
            return res.json({ results: [] });
        }

        const regex = new RegExp(query, 'i');
        const results = [];

        const noticeFilter = { $and: [Notice.visibleQuery(req.session.user), { title: regex }] };
        const eventFilter = { $and: [Event.visibleQuery(req.session.user), { title: regex }] };
        const [notices, events, resources, posts] = await Promise.all([
            Notice.find(noticeFilter).limit(5).lean(),
            Event.find(eventFilter).limit(5).lean(),
            Resource.find({ ...Resource.approvedQuery(), title: regex }).limit(5).lean(),
            Post.find({ title: regex }).limit(5).lean()
        ]);

        notices.forEach(n => results.push({ title: n.title, type: 'Notice', url: `/notices/${n._id}`, snippet: n.description.substring(0, 60) }));
        events.forEach(e => results.push({ title: e.title, type: 'Event', url: `/events/${e._id}`, snippet: `${e.venue} | ${new Date(e.date).toLocaleDateString()}` }));
        resources.forEach(r => results.push({ title: r.title, type: 'Resource', url: `/resources`, snippet: `${r.subject} (${r.type})` }));
        posts.forEach(p => results.push({ title: p.title, type: 'Community', url: `/community/${p._id}`, snippet: p.content.substring(0, 60) }));

        res.json({ results });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.toggleBookmark = async (req, res) => {
    try {
        const noticeId = req.params.id;
        const user = await User.findById(req.session.user._id);

        const index = user.bookmarks.findIndex(b => b.item && b.item.toString() === noticeId);
        let bookmarked = false;

        if (index > -1) {
            user.bookmarks.splice(index, 1);
        } else {
            user.bookmarks.push({ kind: 'Notice', item: noticeId });
            bookmarked = true;
        }

        await user.save();
        res.json({ success: true, bookmarked });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
};

exports.toggleRSVP = async (req, res) => {
    try {
        const eventId = req.params.id;
        const userId = req.session.user._id;

        // Atomic cancel if user is already registered
        const cancelled = await Event.findOneAndUpdate(
            { _id: eventId, attendees: userId },
            { $pull: { attendees: userId } },
            { new: true }
        );
        if (cancelled) {
            return res.json({ success: true, isAttending: false, count: cancelled.attendees.length });
        }

        // Atomic RSVP with race-safe capacity check (capacity 0 = unlimited)
        const joined = await Event.findOneAndUpdate(
            {
                _id: eventId,
                $or: [
                    { capacity: 0 },
                    { $expr: { $lt: [{ $size: '$attendees' }, '$capacity'] } }
                ]
            },
            { $addToSet: { attendees: userId } },
            { new: true }
        );

        if (!joined) {
            const exists = await Event.exists({ _id: eventId });
            if (!exists) return res.status(404).json({ success: false, message: 'Event not found' });
            return res.json({ success: false, message: 'Event is full' });
        }

        res.json({ success: true, isAttending: true, count: joined.attendees.length });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
};
