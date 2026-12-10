const User = require('../models/User');
const Notice = require('../models/Notice');
const Resource = require('../models/Resource');
const Event = require('../models/Event');
const Group = require('../models/Group');
const ContactMessage = require('../models/ContactMessage');
const { streamFromGridFS } = require('../utils/gridfs');

exports.getLanding = async (req, res) => {
    try {
        const noticeVisible = Notice.visibleQuery(null);
        const eventVisible = Event.visibleQuery(null);
        const eventUpcoming = Event.upcomingQuery(null);
        const resourceApproved = Resource.approvedQuery();

        const [
            studentCount,
            noticeCount,
            resourceCount,
            eventCount,
            groupCount,
            latestUrgentNotice,
            latestFallbackNotice,
            nextEvent,
            latestResource,
            latestNotices,
            upcomingEvents
        ] = await Promise.all([
            User.countDocuments({ role: 'student', isActive: true, isBlocked: { $ne: true } }),
            Notice.countDocuments(noticeVisible),
            Resource.countDocuments(resourceApproved),
            Event.countDocuments(eventVisible),
            Group.countDocuments(),
            Notice.findOne({ $and: [noticeVisible, { isUrgent: true }] }).sort({ createdAt: -1 }).lean(),
            Notice.findOne(noticeVisible).sort({ isPinned: -1, createdAt: -1 }).lean(),
            Event.findOne(eventUpcoming).sort({ date: 1 }).lean(),
            Resource.findOne(resourceApproved).sort({ downloads: -1, createdAt: -1 }).lean(),
            Notice.find(noticeVisible).sort({ isPinned: -1, isUrgent: -1, createdAt: -1 }).limit(3).lean(),
            Event.find(eventUpcoming).sort({ date: 1 }).limit(3).lean()
        ]);

        res.render('public/landing', {
            title: 'Campus Connect - Your Campus, All In One Place',
            stats: { studentCount, noticeCount, resourceCount, eventCount, groupCount },
            previewNotice: latestUrgentNotice || latestFallbackNotice || null,
            previewEvent: nextEvent || null,
            previewResource: latestResource || null,
            latestNotices,
            upcomingEvents
        });
    } catch (err) {
        console.error('Landing page error:', err);
        res.render('public/landing', {
            title: 'Campus Connect',
            stats: { studentCount: 0, noticeCount: 0, resourceCount: 0, eventCount: 0, groupCount: 0 },
            previewNotice: null,
            previewEvent: null,
            previewResource: null,
            latestNotices: [],
            upcomingEvents: []
        });
    }
};

exports.getAbout = (req, res) => {
    res.render('public/about', { title: 'About Us - Campus Connect' });
};

exports.getContact = (req, res) => {
    res.render('public/contact', { title: 'Contact Us - Campus Connect' });
};

exports.postContact = async (req, res) => {
    const { name, email, subject, message } = req.body;
    try {
        await ContactMessage.create({ name, email, subject, message });
        req.flash('success_msg', 'Your message has been sent successfully! Our administration team will review it.');
        res.redirect('/contact');
    } catch (err) {
        console.error('Contact submit error:', err);
        req.flash('error_msg', 'Could not send message. Please try again.');
        res.redirect('/contact');
    }
};

exports.getStyleguide = (req, res) => {
    res.render('public/styleguide', { title: 'Component Styleguide & UI Library' });
};

exports.getFile = async (req, res, next) => {
    try {
        const streamed = await streamFromGridFS(req.params.id, res);
        if (!streamed) {
            return res.status(404).render('errors/404', { title: '404 - File Not Found' });
        }
    } catch (err) {
        next(err);
    }
};
