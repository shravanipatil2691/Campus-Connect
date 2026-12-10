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
});
