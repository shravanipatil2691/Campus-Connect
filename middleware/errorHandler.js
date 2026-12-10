const notFoundHandler = (req, res, next) => {
    res.status(404).render('errors/404', { title: '404 - Page Not Found' });
};

const errorHandler = (err, req, res, next) => {
    console.error('Unhandled Application Error:', err);
    const statusCode = Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 600
        ? err.statusCode
        : 500;
    const serviceUnavailable = statusCode === 503;

    res.status(statusCode).render('errors/500', {
        title: serviceUnavailable ? '503 - Service Unavailable' : '500 - Server Error',
        statusCode,
        errorTitle: serviceUnavailable ? 'Service Temporarily Unavailable' : 'Internal Server Error',
        errorMessage: process.env.NODE_ENV === 'development'
            ? err.message
            : serviceUnavailable
                ? 'The application cannot reach its database. Check the connection and try again.'
                : 'An unexpected error occurred.',
        user: req.session && req.session.user ? req.session.user : null
    });
};

module.exports = { notFoundHandler, errorHandler };
