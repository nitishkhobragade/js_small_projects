/* ==========================================================================
   QR & Barcode Generator — Pure Client-Side Vanilla JS
   Supports 21 code types across 5 categories:
     - 2D Codes: Standard QR, Micro QR, Data Matrix, Aztec
     - 1D Barcodes: Code 128, EAN-13, UPC-A, Code 39
     - Banking & Payments: UPI Payment QR, Bitcoin / Crypto QR
     - Mobile Tagging / Templates: URL, Plain Text, Wi-Fi, vCard, SMS, Phone, Email
     - Social Media: WhatsApp, Instagram, LinkedIn, YouTube
   ========================================================================== */

(() => {
    'use strict';

    // ---------- Quick Built-in Center Icon SVGs (CORS-free data URIs) ----------
    function makeIconDataUri(bgHex, fgHex, svgInner) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
            <rect x="4" y="4" width="112" height="112" rx="28" fill="${bgHex}" stroke="#ffffff" stroke-width="6"/>
            <g fill="${fgHex}" stroke="${fgHex}" stroke-linecap="round" stroke-linejoin="round">${svgInner}</g>
        </svg>`;
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }

    const QUICK_ICONS = {
        wifi: makeIconDataUri('#0891b2', '#ffffff', `
            <path d="M26 52a48 48 0 0 1 68 0" fill="none" stroke-width="8"/>
            <path d="M39 66a30 30 0 0 1 42 0" fill="none" stroke-width="8"/>
            <path d="M51 79a13 13 0 0 1 18 0" fill="none" stroke-width="8"/>
            <circle cx="60" cy="90" r="6" stroke="none"/>
        `),
        upi: makeIconDataUri('#4f46e5', '#ffffff', `
            <text x="60" y="79" font-family="Arial, sans-serif" font-size="60" font-weight="800" text-anchor="middle" stroke="none">&#8377;</text>
        `),
        btc: makeIconDataUri('#f59e0b', '#ffffff', `
            <text x="60" y="80" font-family="Arial, sans-serif" font-size="62" font-weight="800" text-anchor="middle" stroke="none">&#8383;</text>
        `),
        globe: makeIconDataUri('#0ea5e9', '#ffffff', `
            <circle cx="60" cy="60" r="32" fill="none" stroke-width="7"/>
            <ellipse cx="60" cy="60" rx="15" ry="32" fill="none" stroke-width="6"/>
            <line x1="28" y1="60" x2="92" y2="60" stroke-width="6"/>
            <line x1="33" y1="43" x2="87" y2="43" stroke-width="5"/>
            <line x1="33" y1="77" x2="87" y2="77" stroke-width="5"/>
        `),
        whatsapp: makeIconDataUri('#16a34a', '#ffffff', `
            <path d="M60 28a30 30 0 0 0-25.8 45.2L29 91l18.3-4.9A30 30 0 1 0 60 28z" fill="none" stroke-width="7"/>
            <path d="M49 48c2 8 9 16 18 20l5-5 6 4-4 7c-10-1-24-13-29-26l6-5z" stroke="none"/>
        `),
        instagram: makeIconDataUri('#db2777', '#ffffff', `
            <rect x="30" y="30" width="60" height="60" rx="17" fill="none" stroke-width="7"/>
            <circle cx="60" cy="60" r="14" fill="none" stroke-width="7"/>
            <circle cx="77" cy="43" r="4.5" stroke="none"/>
        `),
        linkedin: makeIconDataUri('#0a66c2', '#ffffff', `
            <text x="60" y="79" font-family="Arial, sans-serif" font-size="54" font-weight="800" text-anchor="middle" stroke="none">in</text>
        `),
        youtube: makeIconDataUri('#dc2626', '#ffffff', `
            <rect x="24" y="36" width="72" height="48" rx="12" fill="none" stroke-width="7"/>
            <polygon points="52,48 76,60 52,72" stroke="none"/>
        `),
        card: makeIconDataUri('#0d9488', '#ffffff', `
            <rect x="24" y="32" width="72" height="56" rx="10" fill="none" stroke-width="7"/>
            <circle cx="46" cy="56" r="8" stroke="none"/>
            <path d="M35 74c3-7 19-7 22 0" fill="none" stroke-width="5"/>
            <line x1="65" y1="52" x2="84" y2="52" stroke-width="6"/>
            <line x1="65" y1="65" x2="80" y2="65" stroke-width="6"/>
        `),
    };

    // ---------- Helper Utilities ----------
    function escapeWifi(val) {
        return String(val || '').replace(/([\\;,:"])/g, '\\$1');
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = String(str ?? '');
        return div.innerHTML;
    }

    function stripHash(hex) {
        return String(hex || '').replace(/^#/, '');
    }

    function isValidHex(hex) {
        return /^#[0-9a-fA-F]{6}$/.test(String(hex || ''));
    }

    function utf8ByteLength(str) {
        try {
            return new TextEncoder().encode(str).length;
        } catch {
            return str.length;
        }
    }

    function getLuminance(hex) {
        const clean = stripHash(hex);
        if (clean.length !== 6) return 0.5;
        const rgb = [0, 2, 4].map(i => {
            const c = parseInt(clean.slice(i, i + 2), 16) / 255;
            return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    }

    function getContrastRatio(hex1, hex2) {
        const l1 = getLuminance(hex1);
        const l2 = getLuminance(hex2);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    function computeEan13CheckDigit(digits12) {
        let sum = 0;
        for (let i = 0; i < 12; i++) {
            sum += Number(digits12[i]) * (i % 2 === 0 ? 1 : 3);
        }
        return (10 - (sum % 10)) % 10;
    }

    function computeUpcACheckDigit(digits11) {
        let sum = 0;
        for (let i = 0; i < 11; i++) {
            sum += Number(digits11[i]) * (i % 2 === 0 ? 3 : 1);
        }
        return (10 - (sum % 10)) % 10;
    }

    // ---------- Category & Code Type Definitions ----------
    const CATEGORIES = [
        {
            id: '2d',
            name: '2D Codes',
            icon: 'fa-solid fa-qrcode',
            items: ['qr', 'microqr', 'datamatrix', 'aztec'],
        },
        {
            id: '1d',
            name: 'Linear / 1D Barcodes',
            icon: 'fa-solid fa-barcode',
            items: ['code128', 'ean13', 'upca', 'code39'],
        },
        {
            id: 'payments',
            name: 'Banking & Payments',
            icon: 'fa-solid fa-building-columns',
            items: ['upi', 'crypto'],
        },
        {
            id: 'templates',
            name: 'Mobile Tagging / Templates',
            icon: 'fa-solid fa-mobile-screen-button',
            items: ['url', 'text', 'wifi', 'vcard', 'sms', 'phone', 'email'],
        },
        {
            id: 'social',
            name: 'Social Media',
            icon: 'fa-solid fa-share-nodes',
            items: ['whatsapp', 'instagram', 'linkedin', 'youtube'],
        },
    ];

    const CODE_TYPES = {
        // ---- 2D Codes ----
        qr: {
            id: 'qr',
            category: '2d',
            name: 'Standard QR Code',
            shortName: 'QR Code',
            badge: '2D Code',
            icon: 'fa-solid fa-qrcode',
            engine: 'qr',
            desc: 'High-compatibility 2D code supporting custom dots, corners, colors, and center logo overlays.',
            maxBytes: 2953,
            defaults: { data: 'https://github.com/nitishkhobragade' },
            sample: { data: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript' },
            fields: [
                { key: 'data', label: 'Data / URL / Text', type: 'textarea', rows: 3, placeholder: 'Enter text, link, or identifier...' },
            ],
            build: v => (v.data || '').trim(),
            validate: (v, payload) => {
                if (!payload) return { ok: false, level: 'error', msg: 'Enter data to generate your QR code.' };
                if (utf8ByteLength(payload) > 2953) return { ok: false, level: 'error', msg: 'Data exceeds QR Code max capacity (~2953 bytes).' };
                return { ok: true, level: 'ok', msg: 'Valid QR Code data' };
            },
        },
        microqr: {
            id: 'microqr',
            category: '2d',
            name: 'Micro QR Code',
            shortName: 'Micro QR',
            badge: '2D Compact',
            icon: 'fa-solid fa-border-all',
            engine: 'bwip',
            bcid: 'microqrcode',
            desc: 'Ultra-compact QR variant for tiny labels. Best for short numeric or alphanumeric strings (up to ~15 bytes).',
            maxBytes: 21,
            defaults: { data: '123456789' },
            sample: { data: 'SKU-4092' },
            fields: [
                { key: 'data', label: 'Short Data (digits / uppercase ideal)', type: 'text', placeholder: 'e.g. 123456789 or ABC123', hint: 'Capacity: max 35 digits, 21 uppercase alphanumeric chars, or 15 UTF-8 bytes.' },
            ],
            build: v => (v.data || '').trim(),
            validate: (v, payload) => {
                if (!payload) return { ok: false, level: 'error', msg: 'Enter short data for Micro QR.' };
                const isNum = /^[0-9]+$/.test(payload);
                const isAlnum = /^[0-9A-Z $%*+\-./:]+$/.test(payload);
                if (isNum && payload.length > 35) return { ok: false, level: 'error', msg: 'Max 35 numeric digits for Micro QR.' };
                if (!isNum && isAlnum && payload.length > 21) return { ok: false, level: 'error', msg: 'Max 21 alphanumeric characters for Micro QR.' };
                if (!isAlnum && utf8ByteLength(payload) > 15) return { ok: false, level: 'error', msg: 'Max 15 bytes for lowercase/UTF-8 Micro QR data.' };
                return { ok: true, level: 'ok', msg: isNum ? 'Numeric Micro QR (compact)' : 'Valid Micro QR payload' };
            },
        },
        datamatrix: {
            id: 'datamatrix',
            category: '2d',
            name: 'Data Matrix',
            shortName: 'Data Matrix',
            badge: '2D Industrial',
            icon: 'fa-solid fa-table-cells',
            engine: 'bwip',
            bcid: 'datamatrix',
            desc: 'ISO/IEC 16022 square matrix ideal for electronics, healthcare, pharma, and logistics marking.',
            maxBytes: 1556,
            defaults: { data: 'LOT-2026-IND-88412' },
            sample: { data: '(01)09501101530003(17)281231(10)BATCH42' },
            fields: [
                { key: 'data', label: 'Data Matrix Content', type: 'textarea', rows: 3, placeholder: 'Serial number, batch code, or GS1 data...' },
            ],
            build: v => (v.data || '').trim(),
            validate: (v, payload) => {
                if (!payload) return { ok: false, level: 'error', msg: 'Enter content for Data Matrix.' };
                if (utf8ByteLength(payload) > 1556) return { ok: false, level: 'error', msg: 'Exceeds standard Data Matrix byte capacity.' };
                return { ok: true, level: 'ok', msg: 'Valid Data Matrix payload' };
            },
        },
        aztec: {
            id: 'aztec',
            category: '2d',
            name: 'Aztec Code',
            shortName: 'Aztec',
            badge: '2D Transit',
            icon: 'fa-solid fa-crosshairs',
            engine: 'bwip',
            bcid: 'azteccode',
            desc: 'Bullseye-centered 2D code widely used on airline boarding passes, train tickets, and IDs.',
            maxBytes: 1914,
            defaults: { data: 'BOARDING:AI-204/DEL-BLR/SEAT:12A' },
            sample: { data: 'TICKET:EXPRESS-9082|DATE:2026-12-28|CLASS:1A' },
            fields: [
                { key: 'data', label: 'Aztec Payload', type: 'textarea', rows: 3, placeholder: 'Ticket string, pass ID, or text...' },
            ],
            build: v => (v.data || '').trim(),
            validate: (v, payload) => {
                if (!payload) return { ok: false, level: 'error', msg: 'Enter content for Aztec code.' };
                if (utf8ByteLength(payload) > 1914) return { ok: false, level: 'error', msg: 'Exceeds Aztec byte capacity.' };
                return { ok: true, level: 'ok', msg: 'Valid Aztec Code payload' };
            },
        },

        // ---- Linear / 1D Barcodes ----
        code128: {
            id: 'code128',
            category: '1d',
            name: 'Code 128',
            shortName: 'Code 128',
            badge: '1D Linear',
            icon: 'fa-solid fa-barcode',
            engine: 'barcode',
            jsFormat: 'CODE128',
            desc: 'High-density linear barcode supporting all standard ASCII letters, numbers, and symbols.',
            maxBytes: 80,
            defaults: { data: 'JS-PROJ-2026-30' },
            sample: { data: 'INV-98431-AB' },
            fields: [
                { key: 'data', label: 'Barcode Value (ASCII)', type: 'text', placeholder: 'e.g. INV-98431-AB', hint: 'Supports letters, digits, and standard punctuation.' },
            ],
            build: v => (v.data || '').trim(),
            validate: (v, payload) => {
                if (!payload) return { ok: false, level: 'error', msg: 'Enter text or digits for Code 128.' };
                if (/[^\x20-\x7E]/.test(payload)) return { ok: false, level: 'error', msg: 'Code 128 supports standard printable ASCII characters only.' };
                if (payload.length > 80) return { ok: true, level: 'warn', msg: 'Very long Code 128 barcodes may become hard to scan.' };
                return { ok: true, level: 'ok', msg: 'Valid Code 128 barcode' };
            },
        },
        ean13: {
            id: 'ean13',
            category: '1d',
            name: 'EAN-13',
            shortName: 'EAN-13',
            badge: '1D Retail',
            icon: 'fa-solid fa-barcode',
            engine: 'barcode',
            jsFormat: 'EAN13',
            desc: 'Global retail product barcode (12 digits auto-computes check digit, or enter all 13 digits).',
            maxBytes: 13,
            defaults: { data: '590123412345' },
            sample: { data: '8901030865275' },
            fields: [
                { key: 'data', label: '12 or 13 Numeric Digits', type: 'text', placeholder: 'e.g. 590123412345', hint: 'Enter 12 digits to auto-append the EAN-13 checksum digit, or 13 to verify.' },
            ],
            build: v => {
                const digits = (v.data || '').replace(/\s+/g, '');
                if (/^\d{12}$/.test(digits)) {
                    return digits + computeEan13CheckDigit(digits);
                }
                return digits;
            },
            validate: (v, payload) => {
                const raw = (v.data || '').replace(/\s+/g, '');
                if (!raw) return { ok: false, level: 'error', msg: 'Enter 12 or 13 digits for EAN-13.' };
                if (!/^\d+$/.test(raw)) return { ok: false, level: 'error', msg: 'EAN-13 accepts digits (0–9) only.' };
                if (raw.length === 12) return { ok: true, level: 'ok', msg: `Auto check digit added: ${payload[12]}` };
                if (raw.length === 13) {
                    const expected = computeEan13CheckDigit(raw.slice(0, 12));
                    if (Number(raw[12]) !== expected) {
                        return { ok: false, level: 'error', msg: `Invalid check digit (${raw[12]}). Expected ${expected}.` };
                    }
                    return { ok: true, level: 'ok', msg: 'Valid EAN-13 with matching check digit' };
                }
                return { ok: false, level: 'error', msg: `Enter 12 or 13 digits (currently ${raw.length}).` };
            },
        },
        upca: {
            id: 'upca',
            category: '1d',
            name: 'UPC-A',
            shortName: 'UPC-A',
            badge: '1D Retail',
            icon: 'fa-solid fa-barcode',
            engine: 'barcode',
            jsFormat: 'UPC',
            desc: 'North American retail standard barcode (11 digits auto-adds check digit, or full 12 digits).',
            maxBytes: 12,
            defaults: { data: '03600029145' },
            sample: { data: '012345678905' },
            fields: [
                { key: 'data', label: '11 or 12 Numeric Digits', type: 'text', placeholder: 'e.g. 03600029145', hint: 'Enter 11 digits to auto-calculate check digit, or enter all 12 digits.' },
            ],
            build: v => {
                const digits = (v.data || '').replace(/\s+/g, '');
                if (/^\d{11}$/.test(digits)) {
                    return digits + computeUpcACheckDigit(digits);
                }
                return digits;
            },
            validate: (v, payload) => {
                const raw = (v.data || '').replace(/\s+/g, '');
                if (!raw) return { ok: false, level: 'error', msg: 'Enter 11 or 12 digits for UPC-A.' };
                if (!/^\d+$/.test(raw)) return { ok: false, level: 'error', msg: 'UPC-A accepts digits (0–9) only.' };
                if (raw.length === 11) return { ok: true, level: 'ok', msg: `Auto check digit added: ${payload[11]}` };
                if (raw.length === 12) {
                    const expected = computeUpcACheckDigit(raw.slice(0, 11));
                    if (Number(raw[11]) !== expected) {
                        return { ok: false, level: 'error', msg: `Invalid check digit (${raw[11]}). Expected ${expected}.` };
                    }
                    return { ok: true, level: 'ok', msg: 'Valid UPC-A with matching check digit' };
                }
                return { ok: false, level: 'error', msg: `Enter 11 or 12 digits (currently ${raw.length}).` };
            },
        },
        code39: {
            id: 'code39',
            category: '1d',
            name: 'Code 39',
            shortName: 'Code 39',
            badge: '1D Legacy',
            icon: 'fa-solid fa-barcode',
            engine: 'barcode',
            jsFormat: 'CODE39',
            desc: 'Classic alphanumeric barcode used in automotive, inventory, and government tracking.',
            maxBytes: 43,
            defaults: { data: 'ASSET-39-OK' },
            sample: { data: 'DEPT-04/2026' },
            fields: [
                { key: 'data', label: 'Code 39 Value (auto-uppercased)', type: 'text', placeholder: 'e.g. ASSET-39-OK', hint: 'Allowed: A–Z, 0–9, space, and - . $ / + %' },
            ],
            build: v => (v.data || '').trim().toUpperCase(),
            validate: (v, payload) => {
                if (!payload) return { ok: false, level: 'error', msg: 'Enter data for Code 39.' };
                if (!/^[0-9A-Z\-. $/+%]+$/.test(payload)) {
                    return { ok: false, level: 'error', msg: 'Only A–Z, 0–9, space, and - . $ / + % are allowed.' };
                }
                return { ok: true, level: 'ok', msg: 'Valid Code 39 barcode' };
            },
        },

        // ---- Banking & Payments ----
        upi: {
            id: 'upi',
            category: 'payments',
            name: 'UPI Payment QR',
            shortName: 'UPI QR',
            badge: 'Payments',
            icon: 'fa-solid fa-indian-rupee-sign',
            engine: 'qr',
            defaultIcon: 'upi',
            desc: 'Scannable by GPay, PhonePe, Paytm, BHIM, and all NPCI UPI banking apps in India.',
            maxBytes: 500,
            defaults: { pn: 'Small JS Projects', pa: 'example@okaxis', am: '199', tn: 'Coffee Support' },
            sample: { pn: 'Nitish Studio', pa: 'merchant@ybl', am: '499.00', tn: 'Order #1024' },
            fields: [
                { key: 'pn', label: 'Payee Name', type: 'text', placeholder: 'Merchant or recipient name', col: 'half' },
                { key: 'pa', label: 'UPI ID (VPA)', type: 'text', placeholder: 'yourname@bank', col: 'half' },
                { key: 'am', label: 'Amount (INR, optional)', type: 'number', placeholder: 'Leave blank for open amount', col: 'half', min: '0', step: '0.01' },
                { key: 'tn', label: 'Remarks / Note (optional)', type: 'text', placeholder: 'Invoice # or purpose', col: 'half' },
            ],
            build: v => {
                const pa = (v.pa || '').trim();
                if (!pa) return '';
                const params = new URLSearchParams();
                params.set('pa', pa);
                if ((v.pn || '').trim()) params.set('pn', v.pn.trim());
                if (v.am !== undefined && String(v.am).trim() !== '' && Number(v.am) > 0) {
                    params.set('am', Number(v.am).toFixed(2).replace(/\.00$/, ''));
                }
                params.set('cu', 'INR');
                if ((v.tn || '').trim()) params.set('tn', v.tn.trim());
                return `upi://pay?${params.toString()}`;
            },
            validate: (v, payload) => {
                const pa = (v.pa || '').trim();
                if (!pa) return { ok: false, level: 'error', msg: 'Enter a valid UPI ID (e.g. name@bank).' };
                if (!/^[a-zA-Z0-9._\-]{2,}@[a-zA-Z0-9]{2,}$/.test(pa)) {
                    return { ok: true, level: 'warn', msg: 'UPI ID format usually looks like handle@bank.' };
                }
                if (v.am && Number(v.am) < 0) return { ok: false, level: 'error', msg: 'Amount cannot be negative.' };
                return { ok: true, level: 'ok', msg: 'Ready for GPay, PhonePe, Paytm & BHIM' };
            },
        },
        crypto: {
            id: 'crypto',
            category: 'payments',
            name: 'Bitcoin / Crypto QR',
            shortName: 'Crypto QR',
            badge: 'Payments',
            icon: 'fa-brands fa-bitcoin',
            engine: 'qr',
            defaultIcon: 'btc',
            desc: 'Generate wallet payment URIs for Bitcoin, Ethereum, Litecoin, or Solana.',
            maxBytes: 500,
            defaults: { coin: 'bitcoin', address: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', amount: '0.0025', label: 'Demo Transfer' },
            sample: { coin: 'bitcoin', address: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh', amount: '0.01', label: 'Invoice 88' },
            fields: [
                {
                    key: 'coin',
                    label: 'Cryptocurrency',
                    type: 'select',
                    col: 'half',
                    options: [
                        { value: 'bitcoin', label: 'Bitcoin (BTC)' },
                        { value: 'ethereum', label: 'Ethereum (ETH)' },
                        { value: 'litecoin', label: 'Litecoin (LTC)' },
                        { value: 'solana', label: 'Solana (SOL)' },
                    ],
                },
                { key: 'amount', label: 'Amount (optional)', type: 'number', placeholder: '0.005', col: 'half', step: 'any', min: '0' },
                { key: 'address', label: 'Wallet Address', type: 'text', placeholder: 'Paste public wallet address...' },
                { key: 'label', label: 'Label / Message (optional)', type: 'text', placeholder: 'Payment memo' },
            ],
            build: v => {
                const addr = (v.address || '').trim();
                if (!addr) return '';
                const scheme = v.coin || 'bitcoin';
                const params = new URLSearchParams();
                if (v.amount && Number(v.amount) > 0) params.set('amount', String(v.amount).trim());
                if ((v.label || '').trim()) params.set('label', v.label.trim());
                const qs = params.toString();
                return `${scheme}:${addr}${qs ? '?' + qs : ''}`;
            },
            validate: (v, payload) => {
                const addr = (v.address || '').trim();
                if (!addr) return { ok: false, level: 'error', msg: 'Enter a cryptocurrency wallet address.' };
                if (addr.length < 20) return { ok: true, level: 'warn', msg: 'Wallet address looks unusually short — double check before sharing.' };
                return { ok: true, level: 'ok', msg: `Valid ${(v.coin || 'bitcoin').toUpperCase()} payment URI` };
            },
        },

        // ---- Mobile Tagging / Templates ----
        url: {
            id: 'url',
            category: 'templates',
            name: 'Website URL',
            shortName: 'URL',
            badge: 'Template',
            icon: 'fa-solid fa-link',
            engine: 'qr',
            defaultIcon: 'globe',
            desc: 'Direct smartphone cameras straight to any website, landing page, or portfolio.',
            maxBytes: 2048,
            defaults: { url: 'https://github.com/nitishkhobragade' },
            sample: { url: 'https://tailwindcss.com' },
            fields: [
                { key: 'url', label: 'Website Address', type: 'url', placeholder: 'https://example.com', hint: 'Missing https:// is automatically added for reliable scanning.' },
            ],
            build: v => {
                const raw = (v.url || '').trim();
                if (!raw) return '';
                if (/^https?:\/\//i.test(raw)) return raw;
                return `https://${raw}`;
            },
            validate: (v, payload) => {
                if (!payload) return { ok: false, level: 'error', msg: 'Enter a website URL.' };
                try {
                    const u = new URL(payload);
                    if (!u.hostname.includes('.')) return { ok: true, level: 'warn', msg: 'URL hostname may be incomplete.' };
                    return { ok: true, level: 'ok', msg: 'Valid website URL' };
                } catch {
                    return { ok: false, level: 'error', msg: 'Please enter a valid URL.' };
                }
            },
        },
        text: {
            id: 'text',
            category: 'templates',
            name: 'Plain Text',
            shortName: 'Text',
            badge: 'Template',
            icon: 'fa-solid fa-align-left',
            engine: 'qr',
            desc: 'Store notes, serial keys, coupon codes, or instructions directly in the QR code.',
            maxBytes: 2953,
            defaults: { text: 'Welcome to Small JS Projects!\nScan successful.' },
            sample: { text: 'COUPON: SAVE25\nValid through Dec 31, 2026.' },
            fields: [
                { key: 'text', label: 'Plain Text Content', type: 'textarea', rows: 4, placeholder: 'Type or paste any text...' },
            ],
            build: v => v.text || '',
            validate: (v, payload) => {
                if (!payload.trim()) return { ok: false, level: 'error', msg: 'Enter some text to encode.' };
                if (utf8ByteLength(payload) > 2953) return { ok: false, level: 'error', msg: 'Text exceeds QR Code max byte capacity.' };
                return { ok: true, level: 'ok', msg: 'Plain text ready' };
            },
        },
        wifi: {
            id: 'wifi',
            category: 'templates',
            name: 'Wi-Fi Network',
            shortName: 'Wi-Fi',
            badge: 'Template',
            icon: 'fa-solid fa-wifi',
            engine: 'qr',
            defaultIcon: 'wifi',
            desc: 'Let guests join your Wi-Fi network instantly without typing a password.',
            maxBytes: 500,
            defaults: { ssid: 'Studio_5G', password: 'ChangeMe123!', security: 'WPA', hidden: false },
            sample: { ssid: 'Cafe_Guest_WiFi', password: 'FreshCoffee2026', security: 'WPA', hidden: false },
            fields: [
                { key: 'ssid', label: 'Network Name (SSID)', type: 'text', placeholder: 'MyHomeWiFi', col: 'half' },
                {
                    key: 'security',
                    label: 'Security Type',
                    type: 'select',
                    col: 'half',
                    options: [
                        { value: 'WPA', label: 'WPA / WPA2 / WPA3' },
                        { value: 'WEP', label: 'WEP (Legacy)' },
                        { value: 'nopass', label: 'Open / No Password' },
                    ],
                },
                { key: 'password', label: 'Wi-Fi Password', type: 'password', placeholder: 'Enter network password' },
                { key: 'hidden', label: 'Hidden network (SSID not broadcast)', type: 'checkbox' },
            ],
            build: v => {
                const ssid = (v.ssid || '').trim();
                if (!ssid) return '';
                const sec = v.security || 'WPA';
                const pass = sec === 'nopass' ? '' : (v.password || '');
                const hidden = v.hidden ? 'true' : 'false';
                return `WIFI:T:${sec};S:${escapeWifi(ssid)};P:${escapeWifi(pass)};H:${hidden};;`;
            },
            validate: v => {
                if (!(v.ssid || '').trim()) return { ok: false, level: 'error', msg: 'Enter the Wi-Fi network name (SSID).' };
                if (v.security !== 'nopass' && !(v.password || '')) {
                    return { ok: true, level: 'warn', msg: 'Password is empty — switch to Open if network has no password.' };
                }
                return { ok: true, level: 'ok', msg: 'Supported natively by iOS & Android cameras' };
            },
        },
        vcard: {
            id: 'vcard',
            category: 'templates',
            name: 'Contact (vCard)',
            shortName: 'vCard',
            badge: 'Template',
            icon: 'fa-solid fa-address-card',
            engine: 'qr',
            defaultIcon: 'card',
            desc: 'Share a digital business card that saves straight into your phone contacts (vCard 3.0).',
            maxBytes: 1200,
            defaults: {
                firstName: 'Alex',
                lastName: 'Sharma',
                org: 'Web Studio',
                title: 'Frontend Developer',
                phone: '+91 98765 43210',
                email: 'alex@example.com',
                website: 'https://example.com',
                address: 'Bengaluru, India',
            },
            sample: {
                firstName: 'Priya',
                lastName: 'Patel',
                org: 'Pixel Labs',
                title: 'Product Designer',
                phone: '+91 91234 56789',
                email: 'priya@pixellabs.example',
                website: 'https://pixellabs.example',
                address: 'Mumbai, Maharashtra',
            },
            fields: [
                { key: 'firstName', label: 'First Name', type: 'text', col: 'half', placeholder: 'Alex' },
                { key: 'lastName', label: 'Last Name', type: 'text', col: 'half', placeholder: 'Sharma' },
                { key: 'org', label: 'Organization', type: 'text', col: 'half', placeholder: 'Company' },
                { key: 'title', label: 'Job Title', type: 'text', col: 'half', placeholder: 'Developer' },
                { key: 'phone', label: 'Phone', type: 'tel', col: 'half', placeholder: '+91 ...' },
                { key: 'email', label: 'Email', type: 'email', col: 'half', placeholder: 'name@example.com' },
                { key: 'website', label: 'Website', type: 'url', placeholder: 'https://...' },
                { key: 'address', label: 'Address / City', type: 'text', placeholder: 'City, Country' },
            ],
            build: v => {
                const fn = `${(v.firstName || '').trim()} ${(v.lastName || '').trim()}`.trim();
                if (!fn && !v.phone && !v.email) return '';
                const lines = [
                    'BEGIN:VCARD',
                    'VERSION:3.0',
                    `N:${(v.lastName || '').trim()};${(v.firstName || '').trim()};;;`,
                    `FN:${fn || 'Contact'}`,
                ];
                if ((v.org || '').trim()) lines.push(`ORG:${v.org.trim()}`);
                if ((v.title || '').trim()) lines.push(`TITLE:${v.title.trim()}`);
                if ((v.phone || '').trim()) lines.push(`TEL;TYPE=CELL:${v.phone.trim()}`);
                if ((v.email || '').trim()) lines.push(`EMAIL:${v.email.trim()}`);
                if ((v.website || '').trim()) lines.push(`URL:${v.website.trim()}`);
                if ((v.address || '').trim()) lines.push(`ADR;TYPE=WORK:;;${v.address.trim()};;;;`);
                lines.push('END:VCARD');
                return lines.join('\n');
            },
            validate: (v, payload) => {
                if (!payload) return { ok: false, level: 'error', msg: 'Enter at least a name, phone, or email.' };
                return { ok: true, level: 'ok', msg: 'Valid vCard 3.0 contact card' };
            },
        },
        sms: {
            id: 'sms',
            category: 'templates',
            name: 'SMS Message',
            shortName: 'SMS',
            badge: 'Template',
            icon: 'fa-solid fa-comment-sms',
            engine: 'qr',
            desc: 'Opens the phone messaging app pre-filled with a recipient number and text message.',
            maxBytes: 500,
            defaults: { phone: '+919876543210', message: 'Hi! I scanned your QR code.' },
            sample: { phone: '+14155552671', message: 'JOIN' },
            fields: [
                { key: 'phone', label: 'Phone Number', type: 'tel', placeholder: '+919876543210' },
                { key: 'message', label: 'Message Text', type: 'textarea', rows: 3, placeholder: 'Optional pre-filled SMS message...' },
            ],
            build: v => {
                const phone = (v.phone || '').trim();
                if (!phone) return '';
                return `SMSTO:${phone}:${v.message || ''}`;
            },
            validate: v => {
                if (!(v.phone || '').trim()) return { ok: false, level: 'error', msg: 'Enter a recipient phone number.' };
                return { ok: true, level: 'ok', msg: 'Valid SMS QR payload' };
            },
        },
        phone: {
            id: 'phone',
            category: 'templates',
            name: 'Phone Number',
            shortName: 'Phone',
            badge: 'Template',
            icon: 'fa-solid fa-phone',
            engine: 'qr',
            desc: 'Prompts mobile users to dial a phone number with a single tap.',
            maxBytes: 64,
            defaults: { phone: '+919876543210' },
            sample: { phone: '+18005550199' },
            fields: [
                { key: 'phone', label: 'Telephone Number (include country code)', type: 'tel', placeholder: '+919876543210' },
            ],
            build: v => {
                const p = (v.phone || '').replace(/[^\d+]/g, '');
                return p ? `tel:${p}` : '';
            },
            validate: (v, payload) => {
                if (!payload) return { ok: false, level: 'error', msg: 'Enter a phone number.' };
                if (payload.length < 8) return { ok: true, level: 'warn', msg: 'Include country code for international dialing.' };
                return { ok: true, level: 'ok', msg: 'Valid tel: link' };
            },
        },
        email: {
            id: 'email',
            category: 'templates',
            name: 'Email',
            shortName: 'Email',
            badge: 'Template',
            icon: 'fa-solid fa-envelope',
            engine: 'qr',
            desc: 'Opens the default mail app with recipient, subject line, and message pre-populated.',
            maxBytes: 1000,
            defaults: { to: 'hello@example.com', subject: 'Project Inquiry', body: 'Hi, I would like to connect!' },
            sample: { to: 'support@example.com', subject: 'Order Status', body: 'Please share an update on my order.' },
            fields: [
                { key: 'to', label: 'Recipient Email', type: 'email', placeholder: 'hello@example.com' },
                { key: 'subject', label: 'Subject (optional)', type: 'text', placeholder: 'Subject line' },
                { key: 'body', label: 'Email Body (optional)', type: 'textarea', rows: 3, placeholder: 'Write message...' },
            ],
            build: v => {
                const to = (v.to || '').trim();
                if (!to) return '';
                const params = new URLSearchParams();
                if ((v.subject || '').trim()) params.set('subject', v.subject.trim());
                if ((v.body || '').trim()) params.set('body', v.body.trim());
                const qs = params.toString().replace(/\+/g, '%20');
                return `mailto:${to}${qs ? '?' + qs : ''}`;
            },
            validate: v => {
                const to = (v.to || '').trim();
                if (!to) return { ok: false, level: 'error', msg: 'Enter a recipient email address.' };
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, level: 'error', msg: 'Enter a valid email address.' };
                return { ok: true, level: 'ok', msg: 'Valid mailto: QR code' };
            },
        },

        // ---- Social Media ----
        whatsapp: {
            id: 'whatsapp',
            category: 'social',
            name: 'WhatsApp Link',
            shortName: 'WhatsApp',
            badge: 'Social',
            icon: 'fa-brands fa-whatsapp',
            engine: 'qr',
            defaultIcon: 'whatsapp',
            desc: 'Start a WhatsApp chat directly using wa.me with an optional pre-filled greeting.',
            maxBytes: 1000,
            defaults: { phone: '919876543210', message: 'Hello! I saw your QR code.' },
            sample: { phone: '14155552671', message: 'Hi, I have a quick question!' },
            fields: [
                { key: 'phone', label: 'WhatsApp Number (with country code, no +)', type: 'tel', placeholder: '919876543210', hint: 'Digits only including country code (e.g. 91 for India, 1 for US).' },
                { key: 'message', label: 'Pre-filled Message (optional)', type: 'textarea', rows: 2, placeholder: 'Hello!' },
            ],
            build: v => {
                const digits = (v.phone || '').replace(/\D/g, '');
                if (!digits) return '';
                const msg = (v.message || '').trim();
                return `https://wa.me/${digits}${msg ? '?text=' + encodeURIComponent(msg) : ''}`;
            },
            validate: v => {
                const digits = (v.phone || '').replace(/\D/g, '');
                if (!digits) return { ok: false, level: 'error', msg: 'Enter a phone number with country code.' };
                if (digits.length < 8) return { ok: true, level: 'warn', msg: 'Make sure country code is included.' };
                return { ok: true, level: 'ok', msg: 'Valid wa.me chat link' };
            },
        },
        instagram: {
            id: 'instagram',
            category: 'social',
            name: 'Instagram Profile',
            shortName: 'Instagram',
            badge: 'Social',
            icon: 'fa-brands fa-instagram',
            engine: 'qr',
            defaultIcon: 'instagram',
            desc: 'Link followers directly to an Instagram profile from flyers, menus, or packaging.',
            maxBytes: 250,
            defaults: { username: 'instagram' },
            sample: { username: '@google' },
            fields: [
                { key: 'username', label: 'Instagram Username or URL', type: 'text', placeholder: '@username' },
            ],
            build: v => {
                const raw = (v.username || '').trim();
                if (!raw) return '';
                if (/^https?:\/\//i.test(raw)) return raw;
                return `https://instagram.com/${raw.replace(/^@/, '')}`;
            },
            validate: (v, payload) => {
                if (!payload) return { ok: false, level: 'error', msg: 'Enter an Instagram username.' };
                return { ok: true, level: 'ok', msg: 'Valid Instagram profile link' };
            },
        },
        linkedin: {
            id: 'linkedin',
            category: 'social',
            name: 'LinkedIn Profile',
            shortName: 'LinkedIn',
            badge: 'Social',
            icon: 'fa-brands fa-linkedin-in',
            engine: 'qr',
            defaultIcon: 'linkedin',
            desc: 'Great for resumes, conference badges, and business cards to link your LinkedIn.',
            maxBytes: 300,
            defaults: { profile: 'nitishkhobragade' },
            sample: { profile: 'https://www.linkedin.com/in/satyanadella' },
            fields: [
                { key: 'profile', label: 'LinkedIn Handle or Full Profile URL', type: 'text', placeholder: 'your-handle or https://linkedin.com/in/...' },
            ],
            build: v => {
                const raw = (v.profile || '').trim();
                if (!raw) return '';
                if (/^https?:\/\//i.test(raw)) return raw;
                return `https://www.linkedin.com/in/${raw.replace(/^\/?(in\/)?/, '')}`;
            },
            validate: (v, payload) => {
                if (!payload) return { ok: false, level: 'error', msg: 'Enter a LinkedIn handle or URL.' };
                return { ok: true, level: 'ok', msg: 'Valid LinkedIn link' };
            },
        },
        youtube: {
            id: 'youtube',
            category: 'social',
            name: 'YouTube Channel / Video',
            shortName: 'YouTube',
            badge: 'Social',
            icon: 'fa-brands fa-youtube',
            engine: 'qr',
            defaultIcon: 'youtube',
            desc: 'Share a YouTube channel handle (@channel) or direct video/playlist URL.',
            maxBytes: 300,
            defaults: { target: '@GoogleDevelopers' },
            sample: { target: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
            fields: [
                { key: 'target', label: 'Channel Handle (@name) or Video URL', type: 'text', placeholder: '@channel or https://youtube.com/...' },
            ],
            build: v => {
                const raw = (v.target || '').trim();
                if (!raw) return '';
                if (/^https?:\/\//i.test(raw)) return raw;
                const handle = raw.startsWith('@') ? raw : `@${raw}`;
                return `https://www.youtube.com/${handle}`;
            },
            validate: (v, payload) => {
                if (!payload) return { ok: false, level: 'error', msg: 'Enter a YouTube handle or URL.' };
                return { ok: true, level: 'ok', msg: 'Valid YouTube link' };
            },
        },
    };

    // ---------- Application State ----------
    const HISTORY_KEY = 'qr_barcode_studio_history_v1';
    const THEME_KEY = 'qr_barcode_studio_theme_v1';

    const state = {
        activeType: 'qr',
        openCategories: new Set(['2d', '1d', 'payments', 'templates', 'social']),
        formValues: {},
        fgColor: '#0f172a',
        bgColor: '#ffffff',
        dotStyle: 'square',
        cornerStyle: 'square',
        size: 512,
        ecl: 'M',
        logoDataUrl: '',
        logoSize: 28,
        activeQuickIcon: null,
        barcodeShowText: true,
        barcodeHeight: 80,
        exportFormat: 'png',
        currentPayload: '',
        isRenderValid: false,
        history: [],
    };

    // Initialize default form values for every code type
    Object.values(CODE_TYPES).forEach(type => {
        state.formValues[type.id] = { ...type.defaults };
    });

    // Reusable QRCodeStyling instance
    let qrInstance = null;
    let renderTimer = null;
    let toastTimer = null;

    // ---------- DOM References ----------
    const els = {};
    function cacheDom() {
        const ids = [
            'mobileMenuBtn', 'closeSidebarBtn', 'sidebarPanel', 'sidebarBackdrop',
            'typeSearchInput', 'categoryNav', 'typeCountBadge',
            'activeTypeIcon', 'activeTypeTitle', 'activeTypeBadge', 'activeTypeDesc',
            'fillSampleBtn', 'dynamicFields', 'validationMessage', 'charCountLabel', 'capacityBar',
            'encodedPayloadPreview', 'copyPayloadBtn',
            'fgColorPicker', 'fgColorHex', 'bgColorPicker', 'bgColorHex', 'swapColorsBtn', 'contrastWarning',
            'qrStyleSection', 'dotStyleGroup', 'cornerStyleGroup',
            'barcodeStyleSection', 'showBarcodeText', 'barcodeHeightSlider', 'barcodeHeightValue',
            'logoSection', 'logoUploadInput', 'logoThumbPreview', 'logoUploadIcon', 'logoUploadLabel', 'removeLogoBtn',
            'logoSizeSlider', 'logoSizeValue',
            'sizeSlider', 'sizeValueLabel', 'eclSection', 'eclGroup', 'eclDescLabel', 'eclAutoNote',
            'styleEngineHint',
            'liveStatusBadge', 'liveStatusDot', 'liveStatusText',
            'previewStage', 'qrCanvasContainer', 'bwipCanvas', 'barcodeContainer', 'barcodeSvg',
            'previewErrorBox', 'previewErrorTitle', 'previewErrorMsg',
            'metaFormat', 'metaSize', 'metaExtra',
            'exportFormatGroup', 'downloadBtn', 'downloadBtnLabel', 'copyBtn', 'printBtn',
            'historyList', 'clearHistoryBtn',
            'resetBtn', 'themeToggleBtn', 'themeIcon',
            'toast', 'toastIcon', 'toastText',
            'printTitle', 'printImageWrap', 'printPayload',
        ];
        ids.forEach(id => {
            els[id] = document.getElementById(id);
        });
    }

    // ---------- Theme Handling ----------
    function applyTheme(mode) {
        const isDark = mode === 'dark';
        document.documentElement.classList.toggle('dark', isDark);
        if (els.themeIcon) {
            els.themeIcon.className = isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
        }
        try {
            localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
        } catch { /* ignore */ }
    }

    function initTheme() {
        let saved = 'dark';
        try {
            saved = localStorage.getItem(THEME_KEY) || 'dark';
        } catch { /* ignore */ }
        applyTheme(saved);
    }

    // ---------- Toast Notification ----------
    function showToast(message, variant = 'success') {
        clearTimeout(toastTimer);
        els.toastText.textContent = message;
        if (variant === 'error') {
            els.toastIcon.className = 'fa-solid fa-circle-xmark text-rose-400';
        } else if (variant === 'info') {
            els.toastIcon.className = 'fa-solid fa-circle-info text-cyan-400';
        } else {
            els.toastIcon.className = 'fa-solid fa-circle-check text-emerald-400 dark:text-emerald-600';
        }
        els.toast.classList.remove('opacity-0', 'translate-y-3', 'pointer-events-none');
        els.toast.classList.add('opacity-100', 'translate-y-0');
        toastTimer = setTimeout(() => {
            els.toast.classList.add('opacity-0', 'translate-y-3', 'pointer-events-none');
            els.toast.classList.remove('opacity-100', 'translate-y-0');
        }, 2600);
    }

    // ---------- Mobile Sidebar Drawer ----------
    function openSidebar() {
        els.sidebarPanel.classList.remove('-translate-x-full');
        els.sidebarBackdrop.classList.remove('hidden');
    }

    function closeSidebar() {
        els.sidebarPanel.classList.add('-translate-x-full');
        els.sidebarBackdrop.classList.add('hidden');
    }

    // ---------- Render Left Category Sidebar ----------
    function renderSidebar(filterText = '') {
        const query = filterText.trim().toLowerCase();
        let visibleTotal = 0;
        els.categoryNav.innerHTML = '';

        CATEGORIES.forEach(cat => {
            const matchedItems = cat.items
                .map(id => CODE_TYPES[id])
                .filter(type => {
                    if (!query) return true;
                    return (
                        type.name.toLowerCase().includes(query) ||
                        type.shortName.toLowerCase().includes(query) ||
                        type.badge.toLowerCase().includes(query) ||
                        cat.name.toLowerCase().includes(query) ||
                        type.desc.toLowerCase().includes(query)
                    );
                });

            if (matchedItems.length === 0) return;
            visibleTotal += matchedItems.length;

            const isOpen = query ? true : state.openCategories.has(cat.id);

            const group = document.createElement('div');
            group.className = 'rounded-xl border border-slate-200/70 dark:border-slate-800/90 bg-slate-50/50 dark:bg-surface-850/40 overflow-hidden';

            const headerBtn = document.createElement('button');
            headerBtn.type = 'button';
            headerBtn.className = 'w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-slate-100/80 dark:hover:bg-surface-800/60 transition';
            headerBtn.innerHTML = `
                <span class="flex items-center gap-2 min-w-0">
                    <i class="${cat.icon} text-brand-500 text-xs w-4 text-center shrink-0"></i>
                    <span class="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">${escapeHtml(cat.name)}</span>
                </span>
                <i class="fa-solid fa-chevron-down text-[10px] text-slate-400 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}"></i>
            `;
            headerBtn.addEventListener('click', () => {
                if (state.openCategories.has(cat.id)) {
                    state.openCategories.delete(cat.id);
                } else {
                    state.openCategories.add(cat.id);
                }
                renderSidebar(els.typeSearchInput.value);
            });
            group.appendChild(headerBtn);

            if (isOpen) {
                const list = document.createElement('div');
                list.className = 'px-2 pb-2 pt-0.5 space-y-1';
                matchedItems.forEach(type => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    const isActive = type.id === state.activeType;
                    btn.className = `type-nav-btn w-full px-2.5 py-2 rounded-lg border text-left flex items-center gap-2.5 text-xs font-medium transition ${
                        isActive
                            ? 'active-type font-semibold'
                            : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-surface-800 hover:border-slate-200 dark:hover:border-slate-700'
                    }`;
                    btn.innerHTML = `
                        <i class="${type.icon} w-4 text-center text-[12px] shrink-0 ${isActive ? 'text-brand-500 dark:text-brand-400' : 'text-slate-400'}"></i>
                        <span class="truncate flex-1">${escapeHtml(type.name)}</span>
                    `;
                    btn.addEventListener('click', () => {
                        selectCodeType(type.id);
                        closeSidebar();
                    });
                    list.appendChild(btn);
                });
                group.appendChild(list);
            }

            els.categoryNav.appendChild(group);
        });

        if (visibleTotal === 0) {
            els.categoryNav.innerHTML = `
                <div class="text-center py-8 px-3">
                    <i class="fa-solid fa-magnifying-glass text-slate-400 text-lg mb-2"></i>
                    <p class="text-xs text-slate-500 dark:text-slate-400">No code types match "<strong>${escapeHtml(filterText)}</strong>".</p>
                </div>
            `;
        }
        els.typeCountBadge.textContent = `${visibleTotal} type${visibleTotal === 1 ? '' : 's'}`;
    }

    // ---------- Select Active Code Type ----------
    function selectCodeType(typeId) {
        if (!CODE_TYPES[typeId]) return;
        state.activeType = typeId;
        const type = CODE_TYPES[typeId];
        state.openCategories.add(type.category);

        // Update header
        els.activeTypeIcon.className = `${type.icon} text-lg`;
        els.activeTypeTitle.textContent = type.name;
        els.activeTypeBadge.textContent = type.badge;
        els.activeTypeDesc.textContent = type.desc;
        els.metaFormat.textContent = type.shortName;

        // Show/hide engine-specific customization controls
        const isQr = type.engine === 'qr';
        const isBarcode = type.engine === 'barcode';
        els.qrStyleSection.classList.toggle('hidden', !isQr);
        els.logoSection.classList.toggle('hidden', !isQr);
        els.eclSection.classList.toggle('hidden', !isQr);
        els.barcodeStyleSection.classList.toggle('hidden', !isBarcode);

        els.styleEngineHint.textContent = isQr
            ? 'QR Styling Engine'
            : isBarcode
                ? 'JsBarcode 1D Engine'
                : 'bwip-js Matrix Engine';

        renderDynamicFields(type);
        renderSidebar(els.typeSearchInput.value);
        scheduleRender();
    }

    // ---------- Build Dynamic Form Inputs ----------
    function renderDynamicFields(type) {
        els.dynamicFields.innerHTML = '';
        const values = state.formValues[type.id];

        const grid = document.createElement('div');
        grid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-4';

        type.fields.forEach(field => {
            const wrapper = document.createElement('div');
            wrapper.className = field.col === 'half' ? 'sm:col-span-1' : 'sm:col-span-2';

            if (field.type === 'checkbox') {
                const label = document.createElement('label');
                label.className = 'inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none pt-1';
                const input = document.createElement('input');
                input.type = 'checkbox';
                input.checked = Boolean(values[field.key]);
                input.className = 'w-4 h-4 rounded accent-cyan-500 cursor-pointer';
                input.addEventListener('change', () => {
                    values[field.key] = input.checked;
                    scheduleRender();
                });
                const span = document.createElement('span');
                span.textContent = field.label;
                label.appendChild(input);
                label.appendChild(span);
                wrapper.appendChild(label);
                grid.appendChild(wrapper);
                return;
            }

            const label = document.createElement('label');
            label.className = 'form-label';
            label.htmlFor = `field_${type.id}_${field.key}`;
            label.textContent = field.label;
            wrapper.appendChild(label);

            let input;
            if (field.type === 'textarea') {
                input = document.createElement('textarea');
                input.rows = field.rows || 3;
                input.className = 'form-control resize-y custom-scrollbar';
                input.value = values[field.key] ?? '';
            } else if (field.type === 'select') {
                input = document.createElement('select');
                input.className = 'form-control cursor-pointer';
                (field.options || []).forEach(opt => {
                    const o = document.createElement('option');
                    o.value = opt.value;
                    o.textContent = opt.label;
                    if (opt.value === values[field.key]) o.selected = true;
                    input.appendChild(o);
                });
            } else if (field.type === 'password') {
                const box = document.createElement('div');
                box.className = 'relative';
                input = document.createElement('input');
                input.type = 'password';
                input.className = 'form-control pr-10';
                input.value = values[field.key] ?? '';
                const toggleBtn = document.createElement('button');
                toggleBtn.type = 'button';
                toggleBtn.title = 'Show/Hide password';
                toggleBtn.className = 'absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-brand-500 transition p-1';
                toggleBtn.innerHTML = '<i class="fa-regular fa-eye text-xs"></i>';
                toggleBtn.addEventListener('click', () => {
                    const show = input.type === 'password';
                    input.type = show ? 'text' : 'password';
                    toggleBtn.innerHTML = show ? '<i class="fa-regular fa-eye-slash text-xs"></i>' : '<i class="fa-regular fa-eye text-xs"></i>';
                });
                box.appendChild(input);
                box.appendChild(toggleBtn);
                input.id = `field_${type.id}_${field.key}`;
                input.placeholder = field.placeholder || '';
                input.addEventListener('input', () => {
                    values[field.key] = input.value;
                    scheduleRender();
                });
                wrapper.appendChild(box);
                if (field.hint) {
                    const hint = document.createElement('p');
                    hint.className = 'form-hint';
                    hint.textContent = field.hint;
                    wrapper.appendChild(hint);
                }
                grid.appendChild(wrapper);
                return;
            } else {
                input = document.createElement('input');
                input.type = field.type || 'text';
                input.className = 'form-control';
                if (field.min !== undefined) input.min = field.min;
                if (field.step !== undefined) input.step = field.step;
                input.value = values[field.key] ?? '';
            }

            input.id = `field_${type.id}_${field.key}`;
            if (field.placeholder) input.placeholder = field.placeholder;

            const evt = field.type === 'select' ? 'change' : 'input';
            input.addEventListener(evt, () => {
                values[field.key] = input.value;
                scheduleRender();
            });

            wrapper.appendChild(input);
            if (field.hint) {
                const hint = document.createElement('p');
                hint.className = 'form-hint';
                hint.textContent = field.hint;
                wrapper.appendChild(hint);
            }
            grid.appendChild(wrapper);
        });

        els.dynamicFields.appendChild(grid);
    }

    // ---------- Update Validation UI ----------
    function updateValidationUI(type, payload, result) {
        const bytes = utf8ByteLength(payload);
        const chars = payload.length;
        const max = type.maxBytes || 2000;
        const pct = Math.min(100, Math.round((bytes / max) * 100));

        els.charCountLabel.textContent = `${chars} char${chars === 1 ? '' : 's'} • ${bytes} byte${bytes === 1 ? '' : 's'}`;
        els.capacityBar.style.width = `${payload ? Math.max(4, pct) : 0}%`;

        els.encodedPayloadPreview.textContent = payload || '(empty)';

        if (result.level === 'error') {
            els.validationMessage.className = 'flex items-center gap-1.5 font-medium text-rose-600 dark:text-rose-400';
            els.validationMessage.innerHTML = `<i class="fa-solid fa-circle-xmark"></i><span>${escapeHtml(result.msg)}</span>`;
            els.capacityBar.className = 'h-full rounded-full bg-rose-500 transition-all duration-200';
        } else if (result.level === 'warn') {
            els.validationMessage.className = 'flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400';
            els.validationMessage.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i><span>${escapeHtml(result.msg)}</span>`;
            els.capacityBar.className = 'h-full rounded-full bg-amber-500 transition-all duration-200';
        } else {
            els.validationMessage.className = 'flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400';
            els.validationMessage.innerHTML = `<i class="fa-solid fa-circle-check"></i><span>${escapeHtml(result.msg)}</span>`;
            els.capacityBar.className = `h-full rounded-full transition-all duration-200 ${pct > 80 ? 'bg-amber-500' : 'bg-emerald-500'}`;
        }

        // Low color contrast check
        const contrast = getContrastRatio(state.fgColor, state.bgColor);
        els.contrastWarning.classList.toggle('hidden', contrast >= 2.8);
    }

    function setLiveStatus(status, text) {
        if (status === 'ready') {
            els.liveStatusBadge.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20';
            els.liveStatusDot.className = 'w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse';
        } else if (status === 'warn') {
            els.liveStatusBadge.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20';
            els.liveStatusDot.className = 'w-1.5 h-1.5 rounded-full bg-amber-500';
        } else {
            els.liveStatusBadge.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20';
            els.liveStatusDot.className = 'w-1.5 h-1.5 rounded-full bg-rose-500';
        }
        els.liveStatusText.textContent = text;
    }

    function setActionButtonsEnabled(enabled) {
        els.downloadBtn.disabled = !enabled;
        els.copyBtn.disabled = !enabled;
        els.printBtn.disabled = !enabled;
    }

    function showPreviewError(title, msg) {
        els.qrCanvasContainer.classList.add('hidden');
        els.bwipCanvas.classList.add('hidden');
        els.barcodeContainer.classList.add('hidden');
        els.previewErrorBox.classList.remove('hidden');
        els.previewErrorBox.classList.add('flex');
        els.previewErrorTitle.textContent = title;
        els.previewErrorMsg.textContent = msg;
        state.isRenderValid = false;
        setActionButtonsEnabled(false);
        setLiveStatus('error', 'Input Error');
    }

    function hidePreviewError() {
        els.previewErrorBox.classList.add('hidden');
        els.previewErrorBox.classList.remove('flex');
    }

    // ---------- Core Rendering Pipeline ----------
    function scheduleRender() {
        clearTimeout(renderTimer);
        renderTimer = setTimeout(renderActiveCode, 60);
    }

    function renderActiveCode() {
        const type = CODE_TYPES[state.activeType];
        const values = state.formValues[type.id];
        const payload = type.build(values);
        state.currentPayload = payload;

        const validation = type.validate(values, payload);
        updateValidationUI(type, payload, validation);

        els.metaSize.textContent = `${state.size}px`;
        els.metaExtra.textContent = type.engine === 'qr'
            ? `Level ${state.ecl}`
            : type.engine === 'barcode'
                ? type.jsFormat
                : 'Auto ECC';

        if (!validation.ok) {
            showPreviewError('Check Input Data', validation.msg);
            return;
        }

        hidePreviewError();

        try {
            if (type.engine === 'qr') {
                renderQRCode(payload);
            } else if (type.engine === 'bwip') {
                renderBwipCode(type, payload);
            } else if (type.engine === 'barcode') {
                renderLinearBarcode(type, payload);
            }
            state.isRenderValid = true;
            setActionButtonsEnabled(true);
            setLiveStatus(validation.level === 'warn' ? 'warn' : 'ready', validation.level === 'warn' ? 'Check Warning' : 'Live Updated');
        } catch (err) {
            showPreviewError('Encoding Failed', err && err.message ? err.message : 'Unable to encode this input.');
        }
    }

    function renderQRCode(payload) {
        if (typeof QRCodeStyling === 'undefined') {
            throw new Error('QRCodeStyling library failed to load. Please check your internet connection.');
        }
        els.bwipCanvas.classList.add('hidden');
        els.barcodeContainer.classList.add('hidden');
        els.qrCanvasContainer.classList.remove('hidden');

        const options = {
            width: state.size,
            height: state.size,
            type: 'canvas',
            data: payload,
            margin: Math.max(10, Math.round(state.size * 0.035)),
            qrOptions: {
                errorCorrectionLevel: state.ecl,
            },
            dotsOptions: {
                color: state.fgColor,
                type: state.dotStyle,
            },
            cornersSquareOptions: {
                color: state.fgColor,
                type: state.cornerStyle,
            },
            cornersDotOptions: {
                color: state.fgColor,
                type: state.cornerStyle === 'dot' ? 'dot' : state.cornerStyle === 'extra-rounded' ? 'dot' : 'square',
            },
            backgroundOptions: {
                color: state.bgColor,
            },
            image: state.logoDataUrl || '',
            imageOptions: {
                crossOrigin: 'anonymous',
                margin: Math.max(4, Math.round(state.size * 0.015)),
                imageSize: state.logoSize / 100,
                hideBackgroundDots: true,
            },
        };

        if (!qrInstance) {
            qrInstance = new QRCodeStyling(options);
            els.qrCanvasContainer.innerHTML = '';
            qrInstance.append(els.qrCanvasContainer);
        } else {
            qrInstance.update(options);
        }
    }

    function renderBwipCode(type, payload) {
        if (typeof bwipjs === 'undefined') {
            throw new Error('bwip-js library failed to load. Please check your internet connection.');
        }
        els.qrCanvasContainer.classList.add('hidden');
        els.barcodeContainer.classList.add('hidden');
        els.bwipCanvas.classList.remove('hidden');

        const scale = Math.max(3, Math.round(state.size / 96));
        const opts = {
            bcid: type.bcid,
            text: payload,
            scale,
            barcolor: stripHash(state.fgColor),
            backgroundcolor: stripHash(state.bgColor),
            paddingwidth: 6,
            paddingheight: 6,
            includetext: false,
        };

        bwipjs.toCanvas(els.bwipCanvas, opts);
    }

    function renderLinearBarcode(type, payload) {
        if (typeof JsBarcode === 'undefined') {
            throw new Error('JsBarcode library failed to load. Please check your internet connection.');
        }
        els.qrCanvasContainer.classList.add('hidden');
        els.bwipCanvas.classList.add('hidden');
        els.barcodeContainer.classList.remove('hidden');
        els.barcodeContainer.style.backgroundColor = state.bgColor;

        const barWidth = state.size >= 768 ? 3 : state.size >= 512 ? 2.4 : 1.8;

        JsBarcode(els.barcodeSvg, payload, {
            format: type.jsFormat,
            lineColor: state.fgColor,
            background: state.bgColor,
            width: barWidth,
            height: state.barcodeHeight,
            displayValue: state.barcodeShowText,
            font: 'JetBrains Mono, monospace',
            fontSize: 16,
            textMargin: 6,
            margin: 14,
            valid: ok => {
                if (!ok) {
                    throw new Error(`Value "${payload}" is not valid for ${type.name}.`);
                }
            },
        });
    }

    // ---------- Export / Download / Copy / Print Helpers ----------
    function buildExportFilename(ext) {
        const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        return `${state.activeType}-${stamp}.${ext}`;
    }

    function triggerDownloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function canvasToBlobWithBg(sourceCanvas, mimeType, bgColor, targetWidth, targetHeight) {
        return new Promise((resolve, reject) => {
            const out = document.createElement('canvas');
            const w = targetWidth || sourceCanvas.width;
            const h = targetHeight || sourceCanvas.height;
            out.width = w;
            out.height = h;
            const ctx = out.getContext('2d');
            if (bgColor) {
                ctx.fillStyle = bgColor;
                ctx.fillRect(0, 0, w, h);
            }
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(sourceCanvas, 0, 0, w, h);
            out.toBlob(blob => {
                if (blob) resolve(blob);
                else reject(new Error('Could not generate image blob.'));
            }, mimeType, 0.95);
        });
    }

    function svgElementToBlob(svgEl, format, targetWidth, bgColor) {
        const clone = svgEl.cloneNode(true);
        if (!clone.getAttribute('xmlns')) {
            clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        }
        const serializer = new XMLSerializer();
        const svgStr = serializer.serializeToString(clone);
        const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });

        if (format === 'svg') {
            return Promise.resolve(svgBlob);
        }

        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(svgBlob);
            const img = new Image();
            img.onload = () => {
                const natW = img.naturalWidth || 600;
                const natH = img.naturalHeight || 220;
                const ratio = natH / natW;
                const outW = Math.max(targetWidth, 400);
                const outH = Math.round(outW * ratio);
                const canvas = document.createElement('canvas');
                canvas.width = outW;
                canvas.height = outH;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = bgColor || '#ffffff';
                ctx.fillRect(0, 0, outW, outH);
                ctx.drawImage(img, 0, 0, outW, outH);
                URL.revokeObjectURL(url);
                canvas.toBlob(blob => {
                    if (blob) resolve(blob);
                    else reject(new Error('SVG rasterization failed.'));
                }, format === 'jpeg' ? 'image/jpeg' : 'image/png', 0.95);
            };
            img.onerror = () => {
                URL.revokeObjectURL(url);
                reject(new Error('Unable to convert SVG to image.'));
            };
            img.src = url;
        });
    }

    async function getCurrentExportBlob(format) {
        const type = CODE_TYPES[state.activeType];

        if (type.engine === 'qr') {
            if (!qrInstance) throw new Error('QR code is not rendered yet.');
            if (format === 'svg') {
                return await qrInstance.getRawData('svg');
            }
            const pngBlob = await qrInstance.getRawData('png');
            if (format === 'png') return pngBlob;

            // JPEG: paint over solid background to avoid dark transparent edges
            const imgUrl = URL.createObjectURL(pngBlob);
            return await new Promise((resolve, reject) => {
                const img = new Image();
                img.onload = () => {
                    const c = document.createElement('canvas');
                    c.width = state.size;
                    c.height = state.size;
                    const ctx = c.getContext('2d');
                    ctx.fillStyle = state.bgColor;
                    ctx.fillRect(0, 0, c.width, c.height);
                    ctx.drawImage(img, 0, 0, c.width, c.height);
                    URL.revokeObjectURL(imgUrl);
                    c.toBlob(b => (b ? resolve(b) : reject(new Error('JPEG export failed.'))), 'image/jpeg', 0.95);
                };
                img.onerror = () => {
                    URL.revokeObjectURL(imgUrl);
                    reject(new Error('JPEG conversion failed.'));
                };
                img.src = imgUrl;
            });
        }

        if (type.engine === 'bwip') {
            if (format === 'svg') {
                const svgStr = bwipjs.toSVG({
                    bcid: type.bcid,
                    text: state.currentPayload,
                    scale: Math.max(3, Math.round(state.size / 96)),
                    barcolor: stripHash(state.fgColor),
                    backgroundcolor: stripHash(state.bgColor),
                    paddingwidth: 6,
                    paddingheight: 6,
                    includetext: false,
                });
                return new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
            }
            const src = els.bwipCanvas;
            const scaleFactor = state.size / Math.max(src.width, src.height, 1);
            const targetW = Math.round(src.width * scaleFactor);
            const targetH = Math.round(src.height * scaleFactor);
            return await canvasToBlobWithBg(
                src,
                format === 'jpeg' ? 'image/jpeg' : 'image/png',
                state.bgColor,
                targetW,
                targetH
            );
        }

        if (type.engine === 'barcode') {
            return await svgElementToBlob(els.barcodeSvg, format, state.size, state.bgColor);
        }

        throw new Error('Unknown rendering engine.');
    }

    async function handleDownload() {
        if (!state.isRenderValid) return;
        try {
            const fmt = state.exportFormat;
            const blob = await getCurrentExportBlob(fmt);
            const filename = buildExportFilename(fmt);
            triggerDownloadBlob(blob, filename);
            saveToHistory();
            showToast(`Downloaded ${filename}`, 'success');
        } catch (err) {
            showToast(err.message || 'Download failed', 'error');
        }
    }

    async function handleCopyImage() {
        if (!state.isRenderValid) return;
        try {
            const pngBlob = await getCurrentExportBlob('png');
            if (navigator.clipboard && window.ClipboardItem) {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
                saveToHistory();
                showToast('Code image copied to clipboard!', 'success');
            } else {
                // Fallback: copy raw payload text
                await navigator.clipboard.writeText(state.currentPayload);
                showToast('Image copy unsupported here — copied payload text instead.', 'info');
            }
        } catch (err) {
            try {
                await navigator.clipboard.writeText(state.currentPayload);
                showToast('Clipboard blocked image — copied payload text instead.', 'info');
            } catch {
                showToast('Could not copy to clipboard. Use Download instead.', 'error');
            }
        }
    }

    async function handlePrint() {
        if (!state.isRenderValid) return;
        try {
            const type = CODE_TYPES[state.activeType];
            els.printTitle.textContent = `${type.name}`;
            els.printPayload.textContent = state.currentPayload;
            const pngBlob = await getCurrentExportBlob('png');
            const dataUrl = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = reject;
                reader.readAsDataURL(pngBlob);
            });
            els.printImageWrap.innerHTML = `<img src="${dataUrl}" alt="${escapeHtml(type.name)}" />`;
            // Slight delay so browser finishes decoding before opening print dialog
            setTimeout(() => window.print(), 120);
        } catch {
            showToast('Unable to prepare print preview.', 'error');
        }
    }

    // ---------- History Persistence ----------
    function loadHistory() {
        try {
            const raw = localStorage.getItem(HISTORY_KEY);
            state.history = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(state.history)) state.history = [];
        } catch {
            state.history = [];
        }
        renderHistory();
    }

    function saveToHistory() {
        const type = CODE_TYPES[state.activeType];
        const entry = {
            id: Date.now(),
            typeId: type.id,
            typeName: type.shortName,
            icon: type.icon,
            payloadPreview: state.currentPayload.slice(0, 60),
            values: { ...state.formValues[type.id] },
            fgColor: state.fgColor,
            bgColor: state.bgColor,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        // Deduplicate exact same type + payload
        state.history = state.history.filter(
            h => !(h.typeId === entry.typeId && h.payloadPreview === entry.payloadPreview)
        );
        state.history.unshift(entry);
        state.history = state.history.slice(0, 6);

        try {
            localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history));
        } catch { /* ignore */ }
        renderHistory();
    }

    function renderHistory() {
        els.historyList.innerHTML = '';
        if (state.history.length === 0) {
            els.clearHistoryBtn.classList.add('hidden');
            els.historyList.innerHTML = '<p class="text-[11px] text-slate-400 text-center py-2">Downloaded or copied codes will appear here for quick reuse.</p>';
            return;
        }
        els.clearHistoryBtn.classList.remove('hidden');
        state.history.forEach(item => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'w-full flex items-center gap-2.5 p-2 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-surface-850/60 hover:border-brand-500 transition text-left';
            btn.innerHTML = `
                <span class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-[11px] border border-slate-200 dark:border-slate-700" style="background:${escapeHtml(item.bgColor)};color:${escapeHtml(item.fgColor)}">
                    <i class="${escapeHtml(item.icon)}"></i>
                </span>
                <span class="min-w-0 flex-1">
                    <span class="flex items-center justify-between gap-2">
                        <span class="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">${escapeHtml(item.typeName)}</span>
                        <span class="text-[10px] font-mono text-slate-400 shrink-0">${escapeHtml(item.time)}</span>
                    </span>
                    <span class="block text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">${escapeHtml(item.payloadPreview)}</span>
                </span>
            `;
            btn.addEventListener('click', () => {
                if (!CODE_TYPES[item.typeId]) return;
                state.formValues[item.typeId] = { ...item.values };
                setColors(item.fgColor, item.bgColor);
                selectCodeType(item.typeId);
                showToast(`Restored ${item.typeName}`, 'info');
            });
            els.historyList.appendChild(btn);
        });
    }

    // ---------- Customization Controls Wiring ----------
    function setColors(fg, bg) {
        if (isValidHex(fg)) {
            state.fgColor = fg.toLowerCase();
            els.fgColorPicker.value = state.fgColor;
            els.fgColorHex.value = state.fgColor.toUpperCase();
        }
        if (isValidHex(bg)) {
            state.bgColor = bg.toLowerCase();
            els.bgColorPicker.value = state.bgColor;
            els.bgColorHex.value = state.bgColor.toUpperCase();
        }
        scheduleRender();
    }

    function setLogo(dataUrl, labelText, quickKey = null) {
        state.logoDataUrl = dataUrl || '';
        state.activeQuickIcon = quickKey;

        document.querySelectorAll('.quick-icon-btn').forEach(btn => {
            btn.classList.toggle('active-icon', btn.dataset.quickIcon === quickKey);
        });

        if (state.logoDataUrl) {
            els.logoThumbPreview.src = state.logoDataUrl;
            els.logoThumbPreview.classList.remove('hidden');
            els.logoUploadIcon.classList.add('hidden');
            els.logoUploadLabel.textContent = labelText || 'Logo Applied';
            els.removeLogoBtn.classList.remove('hidden');

            // Recommend / auto-bump ECL to H for reliable scanning with center logo
            if (state.ecl !== 'H') {
                setEcl('H', true);
                els.eclAutoNote.classList.remove('hidden');
            }
        } else {
            els.logoThumbPreview.src = '';
            els.logoThumbPreview.classList.add('hidden');
            els.logoUploadIcon.classList.remove('hidden');
            els.logoUploadLabel.textContent = 'Upload Logo (PNG, JPG, SVG)';
            els.removeLogoBtn.classList.add('hidden');
            els.eclAutoNote.classList.add('hidden');
            els.logoUploadInput.value = '';
        }
        scheduleRender();
    }

    const ECL_LABELS = { L: '7% recovery', M: '15% recovery', Q: '25% recovery', H: '30% recovery' };
    function setEcl(level, silent = false) {
        state.ecl = level;
        els.eclDescLabel.textContent = ECL_LABELS[level] || '';
        els.eclGroup.querySelectorAll('button').forEach(b => {
            b.classList.toggle('active-pill', b.dataset.ecl === level);
        });
        if (!silent) {
            els.eclAutoNote.classList.add('hidden');
            scheduleRender();
        }
    }

    function bindEvents() {
        // Theme toggle
        els.themeToggleBtn.addEventListener('click', () => {
            const isDark = document.documentElement.classList.contains('dark');
            applyTheme(isDark ? 'light' : 'dark');
        });

        // Mobile sidebar drawer
        els.mobileMenuBtn.addEventListener('click', openSidebar);
        els.closeSidebarBtn.addEventListener('click', closeSidebar);
        els.sidebarBackdrop.addEventListener('click', closeSidebar);

        // Category search
        els.typeSearchInput.addEventListener('input', e => renderSidebar(e.target.value));

        // Sample data button
        els.fillSampleBtn.addEventListener('click', () => {
            const type = CODE_TYPES[state.activeType];
            if (type.sample) {
                state.formValues[type.id] = { ...type.sample };
                renderDynamicFields(type);
                scheduleRender();
                showToast(`Loaded sample ${type.shortName} data`, 'info');
            }
        });

        // Copy raw payload button
        els.copyPayloadBtn.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(state.currentPayload || '');
                showToast('Encoded payload copied!', 'success');
            } catch {
                showToast('Failed to copy payload text.', 'error');
            }
        });

        // Color pickers & hex inputs
        els.fgColorPicker.addEventListener('input', e => setColors(e.target.value, state.bgColor));
        els.bgColorPicker.addEventListener('input', e => setColors(state.fgColor, e.target.value));

        els.fgColorHex.addEventListener('input', e => {
            let v = e.target.value.trim();
            if (!v.startsWith('#')) v = '#' + v;
            if (isValidHex(v)) {
                state.fgColor = v.toLowerCase();
                els.fgColorPicker.value = state.fgColor;
                scheduleRender();
            }
        });

        els.bgColorHex.addEventListener('input', e => {
            let v = e.target.value.trim();
            if (!v.startsWith('#')) v = '#' + v;
            if (isValidHex(v)) {
                state.bgColor = v.toLowerCase();
                els.bgColorPicker.value = state.bgColor;
                scheduleRender();
            }
        });

        els.swapColorsBtn.addEventListener('click', () => setColors(state.bgColor, state.fgColor));

        document.querySelectorAll('.color-preset-btn').forEach(btn => {
            btn.addEventListener('click', () => setColors(btn.dataset.fg, btn.dataset.bg));
        });

        // Dot Style & Corner Style
        els.dotStyleGroup.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', () => {
                state.dotStyle = btn.dataset.dot;
                els.dotStyleGroup.querySelectorAll('button').forEach(b => b.classList.toggle('active-pill', b === btn));
                scheduleRender();
            });
        });

        els.cornerStyleGroup.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', () => {
                state.cornerStyle = btn.dataset.corner;
                els.cornerStyleGroup.querySelectorAll('button').forEach(b => b.classList.toggle('active-pill', b === btn));
                scheduleRender();
            });
        });

        // 1D Barcode Options
        els.showBarcodeText.addEventListener('change', e => {
            state.barcodeShowText = e.target.checked;
            scheduleRender();
        });

        els.barcodeHeightSlider.addEventListener('input', e => {
            state.barcodeHeight = Number(e.target.value);
            els.barcodeHeightValue.textContent = `${state.barcodeHeight}px`;
            scheduleRender();
        });

        // Logo Upload & Quick Icons
        els.logoUploadInput.addEventListener('change', e => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            if (file.size > 3 * 1024 * 1024) {
                showToast('Please choose an image smaller than 3 MB.', 'error');
                return;
            }
            const reader = new FileReader();
            reader.onload = () => setLogo(reader.result, file.name, null);
            reader.readAsDataURL(file);
        });

        els.removeLogoBtn.addEventListener('click', () => setLogo('', '', null));

        els.logoSizeSlider.addEventListener('input', e => {
            state.logoSize = Number(e.target.value);
            els.logoSizeValue.textContent = `${state.logoSize}%`;
            scheduleRender();
        });

        document.querySelectorAll('.quick-icon-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const key = btn.dataset.quickIcon;
                if (state.activeQuickIcon === key) {
                    setLogo('', '', null);
                } else {
                    setLogo(QUICK_ICONS[key], `${key.toUpperCase()} Icon`, key);
                }
            });
        });

        // Size Slider
        els.sizeSlider.addEventListener('input', e => {
            state.size = Number(e.target.value);
            els.sizeValueLabel.textContent = `${state.size}px`;
            scheduleRender();
        });

        // ECL Buttons
        els.eclGroup.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', () => setEcl(btn.dataset.ecl));
        });

        // Export Format Tabs
        els.exportFormatGroup.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', () => {
                state.exportFormat = btn.dataset.format;
                els.exportFormatGroup.querySelectorAll('button').forEach(b => b.classList.toggle('active-format', b === btn));
                els.downloadBtnLabel.textContent = `Download ${state.exportFormat.toUpperCase()} Code`;
            });
        });

        // Primary Actions
        els.downloadBtn.addEventListener('click', handleDownload);
        els.copyBtn.addEventListener('click', handleCopyImage);
        els.printBtn.addEventListener('click', handlePrint);

        // Clear History
        els.clearHistoryBtn.addEventListener('click', () => {
            state.history = [];
            try { localStorage.removeItem(HISTORY_KEY); } catch { /* ignore */ }
            renderHistory();
            showToast('Recent history cleared', 'info');
        });

        // Reset Button
        els.resetBtn.addEventListener('click', () => {
            const type = CODE_TYPES[state.activeType];
            state.formValues[type.id] = { ...type.defaults };
            state.dotStyle = 'square';
            state.cornerStyle = 'square';
            state.size = 512;
            state.logoSize = 28;
            state.barcodeShowText = true;
            state.barcodeHeight = 80;

            els.sizeSlider.value = 512;
            els.sizeValueLabel.textContent = '512px';
            els.logoSizeSlider.value = 28;
            els.logoSizeValue.textContent = '28%';
            els.showBarcodeText.checked = true;
            els.barcodeHeightSlider.value = 80;
            els.barcodeHeightValue.textContent = '80px';

            els.dotStyleGroup.querySelectorAll('button').forEach(b => b.classList.toggle('active-pill', b.dataset.dot === 'square'));
            els.cornerStyleGroup.querySelectorAll('button').forEach(b => b.classList.toggle('active-pill', b.dataset.corner === 'square'));

            setEcl('M', true);
            setLogo('', '', null);
            setColors('#0f172a', '#ffffff');
            renderDynamicFields(type);
            scheduleRender();
            showToast('Reset to defaults', 'info');
        });
    }

    // ---------- Boot ----------
    document.addEventListener('DOMContentLoaded', () => {
        cacheDom();
        initTheme();
        loadHistory();
        bindEvents();
        selectCodeType('qr');
    });
})();
