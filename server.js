
require('dotenv').config();

const express = require('express');
const path = require('path');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');
const expressLayouts = require('express-ejs-layouts');
const helmet = require('helmet');
const methodOverride = require('method-override');
const flash = require('connect-flash');
const morgan = require('morgan');
const compression = require('compression');
const mongoose = require('mongoose');

const connectDB = require('./config/db');
const seedDemoUsers = require('./seed/demo-users');

const {
    attachUser
} = require('./middleware/auth');
const csrfProtection = require('./middleware/csrf');

const {
    notFoundHandler,
    errorHandler
} = require('./middleware/errorHandler');

// Route imports
const mainRoutes = require('./routes/main');
const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const noticesRoutes = require('./routes/notices');
const eventsRoutes = require('./routes/events');
const resourcesRoutes = require('./routes/resources');
const communityRoutes = require('./routes/community');
const groupsRoutes = require('./routes/groups');
const profileRoutes = require('./routes/profile');
const notificationsRoutes = require('./routes/notifications');
const searchRoutes = require('./routes/search');
const apiRoutes = require('./routes/api');
const adminRoutes = require('./routes/admin');

const app = express();

// Register Mongoose Models
require('./models/User');
require('./models/Notice');
require('./models/Event');
require('./models/Resource');
require('./models/Post');
require('./models/Comment');
require('./models/Group');
require('./models/Notification');
require('./models/Report');
require('./models/ContactMessage');
require('./models/SiteSetting');
require('./models/ActivityLog');

// Vercel runs behind a proxy
app.set('trust proxy', 1);

// Core Middleware
app.use(helmet({
    contentSecurityPolicy: false
}));

app.use(compression());
if (process.env.NODE_ENV !== 'production') {
    app.use(morgan('dev'));
    app.use((req, res, next) => {
        const start = performance.now();
        res.on('finish', () => {
            const ms = Math.round(performance.now() - start);
            if (ms > 300) {
                console.warn(`[SLOW ROUTE] ${req.method} ${req.originalUrl} took ${ms}ms`);
            }
        });
        next();
    });
}

app.use(express.json());
app.use(express.urlencoded({
    extended: true
}));

app.use(methodOverride('_method'));

// Static assets are served from public/ by Vercel.
// Keep express.static for local development.
app.use(express.static(
    path.join(__dirname, 'public'),
    {
        maxAge: process.env.NODE_ENV === 'production' ? '365d' : 0,
        immutable: process.env.NODE_ENV === 'production'
    }
));

// EJS View Engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(expressLayouts);
app.set('layout', 'partials/layout');

// Session middleware is initialized after MongoDB
// connects, reusing Mongoose's MongoDB client.
let sessionMiddleware = null;
let demoSeedPromise = null;

const User = require('./models/User');
const isDemoMode = () => String(process.env.DEMO_MODE || '').trim().toLowerCase() === 'true';

app.use(async (req, res, next) => {
    try {
        await connectDB();

        if (!demoSeedPromise) {
            demoSeedPromise = (async () => {
                if (isDemoMode() || (await User.estimatedDocumentCount()) === 0) {
                    await seedDemoUsers();
                }
            })().catch((error) => {
                demoSeedPromise = null;
                throw error;
            });
        }
        await demoSeedPromise;

        if (!sessionMiddleware) {
            if (!process.env.SESSION_SECRET) {
                const err = new Error('SESSION_SECRET environment variable is missing');
                err.statusCode = 500;
                throw err;
            }

            const store = MongoStore.create({
                client: mongoose.connection.getClient(),
                dbName: mongoose.connection.db.databaseName,
                collectionName: 'sessions',
                touchAfter: 24 * 3600
            });

            store.on('error', (error) => {
                console.error('Session store error:', error.message);
            });

            sessionMiddleware = session({
                secret: process.env.SESSION_SECRET,
                resave: false,
                saveUninitialized: false,
                store,
                cookie: {
                    maxAge: 1000 * 60 * 60 * 24 * 7,
                    httpOnly: true,
                    secure: process.env.NODE_ENV === 'production',
                    sameSite: 'lax'
                }
            });
        }

        return sessionMiddleware(req, res, next);

    } catch (error) {
        console.error('Application initialization error:', error);
        if (!error.statusCode) {
            error.statusCode = 503;
        }
        return next(error);
    }
});

// Flash Messages
app.use(flash());

// CSRF Protection
app.use(csrfProtection);

// Attach Global User & App Variables
app.use(attachUser);

// Mount Application Routes
app.use('/', mainRoutes);
app.use('/auth', authRoutes);
app.use('/dashboard', dashboardRoutes);
app.use('/notices', noticesRoutes);
app.use('/events', eventsRoutes);
app.use('/resources', resourcesRoutes);
app.use('/study-hub', resourcesRoutes);
app.use('/community', communityRoutes);
app.use('/groups', groupsRoutes);
app.use('/profile', profileRoutes);
app.use('/notifications', notificationsRoutes);
app.use('/search', searchRoutes);
app.use('/api', apiRoutes);
app.use('/admin', adminRoutes);

// Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

// Export Express app for Vercel
module.exports = app;

// Start normal HTTP server for local development
if (require.main === module) {
    const PORT = process.env.PORT || 3000;

    app.listen(PORT, () => {
        console.log(
            `Campus Connect running at http://localhost:${PORT}`
        );
    });
}
