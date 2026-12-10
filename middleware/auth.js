const Notification = require('../models/Notification');
const SiteSetting = require('../models/SiteSetting');

const isAuthenticated = (req, res, next) => {
    if (req.session && req.session.user) {
        if (req.session.user.isActive === false) {
            req.session.destroy();
            if (req.session && typeof req.flash === 'function') req.flash('error_msg', 'Your account has been deactivated.');
            return res.redirect('/auth/login');
        }
        return next();
    }
    if (req.session) {
        req.session.returnTo = req.originalUrl;
        if (typeof req.flash === 'function') req.flash('error_msg', 'Please log in to access this page.');
    }
    res.redirect('/auth/login');
};

const isAdmin = (req, res, next) => {
    if (req.session && req.session.user && req.session.user.role === 'admin') {
        return next();
    }
    if (req.session && typeof req.flash === 'function') req.flash('error_msg', 'Access denied. Administrator privileges required.');
    res.redirect('/dashboard');
};

const isGuest = (req, res, next) => {
    if (req.session && req.session.user) {
        return res.redirect('/dashboard');
    }
    next();
};

let bannerCache = { value: null, expiresAt: 0 };
const BANNER_CACHE_TTL_MS = 30 * 1000;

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

const attachUser = async (req, res, next) => {
    res.locals.user = req.session ? req.session.user || null : null;
    res.locals.success_msg = req.flash('success_msg');
    res.locals.error_msg = req.flash('error_msg');
    res.locals.error = req.flash('error');
    res.locals.unreadCount = 0;
    res.locals.siteBanner = null;
    res.locals.currentPath = req.path;
    res.locals.demoMode = String(process.env.DEMO_MODE || '').trim().toLowerCase() === 'true';

    try {
        const [unreadCount, siteBanner] = await Promise.all([
            res.locals.user
                ? Notification.countDocuments({ user: res.locals.user._id, isRead: false })
                : Promise.resolve(0),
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
    isGuest,
    attachUser
};
