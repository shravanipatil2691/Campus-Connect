// Main entry point for Campus Connect Client-Side Interactivity
document.addEventListener('DOMContentLoaded', () => {
    // 1. Glass Navbar Scroll Effect (> 8px shrink & blur) & Sliding Active Indicator
    const navbar = document.querySelector('.navbar-glass');
    if (navbar) {
        const updateNavbarScroll = () => {
            if (window.scrollY > 8) {
                navbar.classList.add('scrolled');
            } else {
                navbar.classList.remove('scrolled');
            }
        };
        updateNavbarScroll();
        window.addEventListener('scroll', updateNavbarScroll, { passive: true });
    }

    // Sliding indicator on navbar
    const navContainer = document.querySelector('.navbar-nav-container');
    if (navContainer) {
        let indicator = navContainer.querySelector('.nav-indicator');
        if (!indicator) {
            indicator = document.createElement('div');
            indicator.className = 'nav-indicator';
            navContainer.appendChild(indicator);
        }

        const activeLink = navContainer.querySelector('.nav-link-aurora.active');
        function moveIndicator(target) {
            if (!target || !indicator) return;
            const containerRect = navContainer.getBoundingClientRect();
            const targetRect = target.getBoundingClientRect();
            indicator.style.width = `${targetRect.width}px`;
            indicator.style.left = `${targetRect.left - containerRect.left}px`;
            indicator.style.opacity = '1';
        }

        if (activeLink) {
            moveIndicator(activeLink);
        } else {
            if (indicator) indicator.style.opacity = '0';
        }

        const navLinks = navContainer.querySelectorAll('.nav-link-aurora');
        navLinks.forEach(link => {
            link.addEventListener('mouseenter', () => moveIndicator(link));
        });

        navContainer.addEventListener('mouseleave', () => {
            if (activeLink) moveIndicator(activeLink);
            else if (indicator) indicator.style.opacity = '0';
        });
    }

    // 2. Announcement Bar Dismissal (Persisted)
    const announcementBar = document.getElementById('siteAnnouncementBar');
    const dismissAnnouncement = document.getElementById('dismissAnnouncement');
    if (announcementBar && dismissAnnouncement) {
        const isDismissed = localStorage.getItem('announcement_dismissed_v1');
        if (isDismissed === 'true') {
            announcementBar.style.display = 'none';
        } else {
            dismissAnnouncement.addEventListener('click', () => {
                announcementBar.style.display = 'none';
                localStorage.setItem('announcement_dismissed_v1', 'true');
            });
        }
    }

    // 3. Password Toggle & Password Strength Meter
    const togglePassButtons = document.querySelectorAll('.toggle-password');
    togglePassButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-target');
            const input = document.querySelector(targetId);
            if (input) {
                const type = input.getAttribute('type') === 'password' ? 'text' : 'password';
                input.setAttribute('type', type);
                const icon = btn.querySelector('i');
                if (icon) {
                    icon.classList.toggle('bi-eye');
                    icon.classList.toggle('bi-eye-slash');
                }
            }
        });
    });

    const passwordInput = document.getElementById('passwordInput');
    const strengthMeter = document.getElementById('passwordStrengthMeter');
    const strengthText = document.getElementById('passwordStrengthText');

    if (passwordInput && strengthMeter) {
        passwordInput.addEventListener('input', () => {
            const val = passwordInput.value;
            let score = 0;
            if (val.length >= 8) score++;
            if (/[A-Z]/.test(val)) score++;
            if (/[0-9]/.test(val)) score++;
            if (/[^A-Za-z0-9]/.test(val)) score++;

            const colors = ['bg-danger', 'bg-warning', 'bg-info', 'bg-success'];
            const labels = ['Weak', 'Fair', 'Good', 'Strong'];
            const percent = (score / 4) * 100;

            strengthMeter.style.width = `${percent}%`;
            strengthMeter.className = `progress-bar ${colors[score - 1] || 'bg-danger'}`;
            if (strengthText) strengthText.innerText = val ? labels[score - 1] || 'Weak' : '';
        });
    }

    // 4. Global AJAX Handlers (Bookmark, RSVP, Like, Copy Link)
    const getCsrfToken = () => {
        const meta = document.querySelector('meta[name="csrf-token"]');
        return meta ? meta.getAttribute('content') : '';
    };

    document.addEventListener('click', async (e) => {
        // Bookmark Toggle Button
        const bookmarkBtn = e.target.closest('.btn-bookmark');
        if (bookmarkBtn) {
            e.preventDefault();
            const id = bookmarkBtn.getAttribute('data-id');
            try {
                const res = await fetch(`/api/bookmark/${id}`, {
                    method: 'POST',
                    headers: { 'X-CSRF-Token': getCsrfToken() }
                });
                const data = await res.json();
                if (data.success) {
                    const icon = bookmarkBtn.querySelector('i');
                    if (icon) {
                        icon.className = data.bookmarked ? 'bi bi-bookmark-fill text-primary' : 'bi bi-bookmark text-muted';
                    }
                    if (window.showToast) {
                        window.showToast(data.bookmarked ? 'Saved to bookmarks' : 'Removed from bookmarks', 'info');
                    }
                }
            } catch (err) { console.error(err); }
        }

        // RSVP Toggle Button
        const rsvpBtn = e.target.closest('.btn-rsvp');
        if (rsvpBtn) {
            e.preventDefault();
            const id = rsvpBtn.getAttribute('data-id');
            try {
                const res = await fetch(`/api/rsvp/${id}`, {
                    method: 'POST',
                    headers: { 'X-CSRF-Token': getCsrfToken() }
                });
                const data = await res.json();
                if (data.success) {
                    if (data.isAttending) {
                        rsvpBtn.className = 'btn btn-success btn-rsvp rounded-pill px-3';
                        rsvpBtn.innerHTML = '<i class="bi bi-check-circle-fill me-1"></i> Attending';
                    } else {
                        rsvpBtn.className = 'btn btn-aurora btn-rsvp rounded-pill px-3';
                        rsvpBtn.innerHTML = '<i class="bi bi-calendar-check me-1"></i> RSVP Event';
                    }
                    const countEl = document.querySelector(`#attendeeCount-${id}`);
                    if (countEl) countEl.innerText = data.count;
                    if (window.showToast) {
                        window.showToast(data.isAttending ? 'RSVP Confirmed!' : 'RSVP Cancelled', data.isAttending ? 'success' : 'info');
                    }
                }
            } catch (err) { console.error(err); }
        }

        // Like Button (Community Post)
        const likeBtn = e.target.closest('.btn-like');
        if (likeBtn) {
            e.preventDefault();
            const id = likeBtn.getAttribute('data-id');
            try {
                const res = await fetch(`/community/like/${id}`, {
                    method: 'POST',
                    headers: { 'X-CSRF-Token': getCsrfToken() }
                });
                const data = await res.json();
                if (data.success) {
                    const icon = likeBtn.querySelector('i');
                    if (icon) {
                        icon.className = data.liked ? 'bi bi-heart-fill text-danger animate-heart-pop' : 'bi bi-heart text-muted';
                    }
                    const countEl = likeBtn.querySelector('.like-count');
                    if (countEl) countEl.innerText = data.likesCount;
                }
            } catch (err) { console.error(err); }
        }

        // Copy Link Button
        const copyBtn = e.target.closest('.btn-copy-link');
        if (copyBtn) {
            e.preventDefault();
            const url = copyBtn.getAttribute('data-url') || window.location.href;
            navigator.clipboard.writeText(url).then(() => {
                if (window.showToast) window.showToast('Link copied to clipboard!', 'success');
            }).catch(() => {});
        }
    });

    // 5. IntersectionObserver Scroll Reveal
    const revealObserver = new IntersectionObserver((entries, obs) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('revealed');
                obs.unobserve(entry.target);
            }
        });
    }, { threshold: 0.15 });

    document.querySelectorAll('.reveal-on-scroll').forEach(el => revealObserver.observe(el));

    // 6. Notification Bell Polling (10s in DEMO_MODE, 60s otherwise) & Mark-as-read on open
    const bellBtn = document.getElementById('navbarBellBtn');
    const unreadBadge = document.getElementById('navbarUnreadBadge');
    const notifListEl = document.getElementById('navbarNotificationsList');
    const isDemoMode = document.querySelector('meta[name="demo-mode"]')?.getAttribute('content') === 'true';
    const pollIntervalMs = isDemoMode ? 10000 : 60000;

    if (bellBtn && unreadBadge) {
        let lastUnread = parseInt(unreadBadge.textContent || '0', 10) || (unreadBadge.classList.contains('d-none') ? 0 : 1);

        const renderNotifDropdown = (items) => {
            if (!notifListEl) return;
            if (!items || items.length === 0) {
                notifListEl.innerHTML = 'No notifications yet. <a href="/notifications" class="fw-semibold text-primary">View All</a>';
                return;
            }
            notifListEl.innerHTML = items.map((n) => `
                <a href="${n.link || '/notifications'}" class="d-block text-start text-decoration-none p-2 rounded-3 mb-1" style="background: var(--surface-2); color: var(--text);">
                    <div class="text-truncate fw-semibold">${n.message}</div>
                    <div class="text-muted" style="font-size: 0.72rem;">${new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                </a>
            `).join('');
        };

        const pollNotifications = async () => {
            try {
                const res = await fetch('/api/notifications');
                if (!res.ok) return;
                const data = await res.json();
                if (!data.success) return;
                renderNotifDropdown(data.notifications);
                if (data.unreadCount > 0) {
                    unreadBadge.textContent = data.unreadCount > 9 ? '9+' : String(data.unreadCount);
                    unreadBadge.classList.remove('d-none');
                    if (data.unreadCount > lastUnread) {
                        if (window.triggerBellShake) window.triggerBellShake();
                        if (window.showToast && data.notifications && data.notifications[0]) {
                            window.showToast(data.notifications[0].message, 'info');
                        }
                    }
                } else {
                    unreadBadge.classList.add('d-none');
                    unreadBadge.textContent = '0';
                }
                lastUnread = data.unreadCount;
            } catch (err) {}
        };

        pollNotifications();
        setInterval(pollNotifications, pollIntervalMs);

        bellBtn.addEventListener('click', async () => {
            if (unreadBadge.classList.contains('d-none')) return;
            try {
                await fetch('/api/notifications/read-all', {
                    method: 'POST',
                    headers: { 'X-CSRF-Token': getCsrfToken() }
                });
                unreadBadge.classList.add('d-none');
                unreadBadge.textContent = '0';
                lastUnread = 0;
            } catch (err) {}
        });
    }

    // 7. Single initPage() wrapper for initial load & htmx:afterSettle
    window.initPage = function initPage() {
        if (window.initMotion) window.initMotion();

        // Mark non-boostable links (downloads, exports, files, logout, external)
        document.querySelectorAll('a[href*="/download"], a[href*="/export/"], a[href^="/files/"], a[href="/auth/logout"], a[target="_blank"]').forEach((a) => {
            a.setAttribute('hx-boost', 'false');
        });

        // Initialize Bootstrap tooltips on icon-only nav links
        if (window.bootstrap && window.bootstrap.Tooltip) {
            document.querySelectorAll('[data-bs-toggle="tooltip"]').forEach((el) => {
                if (!window.bootstrap.Tooltip.getInstance(el)) {
                    new window.bootstrap.Tooltip(el);
                }
            });
        }

        // Disable submit button & show spinner on POST forms
        document.querySelectorAll('form[method="POST"], form[method="post"]').forEach((form) => {
            if (form.dataset.submitBound === 'true') return;
            form.dataset.submitBound = 'true';
            form.addEventListener('submit', () => {
                const btn = form.querySelector('button[type="submit"]');
                if (btn && !btn.disabled && form.checkValidity()) {
                    btn.disabled = true;
                    if (!btn.querySelector('.spinner-border')) {
                        btn.insertAdjacentHTML('afterbegin', '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>');
                    }
                }
            });
        });
    };

    window.initPage();

    // Plain Vanilla JS Dropdown Controller (Profile & Bell menus, delegated for htmx safety)
    let activeDropdown = null;

    const closeAllDropdowns = (returnFocus = false) => {
        document.querySelectorAll('.cc-dropdown-menu.open').forEach((menu) => {
            menu.classList.remove('open');
        });
        document.querySelectorAll('[data-cc-dropdown-toggle]').forEach((btn) => {
            btn.setAttribute('aria-expanded', 'false');
        });
        if (returnFocus && activeDropdown && activeDropdown.toggle) {
            activeDropdown.toggle.focus();
        }
        activeDropdown = null;
    };

    document.addEventListener('click', (e) => {
        const toggle = e.target.closest('[data-cc-dropdown-toggle]');
        if (toggle) {
            e.preventDefault();
            const targetId = toggle.getAttribute('data-cc-dropdown-toggle');
            const menu = document.getElementById(targetId);
            if (!menu) return;
            const isOpen = menu.classList.contains('open');
            closeAllDropdowns(false);
            if (!isOpen) {
                menu.classList.add('open');
                toggle.setAttribute('aria-expanded', 'true');
                activeDropdown = { toggle, menu };
                const firstItem = menu.querySelector('[role="menuitem"]');
                if (firstItem) firstItem.focus();
            }
            return;
        }

        if (!e.target.closest('.cc-dropdown')) {
            closeAllDropdowns(false);
        }
    });

    document.addEventListener('keydown', (e) => {
        if (!activeDropdown) return;
        const { menu } = activeDropdown;
        if (e.key === 'Escape') {
            e.preventDefault();
            closeAllDropdowns(true);
            return;
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            const items = Array.from(menu.querySelectorAll('[role="menuitem"]'));
            if (items.length === 0) return;
            e.preventDefault();
            const idx = items.indexOf(document.activeElement);
            const nextIdx = e.key === 'ArrowDown'
                ? (idx + 1) % items.length
                : (idx - 1 + items.length) % items.length;
            items[nextIdx].focus();
        }
    });

    // 8. htmx Progress Bar, CSRF header, scroll reset, and re-init
    const progressBar = document.getElementById('pageProgressBar');
    document.body.addEventListener('htmx:configRequest', (e) => {
        const token = getCsrfToken();
        if (token) e.detail.headers['X-CSRF-Token'] = token;
    });
    document.body.addEventListener('htmx:beforeRequest', () => {
        closeAllDropdowns(false);
        if (progressBar) {
            progressBar.style.opacity = '1';
            progressBar.style.width = '70%';
        }
    });
    document.body.addEventListener('htmx:afterSettle', () => {
        if (progressBar) {
            progressBar.style.width = '100%';
            setTimeout(() => {
                progressBar.style.opacity = '0';
                progressBar.style.width = '0%';
            }, 220);
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
        window.initPage();
    });

    // 9. Keyboard Shortcuts: g+d, g+n, g+e, g+s, and ? help modal
    let lastKeyG = false;
    let gTimer = null;
    document.addEventListener('keydown', (e) => {
        const active = document.activeElement;
        const isInput = active && (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable);
        if (isInput || e.ctrlKey || e.metaKey || e.altKey) return;

        if (e.key === '?') {
            e.preventDefault();
            const modalEl = document.getElementById('shortcutsHelpModal');
            if (modalEl && window.bootstrap) {
                window.bootstrap.Modal.getOrCreateInstance(modalEl).show();
            }
            return;
        }

        const k = e.key.toLowerCase();
        if (k === 'g' && !lastKeyG) {
            lastKeyG = true;
            clearTimeout(gTimer);
            gTimer = setTimeout(() => { lastKeyG = false; }, 900);
            return;
        }

        if (lastKeyG) {
            lastKeyG = false;
            clearTimeout(gTimer);
            const map = { d: '/dashboard', n: '/notices', e: '/events', s: '/resources' };
            if (map[k]) {
                e.preventDefault();
                window.location.href = map[k];
            }
        }
    });
});
