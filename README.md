# Campus Connect

Campus Connect is a full-stack student collaboration and campus information portal built with Node.js, Express, EJS, MongoDB/Mongoose, and Bootstrap 5. It centralizes academic notices, campus events with RSVP & `.ics` export, peer-shared study materials, community discussions, and an admin console.

## Features

- **Authentication & Security:** `bcrypt` password hashing, `express-session` with `connect-mongo` session store, `helmet` security headers, `express-rate-limit` on `/auth/login` and `/auth/signup`, session-backed CSRF tokens on all POST forms/AJAX calls, and `express-validator` input validation.
- **Official Notices:** Categories (`Academic`, `Exam`, `Event`, `Placement`, `General`), `Urgent` and `Pinned` flags, search, filter, pagination, and audit tracking (`updatedBy`).
- **Campus Events:** Capacity tracking, idempotent RSVP / cancel RSVP, Upcoming/Past tabs, `.ics` calendar export, and admin CSV attendee export.
- **Study Hub (`/resources` & `/study-hub`):** Filterable notes/PYQs/PPTs/links by semester, subject, and type; download counter; bookmarking; admin approval workflow; Vercel-ready uploads via MongoDB GridFS (`/files/:id`, max 10 MB, PDF/DOCX/PPTX/PNG/JPG) with optional local-disk fallback.
- **Community & Study Groups:** Categorized posts (`Doubt`, `Discussion`, `Study-group`), likes, flat comments, join/leave study groups, and moderation.
- **Live Notifications & Global Search:** Navbar bell polling (`GET /api/notifications` every 60s), mark-as-read on open, and `/` or `Ctrl+K` global search modal (`GET /api/search`).
- **Admin Console:** Chart.js analytics (Users per Department, Resources per Month), user block/unblock & CSV export, resource moderation, and site announcement banner settings.
- **Design System & Motion:** Light/Dark theme tokens (`public/css/tokens.css`, `public/css/app.css`) with zero-flash theme persistence and `prefers-reduced-motion` support (`public/js/motion.js`).

## Screenshots

- `[Landing Page - Light/Dark]` *(Add screenshot)*
- `[Student Dashboard]` *(Add screenshot)*
- `[Study Hub & Notices]` *(Add screenshot)*
- `[Admin Analytics Console]` *(Add screenshot)*

## Setup & Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Variables:
   - `PORT`: Server port (default `3000`)
   - `MONGODB_URI`: MongoDB connection string
   - `SESSION_SECRET`: Secret key for `express-session`
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD`: Admin account used by seeders
   - `DEMO_MODE`: Set to `true` only on demo environments to auto-seed demo accounts
   - `USE_LOCAL_UPLOADS`: Set to `true` for local disk uploads in development (`false` uses MongoDB GridFS)

3. **Seed the database:**
   ```bash
   npm run seed
   ```
   *(Seeds 15 students across 3 departments, 15 notices, 10 events, 25 resources, 12 community posts with comments, and 5 study groups.)*

4. **Run the application:**
   ```bash
   npm run dev   # Development (nodemon)
   npm start     # Production
   ```

## Demo Mode

For demo deployments, set `DEMO_MODE=true` (or run `npm run seed:demo`) against a dedicated demo database. This creates/resets the demo student (`alex@campusconnect.edu`) and admin (`ADMIN_EMAIL` / `ADMIN_PASSWORD`) accounts. Keep `DEMO_MODE=false` in production.

## Deploying to Vercel

1. Push the repository to GitHub and import it in Vercel.
2. [vercel.json](vercel.json) routes all requests through [api/index.js](api/index.js), sets `"regions": ["bom1"]`, and bundles `views/` and `public/`. For lowest latency, host your MongoDB Atlas cluster in the **Mumbai (`ap-south-1`)** region.
3. Set `MONGODB_URI`, `SESSION_SECRET`, and (for demo deployments) `DEMO_MODE=true` in Vercel **Environment Variables**, then deploy.

## Route Table

| Route | Method | Access | Description |
| --- | --- | --- | --- |
| `/` | GET | Public | Landing page with live DB stats & previews |
| `/about`, `/contact` | GET/POST | Public | Platform info & contact form |
| `/files/:id` | GET | Public | Stream uploaded files/avatars from GridFS |
| `/auth/*` | GET/POST | Guest/Auth | Login, signup, forgot/reset password, logout |
| `/dashboard` | GET | Authenticated | Student dashboard (stats, notices, RSVPs, resources) |
| `/notices`, `/notices/:id` | GET | Authenticated | Notices list & detail |
| `/events`, `/events/:id` | GET | Authenticated | Events list, detail, `.ics` export |
| `/resources`, `/study-hub` | GET/POST | Authenticated | Study Hub browse, upload, download |
| `/community`, `/groups` | GET/POST | Authenticated | Forum posts, comments, study groups |
| `/profile` | GET/POST | Authenticated | Profile, avatar upload, password, RSVPs/bookmarks |
| `/api/search` | GET | Authenticated | Global debounced search (notices, events, resources) |
| `/api/notifications` | GET/POST | Authenticated | Unread count polling & mark-as-read |
| `/admin/*` | GET/POST | Admin | Analytics, user/notice/event/resource moderation, CSV export |

## ER-Style Model Summary

- **User** (`name`, `email`, `password`, `role`, `department`, `year`, `semester`, `avatar`, `bookmarks[]`, `isActive`)
- **Notice** (`title`, `description`, `category`, `isPinned`, `isUrgent`, `deadline`, `author -> User`, `updatedBy -> User`)
- **Event** (`title`, `description`, `category`, `date`, `time`, `venue`, `capacity`, `attendees[] -> User`, `author -> User`)
- **Resource** (`title`, `subject`, `department`, `semester`, `type`, `filePath`, `status`, `uploadedBy -> User`, `downloads`)
- **Post** (`title`, `content`, `topic`, `group -> Group`, `author -> User`, `likes[] -> User`, `commentCount`)
- **Comment** (`post -> Post`, `author -> User`, `content`)
- **Group** (`name`, `description`, `members[] -> User`, `createdBy -> User`)
- **Notification** (`user -> User`, `type`, `message`, `link`, `isRead`)

## Future Scope

- Email alerts for urgent notices and password resets (SMTP / Resend)
- Progressive Web App (PWA) offline caching & push notifications
- Real-time study group chat
