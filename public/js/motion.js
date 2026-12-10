/**
 * Campus Connect Motion System (vanilla JS, transform/opacity only).
 * Exposes initMotion() so htmx:afterSettle can re-initialize dynamic content.
 */
(function () {
    const prefersReduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    window.initMotion = function initMotion() {
        const reduced = prefersReduced();

        // 1. Scroll Reveal (.reveal-item) with optional data-delay (60ms stagger)
        const revealEls = document.querySelectorAll('.reveal-item:not(.in-view)');
        if (reduced || !('IntersectionObserver' in window)) {
            revealEls.forEach((el) => el.classList.add('in-view'));
        } else if (revealEls.length > 0) {
            const revealObserver = new IntersectionObserver((entries, observer) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    const el = entry.target;
                    const delayStep = parseInt(el.getAttribute('data-delay') || '0', 10);
                    if (delayStep > 0) {
                        el.style.transitionDelay = `${delayStep * 60}ms`;
                    }
                    el.classList.add('in-view');
                    observer.unobserve(el);
                });
            }, { threshold: 0.12 });

            revealEls.forEach((el) => revealObserver.observe(el));
        }

        // 2. Count-Up Numbers (.counter[data-target]) - 1.2s easeOutCubic
        const counters = document.querySelectorAll('.counter[data-target]:not([data-counted="true"])');
        const animateCounter = (el) => {
            if (el.dataset.counted === 'true') return;
            el.dataset.counted = 'true';
            const target = parseInt(el.getAttribute('data-target') || '0', 10);
            if (reduced || Number.isNaN(target) || target <= 0) {
                el.textContent = String(Number.isNaN(target) ? 0 : target);
                return;
            }
            const duration = 1200;
            const start = performance.now();
            const step = (now) => {
                const elapsed = Math.min((now - start) / duration, 1);
                const eased = 1 - Math.pow(1 - elapsed, 3);
                el.textContent = String(Math.round(target * eased));
                if (elapsed < 1) {
                    requestAnimationFrame(step);
                } else {
                    el.textContent = String(target);
                }
            };
            requestAnimationFrame(step);
        };

        if (counters.length > 0) {
            if (reduced || !('IntersectionObserver' in window)) {
                counters.forEach(animateCounter);
            } else {
                const counterObserver = new IntersectionObserver((entries, observer) => {
                    entries.forEach((entry) => {
                        if (!entry.isIntersecting) return;
                        animateCounter(entry.target);
                        observer.unobserve(entry.target);
                    });
                }, { threshold: 0.2 });
                counters.forEach((el) => counterObserver.observe(el));
            }
        }
    };

    window.triggerBellShake = () => {
        if (prefersReduced()) return;
        const bell = document.getElementById('navbarBellIcon');
        if (!bell) return;
        bell.classList.remove('bell-shake');
        void bell.offsetWidth;
        bell.classList.add('bell-shake');
    };

    document.addEventListener('DOMContentLoaded', () => {
        window.initMotion();
    });
})();
