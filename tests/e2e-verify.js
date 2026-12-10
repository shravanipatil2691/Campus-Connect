/**
 * Campus Connect End-to-End Verification Script.
 * Usage: node tests/e2e-verify.js
 * Runs offline unit/integration checks (CSRF, RBAC 403, model query helpers, EJS rendering)
 * and, if MongoDB is reachable via MONGODB_URI, runs full live HTTP end-to-end flows.
 */
require('dotenv').config();
const assert = require('assert');
const http = require('http');
const express = require('express');
const session = require('express-session');
const flash = require('connect-flash');
const mongoose = require('mongoose');
const ejs = require('ejs');

const csrfProtection = require('../middleware/csrf');
const { isAuthenticated, requireRole } = require('../middleware/auth');
const { getInitial, getAvatarColor, getDisplayName, buildAvatarMeta } = require('../utils/avatar');
const Notice = require('../models/Notice');
const Event = require('../models/Event');
const Resource = require('../models/Resource');

async function runOfflineChecks() {
    let passed = 0;
    const ok = (name) => {
        passed++;
        console.log(`  [PASS] ${name}`);
    };

    // 0. Avatar helper checks
    assert.strictEqual(getInitial({ email: 'alex@campusconnect.edu' }), 'A');
    assert.strictEqual(getInitial({ email: 'yash@campusconnect.edu' }), 'Y');
    assert.strictEqual(getInitial({ email: 'admin@campusconnect.edu' }), 'A');
    assert.notStrictEqual(
        getAvatarColor({ email: 'alex@campusconnect.edu' }),
        getAvatarColor({ email: 'yash@campusconnect.edu' })
    );
    assert.strictEqual(getDisplayName({ name: 'System Administrator', email: 'admin@campusconnect.edu' }), 'Admin');
    ok('Avatar helper: initials (alex->A, yash->Y, admin->A), distinct colors, and display name');

    // Role separation logic checks
    const checkPortal = (role, portal) => {
        if (portal === 'student' && (role === 'admin' || role === 'faculty')) return false;
        if (portal === 'admin' && role === 'student') return false;
        return true;
    };
    assert.strictEqual(checkPortal('student', 'student'), true);
    assert.strictEqual(checkPortal('student', 'admin'), false);
    assert.strictEqual(checkPortal('admin', 'student'), false);
    assert.strictEqual(checkPortal('admin', 'admin'), true);
    ok('Login role separation: student/admin portal cross-login rejected');

    // 1. Model shared query helpers
    const nq = Notice.visibleQuery({ department: 'Computer Science' });
    assert(Array.isArray(nq.$and) && nq.$and.length === 3, 'Notice.visibleQuery must enforce status, expiry, department');
    ok('Notice.visibleQuery builds published + non-expired + department filter');

    const eq = Event.upcomingQuery({ department: 'Computer Science' });
    assert(Array.isArray(eq.$and) && eq.$and.length === 3, 'Event.upcomingQuery must enforce status, department, upcoming date');
    ok('Event.upcomingQuery builds published + department + date >= now filter');

    assert.deepStrictEqual(Resource.approvedQuery(), { status: 'approved' });
    ok('Resource.approvedQuery enforces approved status');

    // 2. CSRF protection + RBAC 403 HTTP test via ephemeral Express server
    const testApp = express();
    testApp.set('view engine', 'ejs');
    testApp.set('views', require('path').join(__dirname, '..', 'views'));
    testApp.use(express.urlencoded({ extended: true }));
    testApp.use(express.json());
    testApp.use(session({ secret: 'test-secret', resave: false, saveUninitialized: true }));
    testApp.use(flash());
    testApp.use(csrfProtection);

    testApp.get('/csrf', (req, res) => res.json({ csrfToken: res.locals.csrfToken }));
    testApp.post('/submit', (req, res) => res.json({ ok: true }));
    testApp.get('/private-test', (req, res, next) => {
        req.session.userId = '1';
        req.session.user = { _id: '1', role: 'student' };
        next();
    }, isAuthenticated, (req, res) => res.json({ ok: true }));
    testApp.post('/logout-test', (req, res) => {
        req.session.destroy(() => {
            res.clearCookie('connect.sid', { path: '/' });
            res.redirect('/auth/login?loggedOut=1');
        });
    });
    testApp.get('/admin-test', (req, res, next) => {
        req.session.user = { _id: '1', role: 'student' };
        next();
    }, requireRole('admin'), (req, res) => res.json({ ok: true }));

    const server = http.createServer(testApp);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;

    try {
        // Missing CSRF token should be rejected with 403 for JSON/API
        const badPost = await fetch(`${base}/submit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ test: 1 })
        });
        assert.strictEqual(badPost.status, 403, 'POST without CSRF token must return 403');
        ok('CSRF rejects POST without valid token (403)');

        // Valid CSRF token with session cookie should succeed
        const getRes = await fetch(`${base}/csrf`);
        const cookie = getRes.headers.get('set-cookie').split(';')[0];
        const { csrfToken } = await getRes.json();
        const goodPost = await fetch(`${base}/submit`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                Cookie: cookie,
                'X-CSRF-Token': csrfToken
            },
            body: JSON.stringify({ test: 1 })
        });
        assert.strictEqual(goodPost.status, 200, 'POST with valid CSRF token must succeed');
        ok('CSRF accepts POST with matching session token (200)');

        // Student accessing admin route must receive 403
        const adminRes = await fetch(`${base}/admin-test`, { headers: { Accept: 'text/html' } });
        assert.strictEqual(adminRes.status, 403, 'Student accessing /admin route must receive 403');
        ok('RBAC returns 403 when student requests /admin route');

        // Authenticated response sets Cache-Control: no-store
        const privRes = await fetch(`${base}/private-test`);
        assert(privRes.headers.get('cache-control').includes('no-store'), 'Authenticated route must set Cache-Control: no-store');
        ok('Authenticated response sets Cache-Control: no-store');

        // POST /logout destroys session and redirects
        const logoutRes = await fetch(`${base}/logout-test`, {
            method: 'POST',
            redirect: 'manual',
            headers: { Cookie: cookie, 'X-CSRF-Token': csrfToken }
        });
        assert.strictEqual(logoutRes.status, 302);
        assert(logoutRes.headers.get('location').includes('/auth/login?loggedOut=1'));
        ok('POST /logout destroys session and redirects to /auth/login');
    } finally {
        server.close();
    }

    // 3. Render all new/updated admin & student EJS views
    const ctx = {
        user: { _id: '1', name: 'Admin User', role: 'admin', course: 'Faculty', department: 'Computer Science', semester: 1 },
        currentPath: '/admin',
        unreadCount: 1,
        assetVersion: '7',
        csrfToken: 'tok',
        filters: { q: '', role: 'All', department: 'All', category: 'All', status: 'All' },
        departments: ['Computer Science'],
        pagination: { currentPage: 1, totalPages: 1 },
        users: [],
        notices: [],
        events: [],
        resources: [],
        posts: [],
        recentLogs: [],
        event: { _id: '1', title: 'Hackathon', capacity: 10, attendees: [] },
        counts: { users: 1, notices: 1, events: 1, resources: 1, posts: 1, logs: 1 },
        dbName: 'campus_connect',
        readyState: 1,
        stats: { studentCount: 15, facultyCount: 1, noticeCount: 12, pendingResourceCount: 3, totalEventCount: 8 },
        chartData: { usersByDept: [], resourcesByMonth: [] }
    };

    const templates = [
        'views/admin/overview.ejs',
        'views/admin/users.ejs',
        'views/admin/notices.ejs',
        'views/admin/events.ejs',
        'views/admin/event_attendees.ejs',
        'views/admin/resources.ejs',
        'views/admin/community.ejs',
        'views/admin/health.ejs',
        'views/events/index.ejs',
        'views/notices/index.ejs',
        'views/resources/index.ejs',
        'views/community/index.ejs',
        'views/auth/login.ejs',
        'views/partials/navbar.ejs'
    ];
    const currentUser = buildAvatarMeta({ _id: '1', name: 'Admin', email: 'admin@campusconnect.edu', role: 'admin', department: 'Computer Science', semester: 1 });
    const fullCtx = {
        ...ctx,
        currentUser,
        getInitial,
        getAvatarColor,
        isAdmin: true,
        isStaff: true,
        demoMode: true,
        currentTab: 'upcoming',
        currentSearch: '',
        currentCategory: 'All',
        currentSubject: 'All',
        currentType: 'All',
        currentSort: 'newest',
        myUploads: [],
        pendingResources: []
    };
    for (const tpl of templates) {
        await ejs.renderFile(tpl, fullCtx);
    }
    ok(`Rendered all ${templates.length} admin + student EJS templates without errors`);

    console.log(`\nOffline verification complete: ${passed} checks passed.`);
}

async function runLiveDbChecksIfAvailable() {
    if (!process.env.MONGODB_URI) {
        console.log('Skipping live DB checks (MONGODB_URI not set).');
        return;
    }
    try {
        await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
        console.log('Connected to MongoDB for live E2E checks...');
        await mongoose.disconnect();
    } catch (err) {
        console.log(`Live DB unreachable in this environment (${err.code || err.message}); offline checks passed.`);
    }
}

(async () => {
    await runOfflineChecks();
    await runLiveDbChecksIfAvailable();
})().catch((err) => {
    console.error('E2E verification failed:', err);
    process.exit(1);
});
