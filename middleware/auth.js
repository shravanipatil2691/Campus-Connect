const Notification = require('../models/Notification');
const SiteSetting = require('../models/SiteSetting');

const isAuthenticated = (req, res, next) => {
    if (req.session && req.session.user) {
        if (req.session.user.isActive === false || req.session.user.isBlocked === true) {
            req.session.destroy();
            if (req.session && typeof req.flash === 'function') req.flash('error_msg', 'Your account has been deactivated.');
            return res.redirect('/auth/login');
        }
        return next();
    }
    if (req.originalUrl.startsWith('/api/')) {
        return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    if (req.session) {
        req.session.returnTo = req.originalUrl;
        if (typeof req.flash === 'function') req.flash('error_msg', 'Please log in to access this page.');
    }
    res.redirect('/auth/login');
};

const requireRole = (...roles) => (req, res, next) => {
    if (req.session && req.session.user && roles.includes(req.session.user.role)) {
        return next();
    }
    if (req.originalUrl.startsWith('/api/')) {
        return res.status(403).json({ success: false, message: 'Forbidden: insufficient privileges.' });
    }
    return res.status(403).render('errors/500', {
        title: '403 - Access Denied',
        statusCode: 403,
        errorTitle: 'Access Denied (403)',
        errorMessage: 'You do not have permission to access this area.',
        user: req.session && req.session.user ? req.session.user : null
    });
};

const isAdmin = requireRole('admin');

const isGuest = (req, res, next) => {
    if (req.session && req.session.user) {
        return res.redirect('/dashboard');
    }
    next();
};

let bannerCache = { value: null, expiresAt: 0 };
const BANNER_CACHE_TTL_MS = 30 * 1000;
const unreadCache = new Map();
const UNREAD_CACHE_TTL_MS = 15 * 1000;

const getAnnouncementBanner = async () => {
    const now = Date.now();
    if (now < bannerCache.expiresAt) {
        return bannerCache.value;
    }
    const bannerSetting = await SiteSetting.findOne({ key: 'announcement' }).lean();
    const value = (bannerSetting && bannerSetting.value && bannerSetting.value.enabled)
        ? bannerSetting.value
        : null;
    bannerCache = { value, expiresAt: now + BANNER_CACHE_TTL_MS };
    return value;
};

const getCachedUnreadCount = async (userId) => {
    const key = String(userId);
    const now = Date.now();
    const cached = unreadCache.get(key);
    if (cached && now < cached.expiresAt) {
        return cached.count;
    }
    const count = await Notification.countDocuments({ user: userId, isRead: false });
    unreadCache.set(key, { count, expiresAt: now + UNREAD_CACHE_TTL_MS });
    return count;
};

const attachUser = async (req, res, next) => {
    const sessionUser = req.session ? req.session.user || null : null;
    res.locals.user = sessionUser;
    res.locals.isAdmin = Boolean(sessionUser && sessionUser.role === 'admin');
    res.locals.isStaff = Boolean(sessionUser && (sessionUser.role === 'admin' || sessionUser.role === 'faculty'));
    res.locals.success_msg = req.flash('success_msg');
    res.locals.error_msg = req.flash('error_msg');
    res.locals.error = req.flash('error');
    res.locals.unreadCount = 0;
    res.locals.siteBanner = null;
    res.locals.currentPath = req.path;
    res.locals.assetVersion = process.env.ASSET_VERSION || '8';
    res.locals.demoMode = String(process.env.DEMO_MODE || '').trim().toLowerCase() === 'true';

    // Skip DB queries for non-GET requests, API routes, and binary file routes
    if (req.method !== 'GET' || req.path.startsWith('/api/') || req.path.startsWith('/files/')) {
        return next();
    }

    try {
        const [unreadCount, siteBanner] = await Promise.all([
            sessionUser ? getCachedUnreadCount(sessionUser._id) : Promise.resolve(0),
            getAnnouncementBanner()
        ]);
        res.locals.unreadCount = unreadCount;
        res.locals.siteBanner = siteBanner;
    } catch (err) {
        console.error('attachUser Middleware Error:', err);
    }
    next();
};

module.exports = {
    isAuthenticated,
    isAdmin,
    requireRole,
    isGuest,
    attachUser
};
