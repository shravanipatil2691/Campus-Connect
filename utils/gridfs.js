const mongoose = require('mongoose');
const { Readable } = require('stream');

/**
 * Returns a MongoDB GridFSBucket instance for uploaded files.
 */
function getBucket() {
    if (!mongoose.connection || !mongoose.connection.db) {
        throw new Error('MongoDB connection is not initialized');
    }
    return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
        bucketName: 'uploads'
    });
}

/**
 * Uploads an in-memory file buffer to MongoDB GridFS and returns its URL path.
 */
function uploadBufferToGridFS(buffer, filename, contentType) {
    return new Promise((resolve, reject) => {
        const bucket = getBucket();
        const uploadStream = bucket.openUploadStream(filename, {
            contentType: contentType || 'application/octet-stream'
        });

        Readable.from(buffer)
            .pipe(uploadStream)
            .on('error', reject)
            .on('finish', () => {
                resolve(`/files/${uploadStream.id.toString()}`);
            });
    });
}

/**
 * Streams a file from GridFS to the HTTP response.
 */
async function streamFromGridFS(fileId, res, downloadName = null) {
    if (!mongoose.Types.ObjectId.isValid(fileId)) {
        return false;
    }

    const bucket = getBucket();
    const objectId = new mongoose.Types.ObjectId(fileId);
    const files = await bucket.find({ _id: objectId }).limit(1).toArray();

    if (!files || files.length === 0) {
        return false;
    }

    const fileDoc = files[0];
    res.setHeader('Content-Type', fileDoc.contentType || 'application/octet-stream');
    if (downloadName) {
        const safeName = String(downloadName).replace(/["\r\n]/g, '_');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    } else {
        res.setHeader('Cache-Control', 'public, max-age=86400');
    }

    return new Promise((resolve, reject) => {
        const downloadStream = bucket.openDownloadStream(objectId);
        downloadStream.on('error', reject);
        downloadStream.on('end', () => resolve(true));
        downloadStream.pipe(res);
    });
}

module.exports = {
    uploadBufferToGridFS,
    streamFromGridFS
};
