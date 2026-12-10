const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const User = require('../models/User');
const Notice = require('../models/Notice');
const Event = require('../models/Event');
const Resource = require('../models/Resource');
const Post = require('../models/Post');

async function seedDemoUsers(options = {}) {
    const forceFullSeed = Boolean(options.forceFullSeed);
    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@campusconnect.edu').toLowerCase();
    const accounts = [
        {
            name: 'System Administrator',
            email: adminEmail,
            password: process.env.ADMIN_PASSWORD || 'adminpassword123',
            role: 'admin',
            department: 'Computer Science',
            course: 'Faculty',
            bio: 'Head administrator for Campus Connect portal.'
        },
        {
            name: 'Alex Johnson',
            email: 'alex@campusconnect.edu',
            password: 'password123',
            role: 'student',
            course: 'B.Tech',
            department: 'Computer Science',
            year: 3,
            semester: 5,
            bio: 'Hello! I am a student in Computer Science.'
        },
        {
            name: 'Dr. Priya Sharma',
            email: 'faculty@campusconnect.edu',
            password: 'password123',
            role: 'faculty',
            course: 'Faculty',
            department: 'Computer Science',
            bio: 'Associate Professor in Computer Science.'
        }
    ];

    if (adminEmail === 'alex@campusconnect.edu') {
        throw new Error('ADMIN_EMAIL must be different from the demo student email');
    }

    if (!forceFullSeed && process.env.FORCE_DEMO_RESET !== 'true') {
        const existing = await User.find({ email: { $in: accounts.map((a) => a.email) } }, 'email').lean();
        if (existing.length === accounts.length) {
            return;
        }
    }

    await Promise.all(accounts.map(async (account) => {
        const { password: plainPassword, ...profile } = account;
        const password = await bcrypt.hash(plainPassword, 10);
        await User.updateOne(
            { email: profile.email },
            { $set: { ...profile, password, isActive: true, isBlocked: false } },
            { upsert: true }
        );
    }));

    // Seed sample demo content if requested or if notices collection is empty
    const hasNotices = (await Notice.estimatedDocumentCount()) > 0;
    if (!forceFullSeed && hasNotices) {
        return;
    }

    const [adminDoc, alexDoc] = await Promise.all([
        User.findOne({ email: adminEmail }).lean(),
        User.findOne({ email: 'alex@campusconnect.edu' }).lean()
    ]);
    if (!adminDoc || !alexDoc) return;

    if (forceFullSeed) {
        await Promise.all([Notice.deleteMany({}), Event.deleteMany({}), Resource.deleteMany({}), Post.deleteMany({})]);
    }

    const extraPass = await bcrypt.hash('password123', 10);
    const extraStudents = [];
    for (let i = 1; i <= 12; i++) {
        const dept = ['Computer Science', 'Information Technology', 'Electronics'][i % 3];
        const email = `student${i}@campusconnect.edu`;
        await User.updateOne(
            { email },
            { $setOnInsert: { name: `Demo Student ${i}`, email, password: extraPass, role: 'student', course: 'B.Tech', department: dept, semester: (i % 6) + 1, isActive: true, isBlocked: false } },
            { upsert: true }
        );
        extraStudents.push(email);
    }

    const cats = ['Exam', 'Academic', 'Event', 'Placement', 'General'];
    for (let i = 0; i < 8; i++) {
        await Notice.create({
            title: `Demo Notice #${i + 1}: ${cats[i % cats.length]} Update`,
            description: `Official campus announcement #${i + 1} for students and faculty.`,
            category: cats[i % cats.length],
            isPinned: i === 0,
            isUrgent: i === 0 || i === 1,
            status: 'published',
            department: 'All',
            author: adminDoc._id
        });
    }

    for (let i = 0; i < 6; i++) {
        const isPast = i >= 4;
        await Event.create({
            title: `Demo Event #${i + 1}: Campus ${i % 2 === 0 ? 'Workshop' : 'Meetup'}`,
            description: `Interactive session #${i + 1} at Main Campus.`,
            category: i % 2 === 0 ? 'Workshop' : 'Cultural',
            date: isPast ? new Date(Date.now() - (i + 1) * 86400000) : new Date(Date.now() + (i + 2) * 86400000),
            time: '10:00 AM - 01:00 PM',
            venue: `Auditorium ${(i % 3) + 1}`,
            capacity: i === 0 ? 2 : 80,
            status: 'published',
            department: 'All',
            attendees: i === 0 ? [alexDoc._id] : [],
            author: adminDoc._id
        });
    }

    for (let i = 1; i <= 15; i++) {
        await Resource.create({
            title: `Demo Resource #${i} - Lecture Notes`,
            description: `Study material #${i} for semester ${(i % 6) + 1}.`,
            subject: ['Data Structures', 'Operating Systems', 'Computer Networks', 'Database Systems'][i % 4],
            department: ['Computer Science', 'Information Technology', 'Electronics'][i % 3],
            semester: (i % 6) + 1,
            type: 'Notes',
            linkUrl: 'https://developer.mozilla.org',
            uploadedBy: alexDoc._id,
            status: i > 12 ? 'pending' : 'approved'
        });
    }

    for (let i = 1; i <= 8; i++) {
        await Post.create({
            title: `Demo Discussion #${i}`,
            content: `Peer discussion thread #${i} on campus projects and exam prep.`,
            topic: ['Doubt', 'Discussion', 'Study-group'][i % 3],
            author: alexDoc._id
        });
    }
}

if (require.main === module) {
    require('dotenv').config();
    const run = async () => {
        if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI environment variable is missing');
        await mongoose.connect(process.env.MONGODB_URI);
        await seedDemoUsers({ forceFullSeed: true });
        console.log('Demo data seeded successfully!');
    };
    run()
        .catch((error) => { console.error('Demo user seeding failed:', error); process.exitCode = 1; })
        .finally(async () => { if (mongoose.connection.readyState !== 0) await mongoose.disconnect(); });
}

module.exports = seedDemoUsers;
