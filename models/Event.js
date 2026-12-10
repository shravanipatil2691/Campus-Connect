const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: { type: String, required: true },
    date: { type: Date, required: true },
    endDate: { type: Date, default: null },
    time: { type: String, required: true },
    venue: { type: String, required: true },
    capacity: { type: Number, required: true, default: 100 },
    status: { type: String, enum: ['published', 'draft'], default: 'published' },
    department: { type: String, default: 'All', trim: true },
    banner: { type: String, default: '' },
    attendees: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

eventSchema.index({ title: 'text', description: 'text', venue: 'text' });
eventSchema.index({ date: 1 });
eventSchema.index({ status: 1, department: 1, date: 1 });

/**
 * Shared visibility filter for published events matching user department.
 */
eventSchema.statics.visibleQuery = function (user = null) {
    const deptFilters = [{ department: 'All' }, { department: '' }, { department: { $exists: false } }, { department: null }];
    if (user && user.department) {
        deptFilters.push({ department: user.department });
    }
    return {
        $and: [
            { $or: [{ status: 'published' }, { status: { $exists: false } }] },
            { $or: deptFilters }
        ]
    };
};

eventSchema.statics.upcomingQuery = function (user = null) {
    const base = this.visibleQuery(user);
    base.$and.push({ date: { $gte: new Date() } });
    return base;
};

module.exports = mongoose.model('Event', eventSchema);
