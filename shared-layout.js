/* ==========================================================================
   Shared Responsive Header & Footer for js_small_projects
   Author: Nitish Khobragade | Company: NMusicBay
   Portfolio: https://nitishkhobragade.github.io/portfolio.nitish/
   ========================================================================== */

(function () {
    'use strict';

    const NAV_LINKS = [
        { label: 'Home', href: './index.html', key: 'index.html' },
        { label: 'About Us', href: './about.html', key: 'about.html' },
        { label: 'Services', href: './services.html', key: 'services.html' },
        { label: 'FAQ', href: './faq.html', key: 'faq.html' },
        { label: 'Contact Us', href: './contact.html', key: 'contact.html' },
        { label: 'Privacy Policy', href: './privacy-policy.html', key: 'privacy-policy.html' },
    ];

    const currentPage = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();

    function renderHeader() {
        const host = document.getElementById('site-header');
        if (!host) return;

        const desktopItems = NAV_LINKS.map(link => {
            const active = currentPage === link.key || (currentPage === '' && link.key === 'index.html');
            return `<li>
                <a href="${link.href}" class="px-3.5 py-2 rounded-lg text-sm font-semibold transition ${
                    active
                        ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                        : 'text-slate-200 hover:text-cyan-300 hover:bg-white/5'
                }">${link.label}</a>
            </li>`;
        }).join('');

        const mobileItems = NAV_LINKS.map(link => {
            const active = currentPage === link.key || (currentPage === '' && link.key === 'index.html');
            return `<a href="${link.href}" class="block px-4 py-3 rounded-xl text-sm font-semibold transition ${
                active ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30' : 'text-slate-200 hover:bg-white/5'
            }">${link.label}</a>`;
        }).join('');

        host.innerHTML = `
        <header class="sticky top-0 z-50 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 shadow-lg">
            <div class="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
                <a href="./index.html" class="flex items-center gap-2.5 group shrink-0" aria-label="Go to Home">
                    <img src="./logo-n.png" alt="Nitish Khobragade Logo" class="w-9 h-9 rounded-xl object-cover ring-1 ring-cyan-500/40 group-hover:scale-105 transition" />
                    <div class="leading-tight">
                        <div class="text-sm sm:text-base font-extrabold text-white tracking-tight group-hover:text-cyan-300 transition">JavaScript Projects</div>
                        <div class="text-[10px] font-medium text-cyan-400/90 tracking-wide">by Nitish Khobragade &bull; NMusicBay</div>
                    </div>
                </a>

                <nav class="hidden lg:flex items-center" aria-label="Primary navigation">
                    <ul class="flex items-center gap-1">${desktopItems}</ul>
                </nav>

                <div class="hidden xl:flex items-center gap-2 text-slate-300">
                    <a href="https://github.com/nitishkhobragade" target="_blank" rel="noopener noreferrer" aria-label="GitHub" class="w-8 h-8 rounded-lg bg-slate-800 hover:bg-cyan-500 hover:text-slate-950 flex items-center justify-center transition"><i class="fa-brands fa-github text-sm"></i></a>
                    <a href="https://in.linkedin.com/in/nitishkhobragade" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" class="w-8 h-8 rounded-lg bg-slate-800 hover:bg-cyan-500 hover:text-slate-950 flex items-center justify-center transition"><i class="fa-brands fa-linkedin-in text-sm"></i></a>
                    <a href="https://www.instagram.com/nitish_khobragade/" target="_blank" rel="noopener noreferrer" aria-label="Instagram" class="w-8 h-8 rounded-lg bg-slate-800 hover:bg-pink-500 hover:text-white flex items-center justify-center transition"><i class="fa-brands fa-instagram text-sm"></i></a>
                </div>

                <button id="siteMobileMenuBtn" type="button" aria-label="Open navigation menu"
                    class="lg:hidden w-10 h-10 rounded-xl border border-slate-700 bg-slate-800 text-slate-200 hover:border-cyan-500 flex items-center justify-center transition">
                    <i id="siteMobileMenuIcon" class="fa-solid fa-bars text-base"></i>
                </button>
            </div>

            <div id="siteMobileMenu" class="hidden lg:hidden border-t border-slate-800 bg-slate-900 px-4 py-3 space-y-1.5 shadow-2xl">
                ${mobileItems}
                <div class="flex items-center gap-2 pt-3 mt-2 border-t border-slate-800">
                    <a href="https://nitishkhobragade.github.io/portfolio.nitish/" target="_blank" rel="noopener noreferrer" class="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white text-center text-xs font-bold">Visit Portfolio</a>
                    <a href="https://github.com/nitishkhobragade" target="_blank" rel="noopener noreferrer" class="w-10 h-10 rounded-xl bg-slate-800 text-slate-200 flex items-center justify-center"><i class="fa-brands fa-github"></i></a>
                    <a href="https://in.linkedin.com/in/nitishkhobragade" target="_blank" rel="noopener noreferrer" class="w-10 h-10 rounded-xl bg-slate-800 text-slate-200 flex items-center justify-center"><i class="fa-brands fa-linkedin-in"></i></a>
                </div>
            </div>
        </header>`;

        const btn = document.getElementById('siteMobileMenuBtn');
        const menu = document.getElementById('siteMobileMenu');
        const icon = document.getElementById('siteMobileMenuIcon');
        if (btn && menu) {
            btn.addEventListener('click', () => {
                const open = menu.classList.toggle('hidden');
                icon.className = open ? 'fa-solid fa-bars text-base' : 'fa-solid fa-xmark text-base';
            });
        }
    }

    function renderFooter() {
        const host = document.getElementById('site-footer');
        if (!host) return;

        const year = new Date().getFullYear();
        host.innerHTML = `
        <footer class="mt-auto bg-slate-950 border-t border-slate-800 text-slate-300">
            <div class="max-w-7xl mx-auto px-4 sm:px-6 py-10">
                <div class="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
                    <div class="space-y-3">
                        <a href="./index.html" class="inline-flex items-center gap-2.5 group">
                            <img src="./logo-n.png" alt="Nitish Khobragade Logo" class="w-9 h-9 rounded-xl object-cover ring-1 ring-cyan-500/40" />
                            <div>
                                <div class="text-base font-extrabold text-white group-hover:text-cyan-300 transition">JavaScript Small Projects</div>
                                <div class="text-xs text-cyan-400">NMusicBay &bull; CodingNinjaNK</div>
                            </div>
                        </a>
                        <p class="text-xs text-slate-400 leading-relaxed max-w-sm">Free, open-source, 100% browser-based mini projects, utilities, games, QR &amp; Barcode tools, and Avee-style Audio Visualizers built with HTML, CSS, and Vanilla JavaScript.</p>
                    </div>

                    <div>
                        <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Quick Links</h3>
                        <ul class="grid grid-cols-2 gap-2 text-sm">
                            <li><a href="./index.html" class="hover:text-cyan-300 transition">Home</a></li>
                            <li><a href="./about.html" class="hover:text-cyan-300 transition">About Us</a></li>
                            <li><a href="./services.html" class="hover:text-cyan-300 transition">Services</a></li>
                            <li><a href="./faq.html" class="hover:text-cyan-300 transition">FAQ</a></li>
                            <li><a href="./contact.html" class="hover:text-cyan-300 transition">Contact Us</a></li>
                            <li><a href="./privacy-policy.html" class="hover:text-cyan-300 transition">Privacy Policy</a></li>
                            <li><a href="./terms.html" class="hover:text-cyan-300 transition">Terms of Use</a></li>
                        </ul>
                    </div>

                    <div>
                        <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Connect</h3>
                        <div class="flex flex-wrap gap-2 mb-3">
                            <a href="https://github.com/nitishkhobragade" target="_blank" rel="noopener noreferrer" aria-label="GitHub" class="w-9 h-9 rounded-lg bg-slate-900 border border-slate-800 hover:border-cyan-500 hover:text-cyan-300 flex items-center justify-center transition"><i class="fa-brands fa-github"></i></a>
                            <a href="https://in.linkedin.com/in/nitishkhobragade" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" class="w-9 h-9 rounded-lg bg-slate-900 border border-slate-800 hover:border-cyan-500 hover:text-cyan-300 flex items-center justify-center transition"><i class="fa-brands fa-linkedin-in"></i></a>
                            <a href="https://www.instagram.com/nitish_khobragade/" target="_blank" rel="noopener noreferrer" aria-label="Instagram" class="w-9 h-9 rounded-lg bg-slate-900 border border-slate-800 hover:border-pink-500 hover:text-pink-400 flex items-center justify-center transition"><i class="fa-brands fa-instagram"></i></a>
                            <a href="https://twitter.com/djnitish97" target="_blank" rel="noopener noreferrer" aria-label="Twitter" class="w-9 h-9 rounded-lg bg-slate-900 border border-slate-800 hover:border-sky-500 hover:text-sky-400 flex items-center justify-center transition"><i class="fa-brands fa-x-twitter"></i></a>
                        </div>
                        <p class="text-xs text-slate-500">Balaghat, Madhya Pradesh, India</p>
                    </div>
                </div>

                <div class="mt-8 pt-6 border-t border-slate-800/90 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
                    <p>&copy; ${year} <span class="font-semibold text-slate-200">NMusicBay</span>. All rights reserved.</p>
                    <p>Developed by <a href="https://nitishkhobragade.github.io/portfolio.nitish/" target="_blank" rel="noopener noreferrer" class="font-bold text-cyan-400 hover:text-cyan-300 underline decoration-cyan-500/40 underline-offset-4 transition">Nitish Khobragade</a></p>
                </div>
            </div>
        </footer>`;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => { renderHeader(); renderFooter(); });
    } else {
        renderHeader(); renderFooter();
    }
})();
