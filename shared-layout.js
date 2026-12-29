/* ==========================================================================
   Shared Responsive Header, Footer & IST Auto/Manual Theme Manager
   Creator: Nitish Khobragade (https://nitishkhobragade.github.io/portfolio.nitish/)
   Founder of NTechBay (https://www.ntechbay.in/)
   ========================================================================== */

(function () {
    'use strict';

    const THEME_KEY = 'js_small_projects_theme_mode_v1'; // 'auto' | 'light' | 'dark'
    const PORTFOLIO_URL = 'https://nitishkhobragade.github.io/portfolio.nitish/';
    const NTECHBAY_URL = 'https://www.ntechbay.in/';

    const NAV_LINKS = [
        { label: 'Home', href: './index.html', key: 'index.html' },
        { label: 'About Us', href: './about.html', key: 'about.html' },
        { label: 'Services', href: './services.html', key: 'services.html' },
        { label: 'FAQ', href: './faq.html', key: 'faq.html' },
        { label: 'Contact Us', href: './contact.html', key: 'contact.html' },
        { label: 'Privacy Policy', href: './privacy-policy.html', key: 'privacy-policy.html' },
    ];

    const currentPage = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();

    // ---- IST (Asia/Kolkata) Auto Day/Night Theme Helper ----
    function getIstHour() {
        try {
            const parts = new Intl.DateTimeFormat('en-IN', {
                timeZone: 'Asia/Kolkata',
                hour: 'numeric',
                hour12: false,
            }).formatToParts(new Date());
            const hPart = parts.find(p => p.type === 'hour');
            const h = Number(hPart ? hPart.value : 12);
            return h === 24 ? 0 : h;
        } catch {
            // Fallback UTC+5:30 calculation
            const now = new Date();
            const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
            return new Date(utcMs + 5.5 * 3600000).getHours();
        }
    }

    function getSavedThemeMode() {
        try {
            const v = localStorage.getItem(THEME_KEY);
            if (v === 'auto' || v === 'light' || v === 'dark') return v;
        } catch { /* ignore */ }
        return 'auto';
    }

    function resolveIsDark(mode) {
        if (mode === 'dark') return true;
        if (mode === 'light') return false;
        // Auto by Indian Standard Time: 6 AM–6:59 PM = Light, 7 PM–5:59 AM = Dark
        const istHour = getIstHour();
        return istHour >= 19 || istHour < 6;
    }

    function applyTheme(mode, persist = true) {
        const isDark = resolveIsDark(mode);
        const html = document.documentElement;
        html.classList.toggle('dark', isDark);
        html.dataset.themeMode = mode;
        html.dataset.themeResolved = isDark ? 'dark' : 'light';
        if (persist) {
            try { localStorage.setItem(THEME_KEY, mode); } catch { /* ignore */ }
        }
        updateThemeButtonUI(mode, isDark);
    }

    function updateThemeButtonUI(mode, isDark) {
        const btns = document.querySelectorAll('[data-theme-toggle]');
        const istHour = getIstHour();
        const istPeriod = (istHour >= 19 || istHour < 6) ? 'Night' : 'Day';
        const labelMap = {
            auto: `Auto (IST ${istPeriod})`,
            light: 'Light',
            dark: 'Dark',
        };
        const iconMap = {
            auto: 'fa-solid fa-circle-half-stroke text-cyan-500 dark:text-cyan-400',
            light: 'fa-solid fa-sun text-amber-500',
            dark: 'fa-solid fa-moon text-indigo-400',
        };
        btns.forEach(btn => {
            btn.title = `Theme: ${labelMap[mode]} — Click to switch (${isDark ? 'Dark' : 'Light'} active)`;
            btn.setAttribute('aria-label', btn.title);
            const icon = btn.querySelector('i');
            const span = btn.querySelector('span');
            if (icon) icon.className = iconMap[mode];
            if (span) span.textContent = mode === 'auto' ? 'Auto' : mode === 'light' ? 'Light' : 'Dark';
        });
    }

    function cycleThemeMode() {
        const current = getSavedThemeMode();
        const next = current === 'auto' ? 'light' : current === 'light' ? 'dark' : 'auto';
        applyTheme(next, true);
    }

    // Apply immediately to prevent flash of wrong theme
    applyTheme(getSavedThemeMode(), false);

    function renderHeader() {
        const host = document.getElementById('site-header');
        if (!host) return;

        const desktopItems = NAV_LINKS.map(link => {
            const active = currentPage === link.key || (currentPage === '' && link.key === 'index.html');
            return `<li>
                <a href="${link.href}" class="px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition ${
                    active
                        ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30'
                        : 'text-slate-700 dark:text-slate-200 hover:text-cyan-600 dark:hover:text-cyan-300 hover:bg-slate-100 dark:hover:bg-white/5'
                }">${link.label}</a>
            </li>`;
        }).join('');

        const mobileItems = NAV_LINKS.map(link => {
            const active = currentPage === link.key || (currentPage === '' && link.key === 'index.html');
            return `<a href="${link.href}" class="block px-4 py-3 rounded-xl text-sm font-semibold transition ${
                active
                    ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5'
            }">${link.label}</a>`;
        }).join('');

        // Keep header host sticky so sticky positioning works across the whole page!
        host.className = 'sticky top-0 z-50 w-full';
        host.innerHTML = `
        <header id="siteMainHeader" class="w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-sm dark:shadow-lg transition-colors duration-200">
            <div class="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 shrink-0 min-w-0">
                    <a href="./index.html" class="flex items-center gap-2.5 group shrink-0" aria-label="Go to Home">
                        <img src="./logo-n.png" alt="Nitish Khobragade Logo" class="w-9 h-9 rounded-xl object-cover ring-1 ring-cyan-500/40 group-hover:scale-105 transition" />
                        <div class="leading-tight">
                            <div class="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition">JavaScript Projects</div>
                        </div>
                    </a>
                    <div class="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 border-l border-slate-200 dark:border-slate-700 pl-2.5 leading-tight">
                        <a href="${PORTFOLIO_URL}" target="_blank" rel="noopener noreferrer" class="font-semibold text-cyan-700 dark:text-cyan-300 hover:underline">Nitish Khobragade</a>
                        <span class="block text-[10px]">Founder of <a href="${NTECHBAY_URL}" target="_blank" rel="noopener noreferrer" class="font-semibold text-indigo-600 dark:text-indigo-300 hover:underline">NTechBay</a></span>
                    </div>
                </div>

                <nav class="hidden lg:flex items-center" aria-label="Primary navigation">
                    <ul class="flex items-center gap-1">${desktopItems}</ul>
                </nav>

                <div class="flex items-center gap-2 shrink-0">
                    <!-- Sitewide Auto(IST) / Light / Dark Mode Toggle -->
                    <button type="button" data-theme-toggle
                        class="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:border-cyan-500 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition shrink-0">
                        <i class="fa-solid fa-circle-half-stroke text-cyan-500"></i>
                        <span class="hidden sm:inline">Auto</span>
                    </button>

                    <div class="hidden xl:flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <a href="https://github.com/nitishkhobragade" target="_blank" rel="noopener noreferrer" aria-label="GitHub" class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-cyan-500 hover:text-white flex items-center justify-center transition"><i class="fa-brands fa-github text-sm"></i></a>
                        <a href="https://in.linkedin.com/in/nitishkhobragade" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-cyan-500 hover:text-white flex items-center justify-center transition"><i class="fa-brands fa-linkedin-in text-sm"></i></a>
                        <a href="https://www.instagram.com/nitish_khobragade/" target="_blank" rel="noopener noreferrer" aria-label="Instagram" class="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-pink-500 hover:text-white flex items-center justify-center transition"><i class="fa-brands fa-instagram text-sm"></i></a>
                    </div>

                    <button id="siteMobileMenuBtn" type="button" aria-label="Open navigation menu" aria-expanded="false"
                        class="lg:hidden w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-cyan-500 flex items-center justify-center transition">
                        <i id="siteMobileMenuIcon" class="fa-solid fa-bars text-base"></i>
                    </button>
                </div>
            </div>

            <div id="siteMobileMenu" class="hidden lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1.5 shadow-2xl">
                ${mobileItems}
                <div class="pt-3 mt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div class="text-xs text-slate-600 dark:text-slate-400 text-center">
                        <a href="${PORTFOLIO_URL}" target="_blank" rel="noopener noreferrer" class="font-bold text-cyan-600 dark:text-cyan-400 hover:underline">Nitish Khobragade</a>
                        Founder of <a href="${NTECHBAY_URL}" target="_blank" rel="noopener noreferrer" class="font-bold text-indigo-600 dark:text-indigo-400 hover:underline">NTechBay</a>
                    </div>
                    <div class="flex items-center gap-2">
                        <a href="${PORTFOLIO_URL}" target="_blank" rel="noopener noreferrer" class="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white text-center text-xs font-bold">Visit Portfolio</a>
                        <a href="https://github.com/nitishkhobragade" target="_blank" rel="noopener noreferrer" aria-label="GitHub" class="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center"><i class="fa-brands fa-github"></i></a>
                        <a href="https://in.linkedin.com/in/nitishkhobragade" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" class="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center"><i class="fa-brands fa-linkedin-in"></i></a>
                    </div>
                </div>
            </div>
        </header>`;

        // Bind theme toggle buttons
        host.querySelectorAll('[data-theme-toggle]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                cycleThemeMode();
            });
        });

        // Mobile menu open/close + OUTSIDE CLICK close + Escape key close!
        const headerEl = document.getElementById('siteMainHeader');
        const btn = document.getElementById('siteMobileMenuBtn');
        const menu = document.getElementById('siteMobileMenu');
        const icon = document.getElementById('siteMobileMenuIcon');

        function setMenuOpen(isOpen) {
            if (!menu || !btn || !icon) return;
            menu.classList.toggle('hidden', !isOpen);
            btn.setAttribute('aria-expanded', String(isOpen));
            icon.className = isOpen ? 'fa-solid fa-xmark text-base' : 'fa-solid fa-bars text-base';
        }

        if (btn && menu) {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const willOpen = menu.classList.contains('hidden');
                setMenuOpen(willOpen);
            });

            // Close when clicking ANYWHERE outside the navbar!
            document.addEventListener('click', e => {
                if (!menu.classList.contains('hidden') && headerEl && !headerEl.contains(e.target)) {
                    setMenuOpen(false);
                }
            });

            // Close on Escape key
            document.addEventListener('keydown', e => {
                if (e.key === 'Escape' && !menu.classList.contains('hidden')) {
                    setMenuOpen(false);
                }
            });
        }

        updateThemeButtonUI(getSavedThemeMode(), resolveIsDark(getSavedThemeMode()));
    }

    function renderFooter() {
        const host = document.getElementById('site-footer');
        if (!host) return;

        const year = new Date().getFullYear();
        host.innerHTML = `
        <footer class="mt-auto bg-slate-100 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 transition-colors duration-200">
            <div class="max-w-7xl mx-auto px-4 sm:px-6 py-10">
                <div class="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
                    <div class="space-y-3">
                        <a href="./index.html" class="inline-flex items-center gap-2.5 group">
                            <img src="./logo-n.png" alt="Nitish Khobragade Logo" class="w-9 h-9 rounded-xl object-cover ring-1 ring-cyan-500/40" />
                            <div>
                                <div class="text-base font-extrabold text-slate-900 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition">JavaScript Small Projects</div>
                                <div class="text-xs text-slate-500 dark:text-slate-400">Open-Source Collection</div>
                            </div>
                        </a>
                        <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-sm">
                            Free, open-source, browser-based mini projects, utilities, games, QR &amp; Barcode tools, and interactive web apps built with HTML, CSS, and Vanilla JavaScript.
                        </p>
                    </div>

                    <div>
                        <h3 class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">Quick Links</h3>
                        <ul class="grid grid-cols-2 gap-2 text-sm">
                            <li><a href="./index.html" class="hover:text-cyan-600 dark:hover:text-cyan-300 transition">Home</a></li>
                            <li><a href="./about.html" class="hover:text-cyan-600 dark:hover:text-cyan-300 transition">About Us</a></li>
                            <li><a href="./services.html" class="hover:text-cyan-600 dark:hover:text-cyan-300 transition">Services</a></li>
                            <li><a href="./faq.html" class="hover:text-cyan-600 dark:hover:text-cyan-300 transition">FAQ</a></li>
                            <li><a href="./contact.html" class="hover:text-cyan-600 dark:hover:text-cyan-300 transition">Contact Us</a></li>
                            <li><a href="./privacy-policy.html" class="hover:text-cyan-600 dark:hover:text-cyan-300 transition">Privacy Policy</a></li>
                            <li><a href="./terms.html" class="hover:text-cyan-600 dark:hover:text-cyan-300 transition">Terms of Use</a></li>
                        </ul>
                    </div>

                    <div>
                        <h3 class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">Connect</h3>
                        <div class="flex flex-wrap gap-2 mb-3">
                            <a href="https://github.com/nitishkhobragade" target="_blank" rel="noopener noreferrer" aria-label="GitHub" class="w-9 h-9 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-cyan-500 hover:text-cyan-600 dark:hover:text-cyan-300 flex items-center justify-center transition"><i class="fa-brands fa-github"></i></a>
                            <a href="https://in.linkedin.com/in/nitishkhobragade" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" class="w-9 h-9 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-cyan-500 hover:text-cyan-600 dark:hover:text-cyan-300 flex items-center justify-center transition"><i class="fa-brands fa-linkedin-in"></i></a>
                            <a href="https://www.instagram.com/nitish_khobragade/" target="_blank" rel="noopener noreferrer" aria-label="Instagram" class="w-9 h-9 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-pink-500 hover:text-pink-500 flex items-center justify-center transition"><i class="fa-brands fa-instagram"></i></a>
                            <a href="https://twitter.com/djnitish97" target="_blank" rel="noopener noreferrer" aria-label="Twitter" class="w-9 h-9 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-500 hover:text-sky-500 flex items-center justify-center transition"><i class="fa-brands fa-x-twitter"></i></a>
                        </div>
                        <p class="text-xs text-slate-500">Balaghat, Madhya Pradesh, India</p>
                    </div>
                </div>

                <div class="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800/90 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <p>&copy; ${year} All rights reserved.</p>
                    <p>Developed by <a href="${PORTFOLIO_URL}" target="_blank" rel="noopener noreferrer" class="font-bold text-cyan-700 dark:text-cyan-400 hover:underline underline-offset-4">Nitish Khobragade</a> Founder of <a href="${NTECHBAY_URL}" target="_blank" rel="noopener noreferrer" class="font-bold text-indigo-700 dark:text-indigo-400 hover:underline underline-offset-4">NTechBay</a></p>
                </div>
            </div>
        </footer>`;
    }

    // Re-check Auto IST theme once per minute
    setInterval(() => {
        if (getSavedThemeMode() === 'auto') applyTheme('auto', false);
    }, 60000);

    // Expose globally if needed
    window.siteTheme = { applyTheme, cycleThemeMode, getSavedThemeMode, getIstHour };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => { renderHeader(); renderFooter(); });
    } else {
        renderHeader(); renderFooter();
    }
})();
