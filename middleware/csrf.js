const crypto = require('crypto');

/**
 * Session-backed CSRF protection middleware.
 * Generates a per-session token and validates it on state-changing requests.
 */
const csrfProtection = (req, res, next) => {
    if (!req.session) {
        return next(new Error('Session is required for CSRF protection'));
    }

    if (!req.session.csrfToken) {
        req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    }

    res.locals.csrfToken = req.session.csrfToken;

    const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
    if (safeMethods.includes(req.method)) {
        return next();
    }

    const submittedToken =
        (req.body && req.body._csrf) ||
        req.headers['x-csrf-token'] ||
        (req.query && req.query._csrf) ||
        '';

    const expected = Buffer.from(String(req.session.csrfToken));
    const actual = Buffer.from(String(submittedToken));

    const isValid =
        expected.length === actual.length &&
        crypto.timingSafeEqual(expected, actual);

    if (isValid) {
        return next();
    }

    if (req.originalUrl.startsWith('/api/') || req.xhr || (req.headers.accept && req.headers.accept.includes('application/json'))) {
        return res.status(403).json({ success: false, message: 'Invalid or missing CSRF token.' });
    }

    if (typeof req.flash === 'function') {
        req.flash('error_msg', 'Your form session expired. Please try again.');
    }
    const backUrl = req.get('Referer') || '/';
    return res.redirect(backUrl);
};

module.exports = csrfProtection;
