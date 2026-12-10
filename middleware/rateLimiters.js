const rateLimit = require('express-rate-limit');

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // Limit each IP to 10 auth attempts per 15 minutes
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        if (typeof req.flash === 'function') {
            req.flash('error_msg', 'Too many sign-in attempts. Please wait 15 minutes and try again.');
        }
        return res.status(429).redirect(req.originalUrl.includes('signup') ? '/auth/signup' : '/auth/login');
    }
});

module.exports = { authLimiter };
