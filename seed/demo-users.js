require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const User = require('../models/User');

async function seedDemoUsers() {
    if (!process.env.MONGODB_URI) {
        throw new Error('MONGODB_URI environment variable is missing');
    }

    await mongoose.connect(process.env.MONGODB_URI);

    const accounts = [
        {
            name: 'System Administrator',
            email: (process.env.ADMIN_EMAIL || 'admin@campusconnect.edu').toLowerCase(),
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
        }
    ];

    for (const account of accounts) {
        const password = await bcrypt.hash(account.password, 10);
        const { email, ...profile } = account;
        const result = await User.updateOne(
            { email },
            { $setOnInsert: { ...profile, email, password, isActive: true } },
            { upsert: true }
        );
        console.log(result.upsertedCount ? `Created demo account: ${email}` : `Demo account already exists: ${email}`);
    }
}

seedDemoUsers()
    .catch((error) => {
        console.error('Demo user seeding failed:', error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
