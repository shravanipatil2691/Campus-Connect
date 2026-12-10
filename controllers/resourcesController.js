const path = require('path');
const Resource = require('../models/Resource');
const getPagination = require('../utils/pagination');
const { uploadBufferToGridFS, streamFromGridFS } = require('../utils/gridfs');

exports.getResources = async (req, res) => {
    try {
        const { subject, semester, type, search, sort = 'newest', page = 1 } = req.query;
        let query = { status: 'approved' };

        if (subject && subject !== 'All') query.subject = subject;
        if (semester && semester !== 'All') query.semester = parseInt(semester);
        if (type && type !== 'All') query.type = type;
        if (search) {
            query.$or = [
                { title: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } },
                { subject: { $regex: search, $options: 'i' } }
            ];
        }

        let sortOption = { createdAt: -1 };
        if (sort === 'most_liked') sortOption = { 'likes.length': -1, createdAt: -1 };
        if (sort === 'most_downloaded') sortOption = { downloads: -1, createdAt: -1 };

        const limit = 12;
        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const isAdmin = req.session.user && req.session.user.role === 'admin';
        const [totalItems, resources, myUploads, pendingResources] = await Promise.all([
            Resource.countDocuments(query),
            Resource.find(query)
                .sort(sortOption)
                .skip((pageNum - 1) * limit)
                .limit(limit)
                .populate('uploadedBy', 'name department')
                .lean(),
            Resource.find({ uploadedBy: req.session.user._id }).sort({ createdAt: -1 }).lean(),
            isAdmin
                ? Resource.find({ status: 'pending' }).sort({ createdAt: -1 }).populate('uploadedBy', 'name email').lean()
                : Promise.resolve([])
        ]);
        const pagination = getPagination(pageNum, limit, totalItems);

        res.render('resources/index', {
            title: 'Study Hub & Resources - Campus Connect',
            resources,
            myUploads,
            pendingResources,
            pagination,
            currentSubject: subject || 'All',
            currentSemester: semester || 'All',
            currentType: type || 'All',
            currentSearch: search || '',
            currentSort: sort
        });
    } catch (err) {
        console.error('getResources Error:', err);
        req.flash('error_msg', 'Could not load study resources.');
        res.redirect('/dashboard');
    }
};

exports.getUpload = (req, res) => {
    res.render('resources/upload', { title: 'Upload Resource - Campus Connect' });
};

exports.postUpload = async (req, res) => {
    try {
        const { title, description, subject, semester, type, linkUrl } = req.body;
        let filePath = '';
        let originalName = '';
        let size = 0;

        if (req.file) {
            originalName = req.file.originalname;
            size = req.file.size;
            if (req.file.buffer) {
                filePath = await uploadBufferToGridFS(req.file.buffer, originalName, req.file.mimetype);
            } else if (req.file.filename) {
                filePath = '/uploads/resources/' + req.file.filename;
            }
        }

        await Resource.create({
            title,
            description,
            subject,
            semester: parseInt(semester) || 1,
            type,
            filePath,
            linkUrl: type === 'link' ? linkUrl : '',
            originalName,
            size,
            uploadedBy: req.session.user._id,
            status: 'pending'
        });

        req.flash('success_msg', 'Resource uploaded successfully! It is currently pending administrator approval before being publicly visible.');
        res.redirect('/resources');
    } catch (err) {
        console.error('postUpload Error:', err);
        req.flash('error_msg', 'Resource upload failed. Please try again.');
        res.redirect('/resources/upload');
    }
};

exports.downloadResource = async (req, res) => {
    try {
        const resource = await Resource.findByIdAndUpdate(
            req.params.id,
            { $inc: { downloads: 1 } },
            { new: true }
        );

        if (!resource) {
            req.flash('error_msg', 'Resource file not found.');
            return res.redirect('/resources');
        }

        if (resource.linkUrl) {
            return res.redirect(resource.linkUrl);
        }

        if (resource.filePath) {
            if (resource.filePath.startsWith('/files/')) {
                const fileId = resource.filePath.replace('/files/', '');
                const streamed = await streamFromGridFS(fileId, res, resource.originalName || 'download');
                if (streamed) return;
            } else {
                const absolutePath = path.join(__dirname, '..', 'public', resource.filePath);
                return res.download(absolutePath, resource.originalName || 'download');
            }
        }

        req.flash('error_msg', 'No valid file download path found.');
        res.redirect('/resources');
    } catch (err) {
        console.error('downloadResource Error:', err);
        req.flash('error_msg', 'Error downloading resource.');
        res.redirect('/resources');
    }
};

exports.deleteOwnResource = async (req, res) => {
    try {
        const resource = await Resource.findById(req.params.id);
        if (!resource) {
            req.flash('error_msg', 'Resource not found.');
            return res.redirect('/profile');
        }
        const isOwner = resource.uploadedBy.toString() === req.session.user._id.toString();
        if (!isOwner && req.session.user.role !== 'admin') {
            return res.status(403).send('Forbidden');
        }
        await Resource.findByIdAndDelete(req.params.id);
        req.flash('success_msg', 'Resource deleted.');
        res.redirect('/profile');
    } catch (err) {
        req.flash('error_msg', 'Could not delete resource.');
        res.redirect('/profile');
    }
};
