'use strict';

// Keep native dialog focus and Escape behavior until the exit animation ends.
window.DialogMotion = (() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');

    function open(dialog, trigger) {
        dialog.classList.remove('dialog-entering', 'dialog-leaving');
        dialog.showModal();
        const bounds = dialog.getBoundingClientRect();
        const source = trigger?.getBoundingClientRect();
        const offset = (start, length, origin, size) =>
            Math.max(-26, Math.min(26, (start + length / 2 - origin - size / 2) * .14));
        dialog.style.setProperty('--dialog-start-x', `${source ? offset(source.x, source.width, bounds.x, bounds.width) : 0}px`);
        dialog.style.setProperty('--dialog-start-y', `${source ? offset(source.y, source.height, bounds.y, bounds.height) : 12}px`);
        dialog.classList.add('dialog-entering');
    }

    function close(dialog) {
        if (!dialog.open || dialog.classList.contains('dialog-leaving')) return;
        if (reduced.matches || !dialog.getAnimations) { dialog.close(); return; }

        dialog.classList.add('dialog-leaving');
        const exit = dialog.getAnimations().find(animation => animation.animationName === 'dialog-exit');
        const finish = () => {
            dialog.close();
            dialog.classList.remove('dialog-leaving');
        };
        if (exit) exit.finished.then(finish, finish);
        else finish();
    }

    return { open, close };
})();
