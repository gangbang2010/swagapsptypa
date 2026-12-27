(() => {
    document.querySelectorAll('[data-ad-carousel]').forEach(carousel => {
        initializeCarousel(carousel);
    });

    function initializeCarousel(carousel) {
        const slides = Array.from(carousel.querySelectorAll('[data-ad-slide]'));
        const indicators = Array.from(carousel.querySelectorAll('[data-ad-indicator]'));
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const intervalMs = 2500;
        let activeIndex = 0;
        let timerId = null;
        let touchStartX = null;
        const pauseReasons = new Set();

        function scheduleNext() {
            window.clearTimeout(timerId);
            if (pauseReasons.size > 0 || reducedMotion || document.visibilityState !== 'visible') return;
            timerId = window.setTimeout(() => showSlide(activeIndex + 1), intervalMs);
        }

        function showSlide(index) {
            activeIndex = (index + slides.length) % slides.length;

            slides.forEach((slide, slideIndex) => {
                const isActive = slideIndex === activeIndex;
                slide.classList.toggle('is-active', isActive);
                slide.setAttribute('aria-hidden', String(!isActive));
            });

            indicators.forEach((indicator, indicatorIndex) => {
                const isActive = indicatorIndex === activeIndex;
                indicator.classList.toggle('is-active', isActive);
                if (isActive) {
                    indicator.setAttribute('aria-current', 'true');
                } else {
                    indicator.removeAttribute('aria-current');
                }
            });

            scheduleNext();
        }

        function pause(reason) {
            pauseReasons.add(reason);
            carousel.classList.toggle('is-paused', pauseReasons.size > 0);
            window.clearTimeout(timerId);
        }

        function resume(reason) {
            pauseReasons.delete(reason);
            carousel.classList.toggle('is-paused', pauseReasons.size > 0);
            scheduleNext();
        }

        indicators.forEach((indicator, index) => {
            indicator.addEventListener('click', () => showSlide(index));
        });

        carousel.querySelectorAll('[data-ad-action="search"]').forEach(button => {
            button.addEventListener('click', () => {
                if (carousel.closest('#welcomeScreen')) {
                    if (typeof startApp === 'function') startApp();
                    return;
                }
                const searchNav = document.querySelector('#bottomNav .nav-item');
                if (searchNav && typeof switchTab === 'function') {
                    switchTab('search', searchNav);
                }
            });
        });

        carousel.addEventListener('pointerenter', () => pause('pointer'));
        carousel.addEventListener('pointerleave', () => resume('pointer'));
        carousel.addEventListener('focusin', () => pause('focus'));
        carousel.addEventListener('focusout', event => {
            if (!carousel.contains(event.relatedTarget)) resume('focus');
        });

        carousel.addEventListener('touchstart', event => {
            touchStartX = event.changedTouches[0].clientX;
            pause('touch');
        }, { passive: true });

        carousel.addEventListener('touchend', event => {
            if (touchStartX !== null) {
                const deltaX = event.changedTouches[0].clientX - touchStartX;
                if (Math.abs(deltaX) > 40) {
                    showSlide(activeIndex + (deltaX < 0 ? 1 : -1));
                }
            }
            touchStartX = null;
            window.setTimeout(() => resume('touch'), 800);
        }, { passive: true });

        carousel.addEventListener('touchcancel', () => {
            touchStartX = null;
            resume('touch');
        }, { passive: true });

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') {
                pause('hidden');
            } else {
                resume('hidden');
            }
        });

        scheduleNext();
    }
})();
