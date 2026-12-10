// View Transitions API & Navigation Progress Bar
document.addEventListener('DOMContentLoaded', () => {
    let progressBar = document.getElementById('pageProgressBar');
    if (!progressBar) {
        progressBar = document.createElement('div');
        progressBar.id = 'pageProgressBar';
        progressBar.className = 'page-progress-bar';
        document.body.appendChild(progressBar);
    }

    function triggerProgressBar() {
        progressBar.style.width = '0%';
        progressBar.style.opacity = '1';
        setTimeout(() => { progressBar.style.width = '70%'; }, 50);
    }

    function finishProgressBar() {
        progressBar.style.width = '100%';
        setTimeout(() => { progressBar.style.opacity = '0'; }, 300);
    }

    document.addEventListener('click', (event) => {
        const link = event.target.closest('a');
        if (!link) return;

        const href = link.getAttribute('href');
        if (!href || href.startsWith('#') || href.startsWith('javascript:') || link.target === '_blank') return;
        if (link.origin !== window.location.origin || link.hasAttribute('download')) return;
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

        triggerProgressBar();
    });

    window.addEventListener('pageshow', () => {
        finishProgressBar();
    });

    // Prefetch internal navigation tabs on hover/touchstart for faster perceived navigation
    const prefetched = new Set();
    const prefetchLink = (link) => {
        if (!link) return;
        const href = link.getAttribute('href');
        if (!href || !href.startsWith('/') || href.startsWith('/auth/logout') || prefetched.has(href)) return;
        prefetched.add(href);
        const tag = document.createElement('link');
        tag.rel = 'prefetch';
        tag.href = href;
        document.head.appendChild(tag);
    };

    document.addEventListener('pointerenter', (e) => {
        const link = e.target && e.target.closest ? e.target.closest('a.nav-link-aurora, a.bottom-nav-item, a.sidebar-link') : null;
        if (link) prefetchLink(link);
    }, true);

    document.addEventListener('touchstart', (e) => {
        const link = e.target && e.target.closest ? e.target.closest('a.nav-link-aurora, a.bottom-nav-item, a.sidebar-link') : null;
        if (link) prefetchLink(link);
    }, { passive: true });
});
