const mongoose = require('mongoose');

const noticeSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: { type: String, enum: ['Exam', 'Academic', 'Event', 'General', 'Placement'], required: true },
    isPinned: { type: Boolean, default: false },
    isUrgent: { type: Boolean, default: false },
    status: { type: String, enum: ['published', 'draft'], default: 'published' },
    department: { type: String, default: 'All', trim: true },
    deadline: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    attachment: {
        path: { type: String, default: '' },
        originalName: { type: String, default: '' }
    },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    views: { type: Number, default: 0 }
}, { timestamps: true });

noticeSchema.index({ title: 'text', description: 'text' });
noticeSchema.index({ createdAt: -1 });
noticeSchema.index({ status: 1, department: 1, expiresAt: 1 });
noticeSchema.index({ category: 1, isPinned: -1, isUrgent: -1, createdAt: -1 });

/**
 * Shared visibility filter: published, not expired, and matching user department (or 'All'/blank).
 */
noticeSchema.statics.visibleQuery = function (user = null) {
    const now = new Date();
    const deptFilters = [{ department: 'All' }, { department: '' }, { department: { $exists: false } }, { department: null }];
    if (user && user.department) {
        deptFilters.push({ department: user.department });
    }
    return {
        $and: [
            { $or: [{ status: 'published' }, { status: { $exists: false } }] },
            { $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] },
            { $or: deptFilters }
        ]
    };
};

module.exports = mongoose.model('Notice', noticeSchema);
