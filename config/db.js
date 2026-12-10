
const mongoose = require('mongoose');

let connectionPromise = null;

const connectDB = async () => {
    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }

    if (!process.env.MONGODB_URI) {
        throw new Error('MONGODB_URI environment variable is missing');
    }

    if (!connectionPromise) {
        connectionPromise = mongoose.connect(
            process.env.MONGODB_URI,
            {
                serverSelectionTimeoutMS: 10000,
                maxPoolSize: 10
            }
        ).catch((error) => {
            connectionPromise = null;
            throw error;
        });
    }

    await connectionPromise;

    console.log(
        `MongoDB Connected: ${mongoose.connection.host}`
    );

    return mongoose.connection;
};

module.exports = connectDB;
