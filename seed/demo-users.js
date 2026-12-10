const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const User = require('../models/User');

async function seedDemoUsers() {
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

    if (process.env.FORCE_DEMO_RESET !== 'true') {
        const existing = await User.find(
            { email: { $in: accounts.map((a) => a.email) } },
            'email'
        ).lean();
        if (existing.length === accounts.length) {
            return;
        }
    }

    await Promise.all(accounts.map(async (account) => {
        const { password: plainPassword, ...profile } = account;
        const password = await bcrypt.hash(plainPassword, 10);
        const result = await User.updateOne(
            { email: profile.email },
            { $set: { ...profile, password, isActive: true } },
            { upsert: true }
        );
        console.log(result.upsertedCount ? `Created demo account: ${profile.email}` : `Updated demo account: ${profile.email}`);
    }));
}

if (require.main === module) {
    require('dotenv').config();

    const run = async () => {
        if (!process.env.MONGODB_URI) {
            throw new Error('MONGODB_URI environment variable is missing');
        }

        await mongoose.connect(process.env.MONGODB_URI);
        await seedDemoUsers();
    };

    run()
        .catch((error) => {
            console.error('Demo user seeding failed:', error);
            process.exitCode = 1;
        })
        .finally(async () => {
            if (mongoose.connection.readyState !== 0) {
                await mongoose.disconnect();
            }
        });
}

module.exports = seedDemoUsers;
