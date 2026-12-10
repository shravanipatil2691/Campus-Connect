// Delegated Button Click Ripple Micro-interaction (works across htmx swaps)
document.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-aurora, .btn-aurora-secondary, .btn-aurora-soft, .btn-ripple');
    if (!btn) return;

    const circle = document.createElement('span');
    const diameter = Math.max(btn.clientWidth, btn.clientHeight);
    const radius = diameter / 2;

    const rect = btn.getBoundingClientRect();
    circle.style.width = circle.style.height = `${diameter}px`;
    circle.style.left = `${e.clientX - rect.left - radius}px`;
    circle.style.top = `${e.clientY - rect.top - radius}px`;
    circle.classList.add('ripple-effect');
    circle.addEventListener('animationend', () => circle.remove(), { once: true });

    const existingRipple = btn.querySelector('.ripple-effect');
    if (existingRipple) existingRipple.remove();

    btn.appendChild(circle);
});
