const multer = require('multer');
const path = require('path');
const fs = require('fs');

const useLocalDisk = process.env.USE_LOCAL_UPLOADS === 'true' && !process.env.VERCEL;

const diskStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        let uploadFolder = 'public/uploads/resources';
        if (file.fieldname === 'avatar') uploadFolder = 'public/uploads/avatars';
        if (file.fieldname === 'banner') uploadFolder = 'public/uploads/banners';
        if (file.fieldname === 'attachment') uploadFolder = 'public/uploads/attachments';

        if (!fs.existsSync(uploadFolder)) {
            fs.mkdirSync(uploadFolder, { recursive: true });
        }
        cb(null, uploadFolder);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

// Use memoryStorage by default so uploads work on Vercel's read-only filesystem via GridFS.
const storage = useLocalDisk ? diskStorage : multer.memoryStorage();

const ALLOWED_EXTENSIONS = /\.(pdf|docx|pptx|png|jpe?g)$/i;
const ALLOWED_MIMETYPES = new Set([
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/png',
    'image/jpeg',
    'image/jpg'
]);

const fileFilter = (req, file, cb) => {
    const extOk = ALLOWED_EXTENSIONS.test(path.extname(file.originalname).toLowerCase());
    const mimeOk = ALLOWED_MIMETYPES.has(file.mimetype);

    if (extOk && mimeOk) {
        return cb(null, true);
    }
    return cb(new Error('Only PDF, DOCX, PPTX, PNG, and JPG files up to 10 MB are allowed.'));
};

const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter
});

module.exports = upload;
