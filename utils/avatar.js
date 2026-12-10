/**
 * Shared avatar helpers for Campus Connect.
 * Derives initials from the email local part and picks a deterministic
 * high-contrast background color from a hash of the email.
 */

const AVATAR_PALETTE = [
    '#4F46E5', // Indigo
    '#7C3AED', // Violet
    '#0891B2', // Cyan
    '#059669', // Emerald
    '#D97706', // Amber
    '#DC2626', // Crimson
    '#2563EB'  // Royal Blue
];

/**
 * Returns the first alphanumeric character of the email local part, uppercased.
 * Falls back to the first character of name, then '?'.
 */
function getInitial(user) {
    if (!user) return '?';
    const email = String(user.email || '').trim();
    const localPart = email.split('@')[0] || '';
    const match = localPart.match(/[a-zA-Z0-9]/);
    if (match) {
        return match[0].toUpperCase();
    }
    const name = String(user.name || '').trim();
    const nameMatch = name.match(/[a-zA-Z0-9]/);
    return nameMatch ? nameMatch[0].toUpperCase() : '?';
}

/**
 * Deterministic background color from a hash of the user's email (or name).
 */
function getAvatarColor(user) {
    const key = String((user && (user.email || user.name)) || 'campus').toLowerCase().trim();
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
        hash = ((hash << 5) - hash) + key.charCodeAt(i);
        hash |= 0;
    }
    return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

/**
 * Returns a clean display name; replaces generic placeholders like "System"
 * with the capitalized email local part.
 */
function getDisplayName(user) {
    if (!user) return 'User';
    const rawName = String(user.name || '').trim();
    if (rawName && !/^system(\s+administrator)?$/i.test(rawName)) {
        return rawName;
    }
    const local = String(user.email || '').split('@')[0] || 'User';
    return local.charAt(0).toUpperCase() + local.slice(1);
}

/**
 * Builds the normalized currentUser object for templates and res.locals.
 */
function buildAvatarMeta(user) {
    if (!user) return null;
    const avatarUrl = (user.avatar && user.avatar !== '/images/default-avatar.png') ? user.avatar : '';
    return {
        _id: user._id ? String(user._id) : '',
        name: getDisplayName(user),
        email: user.email || '',
        role: user.role || 'student',
        course: user.course || '',
        department: user.department || '',
        semester: user.semester || 1,
        initial: getInitial(user),
        avatarColor: getAvatarColor(user),
        avatarUrl
    };
}

module.exports = {
    AVATAR_PALETTE,
    getInitial,
    getAvatarColor,
    getDisplayName,
    buildAvatarMeta
};
