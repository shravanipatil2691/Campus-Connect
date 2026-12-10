const Notice = require('../models/Notice');
const getPagination = require('../utils/pagination');

exports.getNotices = async (req, res) => {
    try {
        const { category, search, sort, page = 1 } = req.query;
        const baseFilter = Notice.visibleQuery(req.session ? req.session.user : null);
        const conditions = [baseFilter];

        if (category && category !== 'All') {
            conditions.push({ category });
        }

        if (search) {
            conditions.push({
                $or: [
                    { title: { $regex: search, $options: 'i' } },
                    { description: { $regex: search, $options: 'i' } }
                ]
            });
        }

        const query = conditions.length > 1 ? { $and: conditions } : baseFilter;

        let sortOption = { isPinned: -1, isUrgent: -1, createdAt: -1 };
        if (sort === 'deadline') sortOption = { deadline: 1 };
        if (sort === 'oldest') sortOption = { createdAt: 1 };

        const limit = 9;
        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const [totalItems, notices] = await Promise.all([
            Notice.countDocuments(query),
            Notice.find(query)
                .sort(sortOption)
                .skip((pageNum - 1) * limit)
                .limit(limit)
                .populate('author', 'name')
                .lean()
        ]);
        const pagination = getPagination(pageNum, limit, totalItems);

        res.render('notices/index', {
            title: 'Campus Notices - Campus Connect',
            notices,
            pagination,
            currentCategory: category || 'All',
            currentSearch: search || '',
            currentSort: sort || 'newest'
        });
    } catch (err) {
        console.error('getNotices Error:', err);
        req.flash('error_msg', 'Could not load notices.');
        res.redirect('/dashboard');
    }
};

exports.getNoticeDetail = async (req, res) => {
    try {
        const user = req.session ? req.session.user : null;
        const isPrivileged = user && (user.role === 'admin' || user.role === 'faculty');
        const filter = isPrivileged
            ? { _id: req.params.id }
            : { $and: [{ _id: req.params.id }, Notice.visibleQuery(user)] };

        const notice = await Notice.findOneAndUpdate(
            filter,
            { $inc: { views: 1 } },
            { new: true }
        ).populate('author', 'name email department');

        if (!notice) {
            req.flash('error_msg', 'Notice not found.');
            return res.redirect('/notices');
        }

        const relatedNotices = await Notice.find({
            _id: { $ne: notice._id },
            category: notice.category
        }).limit(3);

        res.render('notices/detail', {
            title: `${notice.title} - Campus Connect`,
            notice,
            relatedNotices
        });
    } catch (err) {
        console.error('getNoticeDetail Error:', err);
        req.flash('error_msg', 'Notice details could not be loaded.');
        res.redirect('/notices');
    }
};
