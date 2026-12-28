/* ==========================================================================
   Audio Visualizer Studio — Avee-Style Pro Engine
   Pure Vanilla JS: Web Audio API + HTML5 Canvas + MediaRecorder API
   ========================================================================== */

(() => {
    'use strict';

    const PRESETS = window.AV_PRESETS || [];
    const clonePreset = window.cloneAvPreset || (p => JSON.parse(JSON.stringify(p)));

    // ---------- Application State ----------
    const state = {
        aspect: '16:9',      // '16:9' | '9:16'
        resolution: 720,     // 720 | 1080
        fps: 30,             // 24 | 30 | 60
        fftSize: 1024,
        smoothing: 0.80,
        volume: 0.85,
        muted: false,
        loop: true,

        sourceMode: 'demo',  // 'demo' | 'file'
        isPlaying: false,
        audioFileName: '',
        demoElapsed: 0,
        demoDuration: 180,

        activePresetId: 'neon_cyber_ring',
        activePresetCategory: 'All',
        selectedLayer: 'bass', // 'background' | 'logo' | 'bass' | 'treble' | 'particles' | 'text'
        config: clonePreset(PRESETS[0]),

        // User-uploaded client-side images (never leave the browser)
        images: {
            background: null,
            logo: null,
            bassBarFill: null,
            trebleBarFill: null,
        },

        // Runtime metrics
        bassEnergy: 0,
        trebleEnergy: 0,
        midEnergy: 0,
        logoAngle: 0,
        radarAngle: 0,
        gridOffset: 0,
        rainbowHue: 0,
        isRecording: false,
        recStartTime: 0,
        recBytes: 0,
    };

    const LAYERS = [
        { id: 'background', label: 'Background / Gradient', icon: 'fa-solid fa-image', color: 'text-sky-400' },
        { id: 'particles', label: 'Particles / Dust / Stars', icon: 'fa-solid fa-wand-sparkles', color: 'text-amber-300' },
        { id: 'bass', label: 'Bass Spectrum', icon: 'fa-solid fa-wave-square', color: 'text-cyan-400' },
        { id: 'treble', label: 'Treble Spectrum', icon: 'fa-solid fa-chart-simple', color: 'text-fuchsia-400' },
        { id: 'logo', label: 'Center Logo / Cover Art', icon: 'fa-solid fa-compact-disc', color: 'text-violet-400' },
        { id: 'text', label: 'Title, Progress & Brand', icon: 'fa-solid fa-font', color: 'text-emerald-400' },
    ];

    // ---------- DOM Cache ----------
    const els = {};
    function cacheDom() {
        const ids = [
            'mode16x9Btn', 'mode9x16Btn', 'resolutionSelect', 'fpsSelect',
            'demoBeatBtn', 'audioUploadInput', 'exportVideoBtn', 'exportBtnIcon', 'exportBtnText',
            'recordingBanner', 'recTimer', 'recSizeLabel', 'recProgressBar', 'stopRecordBtn',
            'toggleLeftPanelBtn', 'toggleRightPanelBtn', 'panelBackdrop', 'leftPanel', 'rightPanel',
            'tabPresetsBtn', 'tabLayersBtn', 'presetsView', 'layersView',
            'presetCount', 'presetSearchInput', 'presetFilterChips', 'presetGrid',
            'layerTree', 'fftSizeSelect', 'smoothingSlider', 'smoothingVal',
            'sourceBadge', 'sourceBadgeText', 'activePresetLabel', 'canvasDimLabel',
            'fpsReadout', 'bassPeakReadout', 'treblePeakReadout',
            'canvasStage', 'canvasFrame', 'visualizerCanvas', 'canvasStartHint', 'centerPlayOverlayBtn',
            'currentTimeLabel', 'seekBar', 'durationLabel',
            'playPauseBtn', 'playPauseIcon', 'restartBtn', 'loopBtn',
            'nowPlayingTitle', 'nowPlayingSub',
            'muteBtn', 'volumeIcon', 'volumeSlider', 'snapshotBtn', 'fullscreenBtn',
            'inspectorIcon', 'inspectorTitle', 'inspectorVisibleToggle', 'inspectorBody',
            'resetPresetBtn', 'randomizeBtn',
            'toast', 'toastIcon', 'toastText',
            'audioElement',
        ];
        ids.forEach(id => { els[id] = document.getElementById(id); });
    }

    const canvas = () => els.visualizerCanvas;
    let ctx = null;

    // ---------- Procedural Default Texture for "Image-Filled Bars" Preset ----------
    let defaultBarTexture = null;
    function buildDefaultBarTexture() {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 512;
        const g = c.getContext('2d');
        const grad = g.createLinearGradient(0, 0, 512, 512);
        grad.addColorStop(0, '#ec4899');
        grad.addColorStop(0.35, '#8b5cf6');
        grad.addColorStop(0.68, '#06b6d4');
        grad.addColorStop(1, '#f59e0b');
        g.fillStyle = grad;
        g.fillRect(0, 0, 512, 512);
        // Subtle geometric streaks for clear visual texture masking
        for (let i = 0; i < 18; i++) {
            g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
            g.beginPath();
            g.arc((i * 73) % 512, (i * 131) % 512, 42 + (i % 5) * 18, 0, Math.PI * 2);
            g.fill();
        }
        g.strokeStyle = 'rgba(255,255,255,0.22)';
        g.lineWidth = 4;
        for (let y = 0; y < 512; y += 36) {
            g.beginPath();
            g.moveTo(0, y);
            g.bezierCurveTo(170, y - 24, 340, y + 24, 512, y);
            g.stroke();
        }
        defaultBarTexture = c;
    }

    // ---------- Web Audio API Graph ----------
    let audioCtx = null;
    let analyser = null;
    let gainNode = null;
    let mediaElementSrc = null;
    let mediaStreamDest = null;
    let freqData = new Uint8Array(512);
    let timeData = new Uint8Array(512);

    function ensureAudioContext() {
        if (audioCtx) {
            if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
            return;
        }
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContextClass();

        gainNode = audioCtx.createGain();
        gainNode.gain.value = state.muted ? 0 : state.volume;

        analyser = audioCtx.createAnalyser();
        analyser.fftSize = state.fftSize;
        analyser.smoothingTimeConstant = state.smoothing;

        mediaStreamDest = audioCtx.createMediaStreamDestination();

        gainNode.connect(analyser);
        analyser.connect(audioCtx.destination);
        gainNode.connect(mediaStreamDest);

        freqData = new Uint8Array(analyser.frequencyBinCount);
        timeData = new Uint8Array(analyser.frequencyBinCount);

        // Attach uploaded audio element once
        if (!mediaElementSrc && els.audioElement) {
            try {
                mediaElementSrc = audioCtx.createMediaElementSource(els.audioElement);
                mediaElementSrc.connect(gainNode);
            } catch { /* already connected */ }
        }
    }

    function updateAnalyserSettings() {
        if (!analyser) return;
        analyser.fftSize = state.fftSize;
        analyser.smoothingTimeConstant = state.smoothing;
        freqData = new Uint8Array(analyser.frequencyBinCount);
        timeData = new Uint8Array(analyser.frequencyBinCount);
    }

    // ---------- Built-in Procedural Demo Synth Beat (124 BPM Trap/EDM Groove) ----------
    let demoTimer = null;
    let demoStep = 0;
    let noiseBuffer = null;

    function getNoiseBuffer() {
        if (noiseBuffer || !audioCtx) return noiseBuffer;
        const len = audioCtx.sampleRate * 0.5;
        const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        noiseBuffer = buf;
        return buf;
    }

    function triggerKick(t) {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
        osc.frequency.exponentialRampToValueAtTime(28, t + 0.34);
        g.gain.setValueAtTime(0.95, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
        osc.connect(g);
        g.connect(gainNode);
        osc.start(t);
        osc.stop(t + 0.38);
    }

    function triggerSnare(t) {
        const src = audioCtx.createBufferSource();
        src.buffer = getNoiseBuffer();
        const bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1850, t);
        bp.Q.value = 0.85;
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.42, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        src.connect(bp);
        bp.connect(g);
        g.connect(gainNode);
        src.start(t);
        src.stop(t + 0.2);

        const body = audioCtx.createOscillator();
        const bg = audioCtx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(200, t);
        body.frequency.exponentialRampToValueAtTime(100, t + 0.09);
        bg.gain.setValueAtTime(0.26, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        body.connect(bg);
        bg.connect(gainNode);
        body.start(t);
        body.stop(t + 0.12);
    }

    function triggerHiHat(t, accent = false) {
        const src = audioCtx.createBufferSource();
        src.buffer = getNoiseBuffer();
        const hp = audioCtx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(accent ? 6800 : 8800, t);
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(accent ? 0.18 : 0.09, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + (accent ? 0.09 : 0.04));
        src.connect(hp);
        hp.connect(g);
        g.connect(gainNode);
        src.start(t);
        src.stop(t + 0.1);
    }

    function triggerBassNote(t, freq) {
        const osc = audioCtx.createOscillator();
        const lp = audioCtx.createBiquadFilter();
        const g = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(420, t);
        lp.frequency.exponentialRampToValueAtTime(120, t + 0.22);
        g.gain.setValueAtTime(0.28, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(lp);
        lp.connect(g);
        g.connect(gainNode);
        osc.start(t);
        osc.stop(t + 0.26);
    }

    function triggerSynthPluck(t, freq) {
        const osc = audioCtx.createOscillator();
        const lp = audioCtx.createBiquadFilter();
        const g = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3400, t);
        lp.frequency.exponentialRampToValueAtTime(700, t + 0.2);
        g.gain.setValueAtTime(0.16, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(lp);
        lp.connect(g);
        g.connect(gainNode);
        osc.start(t);
        osc.stop(t + 0.24);
    }

    const BASS_SEQ = [55, 0, 55, 0, 65.41, 0, 49, 0, 55, 0, 55, 0, 73.42, 0, 65.41, 0];
    const ARP_SEQ = [440, 523.25, 659.25, 783.99, 659.25, 523.25, 493.88, 659.25, 440, 523.25, 659.25, 880, 783.99, 659.25, 587.33, 523.25];
    const STEP_MS = (60 / 124 / 4) * 1000; // 16th note @ 124 BPM

    function startDemoSynth() {
        stopDemoSynth();
        ensureAudioContext();
        const runStep = () => {
            if (!state.isPlaying || state.sourceMode !== 'demo') return;
            const t = audioCtx.currentTime + 0.02;
            const s = demoStep % 16;

            if (s === 0 || s === 6 || s === 10 || s === 14) triggerKick(t);
            if (s === 4 || s === 12) triggerSnare(t);
            triggerHiHat(t, s % 4 === 2);
            if (s === 15) triggerHiHat(t + 0.06, false);

            if (BASS_SEQ[s]) triggerBassNote(t, BASS_SEQ[s]);
            if (s % 2 === 0 || s === 11) triggerSynthPluck(t, ARP_SEQ[s]);

            demoStep++;
        };
        runStep();
        demoTimer = setInterval(runStep, STEP_MS);
    }

    function stopDemoSynth() {
        if (demoTimer) {
            clearInterval(demoTimer);
            demoTimer = null;
        }
    }

    // ---------- Playback Controls ----------
    function togglePlay() {
        ensureAudioContext();
        if (state.isPlaying) {
            pauseAudio();
        } else {
            playAudio();
        }
    }

    function playAudio() {
        ensureAudioContext();
        state.isPlaying = true;
        els.canvasStartHint.classList.add('hidden');
        els.playPauseIcon.className = 'fa-solid fa-pause text-xs';

        if (state.sourceMode === 'demo') {
            els.audioElement.pause();
            startDemoSynth();
            els.sourceBadgeText.textContent = 'Demo Synth Live';
        } else {
            stopDemoSynth();
            els.audioElement.loop = state.loop;
            els.audioElement.play().catch(() => {
                showToast('Click Play again to unlock audio playback', 'error');
            });
            els.sourceBadgeText.textContent = 'Audio Playing';
        }
    }

    function pauseAudio() {
        state.isPlaying = false;
        els.playPauseIcon.className = 'fa-solid fa-play text-xs ml-0.5';
        stopDemoSynth();
        els.audioElement.pause();
        els.sourceBadgeText.textContent = state.sourceMode === 'demo' ? 'Demo Beat Paused' : 'Paused';
    }

    function restartAudio() {
        demoStep = 0;
        if (state.sourceMode === 'demo') {
            state.demoElapsed = 0;
        } else {
            els.audioElement.currentTime = 0;
        }
        if (!state.isPlaying) playAudio();
    }

    function formatTime(sec) {
        if (!isFinite(sec) || sec < 0) return '0:00';
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        return `${m}:${String(s).padStart(2, '0')}`;
    }

    // ---------- Toast Notification ----------
    let toastTimer = null;
    function showToast(msg, type = 'success') {
        clearTimeout(toastTimer);
        els.toastText.textContent = msg;
        els.toastIcon.className = type === 'error'
            ? 'fa-solid fa-circle-xmark text-rose-400'
            : type === 'info'
                ? 'fa-solid fa-circle-info text-cyan-400'
                : 'fa-solid fa-circle-check text-emerald-400';
        els.toast.classList.remove('opacity-0', 'translate-y-2', 'pointer-events-none');
        toastTimer = setTimeout(() => {
            els.toast.classList.add('opacity-0', 'translate-y-2', 'pointer-events-none');
        }, 2500);
    }

    // ---------- Canvas Sizing (16:9 YouTube vs 9:16 Reels) ----------
    function updateCanvasResolution() {
        const c = canvas();
        if (state.aspect === '16:9') {
            const h = state.resolution;
            const w = Math.round((h * 16) / 9);
            c.width = w;
            c.height = h;
            els.canvasFrame.classList.add('aspect-16x9');
            els.canvasFrame.classList.remove('aspect-9x16');
        } else {
            const w = state.resolution;
            const h = Math.round((w * 16) / 9);
            c.width = w;
            c.height = h;
            els.canvasFrame.classList.add('aspect-9x16');
            els.canvasFrame.classList.remove('aspect-16x9');
        }
        els.canvasDimLabel.textContent = `${c.width}×${c.height}`;
        els.mode16x9Btn.classList.toggle('active-hdr-tab', state.aspect === '16:9');
        els.mode9x16Btn.classList.toggle('active-hdr-tab', state.aspect === '9:16');
        initParticles();
    }

    // Uniform scale factor relative to 720p base reference
    function getUiScale() {
        const c = canvas();
        return Math.min(c.width, c.height) / 720;
    }

    // ---------- Frequency Analysis Helpers ----------
    const RANGE_HZ = {
        'sub-bass': [20, 95],
        'bass': [20, 250],
        'mid': [250, 2000],
        'treble': [2000, 14000],
        'full': [20, 16000],
    };

    function sampleRangeBins(rangeKey, count) {
        const [minHz, maxHz] = RANGE_HZ[rangeKey] || RANGE_HZ.bass;
        const sr = audioCtx ? audioCtx.sampleRate : 44100;
        const binCount = freqData.length;
        const hzPerBin = (sr / 2) / binCount;

        const startIdx = Math.max(0, Math.floor(minHz / hzPerBin));
        const endIdx = Math.min(binCount - 1, Math.max(startIdx + 2, Math.ceil(maxHz / hzPerBin)));
        const span = Math.max(1, endIdx - startIdx);

        const out = new Float32Array(count);
        for (let i = 0; i < count; i++) {
            const t0 = startIdx + (i / count) * span;
            const t1 = startIdx + ((i + 1) / count) * span;
            const lo = Math.floor(t0);
            const hi = Math.min(binCount - 1, Math.max(lo, Math.floor(t1)));
            let sum = 0;
            let n = 0;
            for (let b = lo; b <= hi; b++) {
                sum += freqData[b];
                n++;
            }
            const raw = n > 0 ? sum / (n * 255) : 0;
            // Gentle perceptual boost for upper frequencies so treble stays lively
            const boost = rangeKey === 'treble' ? 1.45 : rangeKey === 'mid' ? 1.18 : 1.05;
            out[i] = Math.min(1, Math.pow(raw * boost, 1.12));
        }
        return out;
    }

    function updateAudioMetrics() {
        if (analyser && state.isPlaying) {
            analyser.getByteFrequencyData(freqData);
            analyser.getByteTimeDomainData(timeData);
        } else {
            // Soft ambient idle breathing pulse before playback starts
            const t = performance.now() * 0.002;
            for (let i = 0; i < freqData.length; i++) {
                const wave = Math.sin(t + i * 0.11) * 0.5 + 0.5;
                const falloff = Math.exp(-i / (freqData.length * 0.45));
                freqData[i] = Math.floor(22 + wave * 34 * falloff);
            }
            for (let i = 0; i < timeData.length; i++) {
                timeData[i] = Math.floor(128 + Math.sin(t * 2 + i * 0.08) * 14);
            }
        }

        const bassSlice = sampleRangeBins('bass', 12);
        const midSlice = sampleRangeBins('mid', 12);
        const trebleSlice = sampleRangeBins('treble', 12);

        const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
        state.bassEnergy = state.bassEnergy * 0.55 + avg(bassSlice) * 0.45;
        state.midEnergy = state.midEnergy * 0.6 + avg(midSlice) * 0.4;
        state.trebleEnergy = state.trebleEnergy * 0.5 + avg(trebleSlice) * 0.5;

        els.bassPeakReadout.textContent = `B: ${Math.round(state.bassEnergy * 100)}%`;
        els.treblePeakReadout.textContent = `T: ${Math.round(state.trebleEnergy * 100)}%`;
    }

    // ---------- Particle Engine ----------
    let particles = [];
    function initParticles() {
        const cfg = state.config.particles;
        const c = canvas();
        const target = Math.max(0, Math.min(240, Number(cfg.count) || 0));
        particles = [];
        for (let i = 0; i < target; i++) {
            particles.push(createParticle(c.width, c.height, true));
        }
    }

    function createParticle(w, h, randomPos = false) {
        const dir = state.config.particles.direction;
        const angle = Math.random() * Math.PI * 2;
        if (dir === 'radial' || dir === 'hyperspace') {
            const dist = randomPos ? Math.random() * Math.max(w, h) * 0.6 : (10 + Math.random() * 45);
            return {
                x: w / 2 + Math.cos(angle) * dist,
                y: h / 2 + Math.sin(angle) * dist,
                angle,
                dist,
                speed: 0.4 + Math.random() * 1.1,
                size: 0.5 + Math.random() * 1.1,
                alpha: 0.25 + Math.random() * 0.7,
            };
        }
        return {
            x: Math.random() * w,
            y: randomPos ? Math.random() * h : (dir === 'down' ? -10 : h + 10),
            vx: (Math.random() - 0.5) * 0.6,
            speed: 0.5 + Math.random() * 1.0,
            size: 0.5 + Math.random() * 1.1,
            alpha: 0.25 + Math.random() * 0.7,
        };
    }

    function drawParticles(dt, scale) {
        const cfg = state.config.particles;
        if (!cfg.visible || cfg.count <= 0) return;

        const c = canvas();
        const w = c.width;
        const h = c.height;
        if (particles.length !== Number(cfg.count)) initParticles();

        const boost = 1 + state.bassEnergy * (cfg.beatBoost || 2.0);
        const moveScale = cfg.speed * boost * dt * 65 * scale;

        ctx.save();
        ctx.fillStyle = cfg.color || '#67e8f9';
        ctx.shadowColor = cfg.color || '#67e8f9';
        ctx.shadowBlur = (cfg.glow || 0) * scale;

        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            if (cfg.direction === 'radial' || cfg.direction === 'hyperspace') {
                const warp = cfg.direction === 'hyperspace' ? (1 + p.dist / (Math.max(w, h) * 0.45)) : 1;
                p.dist += p.speed * moveScale * warp;
                const prevX = p.x;
                const prevY = p.y;
                p.x = w / 2 + Math.cos(p.angle) * p.dist;
                p.y = h / 2 + Math.sin(p.angle) * p.dist;

                const maxDist = Math.hypot(w, h) * 0.58;
                if (p.dist > maxDist) {
                    particles[i] = createParticle(w, h, false);
                    continue;
                }

                ctx.globalAlpha = Math.min(1, p.alpha * (0.4 + state.bassEnergy * 0.8));
                if (cfg.direction === 'hyperspace') {
                    ctx.strokeStyle = cfg.color || '#e0f2fe';
                    ctx.lineWidth = Math.max(1, cfg.size * p.size * 0.65 * scale);
                    ctx.beginPath();
                    ctx.moveTo(prevX, prevY);
                    ctx.lineTo(p.x, p.y);
                    ctx.stroke();
                } else {
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, Math.max(1, cfg.size * p.size * scale), 0, Math.PI * 2);
                    ctx.fill();
                }
            } else {
                const dirSign = cfg.direction === 'down' ? 1 : -1;
                p.y += dirSign * p.speed * moveScale;
                p.x += p.vx * moveScale * 0.4;
                if (p.y < -20 || p.y > h + 20 || p.x < -20 || p.x > w + 20) {
                    particles[i] = createParticle(w, h, false);
                    continue;
                }
                ctx.globalAlpha = p.alpha;
                if (cfg.direction === 'down' && state.activePresetId === 'lofi_rain') {
                    ctx.strokeStyle = cfg.color;
                    ctx.lineWidth = Math.max(1, 1.4 * scale);
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(p.x + 2 * scale, p.y + 14 * p.size * scale);
                    ctx.stroke();
                } else {
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, Math.max(1, cfg.size * p.size * scale), 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
        ctx.restore();
    }

    // ---------- Drawing Helpers ----------
    function drawCoverImage(img, x, y, w, h) {
        if (!img) return;
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        if (!iw || !ih) return;
        const scale = Math.max(w / iw, h / ih);
        const sw = iw * scale;
        const sh = ih * scale;
        ctx.drawImage(img, x + (w - sw) / 2, y + (h - sh) / 2, sw, sh);
    }

    function roundedRectPath(x, y, w, h, r) {
        const radius = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + w - radius, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
        ctx.lineTo(x + w, y + h - radius);
        ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
        ctx.lineTo(x + radius, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
    }

    function makeLayerStyle(layer, x1, y1, x2, y2, idx = 0, total = 1) {
        if (layer.colorMode === 'solid') return layer.color1;
        if (layer.colorMode === 'rainbow') {
            const hue = (state.rainbowHue + (idx / Math.max(1, total)) * 360) % 360;
            return `hsl(${hue}, 92%, 58%)`;
        }
        const grad = ctx.createLinearGradient(x1, y1, x2, y2);
        grad.addColorStop(0, layer.color1);
        grad.addColorStop(1, layer.color2);
        return grad;
    }

    // ---------- Layer 1: Background & Special Atmosphere ----------
    function drawBackground(dt, scale) {
        const c = canvas();
        const w = c.width;
        const h = c.height;
        const bg = state.config.background;

        ctx.fillStyle = '#050811';
        ctx.fillRect(0, 0, w, h);

        if (!bg.visible) return;

        const zoom = 1 + state.bassEnergy * (bg.beatZoom || 0);
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.scale(zoom, zoom);
        ctx.translate(-w / 2, -h / 2);

        if (state.images.background) {
            ctx.filter = bg.blur > 0 ? `blur(${bg.blur * scale}px)` : 'none';
            drawCoverImage(state.images.background, -24, -24, w + 48, h + 48);
            ctx.filter = 'none';
            ctx.fillStyle = `rgba(0, 0, 0, ${bg.dim})`;
            ctx.fillRect(0, 0, w, h);
        } else {
            const grad = ctx.createLinearGradient(0, 0, w, h);
            grad.addColorStop(0, bg.color1);
            grad.addColorStop(1, bg.color2);
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);

            // Ambient reactive center glow
            const glowR = Math.max(w, h) * (0.38 + state.bassEnergy * 0.14);
            const rg = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, glowR);
            rg.addColorStop(0, bg.glowColor + '44');
            rg.addColorStop(1, 'transparent');
            ctx.fillStyle = rg;
            ctx.fillRect(0, 0, w, h);
        }

        ctx.restore();

        // Optional Preset Special Effects
        const fx = state.config.specialEffect;
        if (fx === 'grid' || bg.showGrid) {
            drawSynthwaveGrid(dt, scale, bg.gridColor || '#ec4899');
        }
        if (fx === 'fireIce') {
            ctx.save();
            const gL = ctx.createRadialGradient(w * 0.25, h * 0.5, 10, w * 0.25, h * 0.5, w * 0.4);
            gL.addColorStop(0, `rgba(249, 115, 22, ${0.18 + state.bassEnergy * 0.16})`);
            gL.addColorStop(1, 'transparent');
            ctx.fillStyle = gL;
            ctx.fillRect(0, 0, w / 2, h);

            const gR = ctx.createRadialGradient(w * 0.75, h * 0.5, 10, w * 0.75, h * 0.5, w * 0.4);
            gR.addColorStop(0, `rgba(6, 182, 212, ${0.18 + state.trebleEnergy * 0.18})`);
            gR.addColorStop(1, 'transparent');
            ctx.fillStyle = gR;
            ctx.fillRect(w / 2, 0, w / 2, h);
            ctx.restore();
        }
        if (fx === 'bassFlash' && state.bassEnergy > 0.35) {
            ctx.save();
            const alpha = Math.min(0.28, (state.bassEnergy - 0.35) * 0.48);
            const flash = ctx.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.65);
            flash.addColorStop(0, `rgba(255, 120, 40, ${alpha})`);
            flash.addColorStop(1, 'transparent');
            ctx.fillStyle = flash;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
        }
        if (fx === 'radarSweep') {
            drawRadarSweep(dt, scale);
        }
        if (fx === 'goldFrame') {
            drawGoldFrame(scale);
        }
    }

    function drawSynthwaveGrid(dt, scale, color) {
        const c = canvas();
        const w = c.width;
        const h = c.height;
        const horizonY = h * 0.56;
        state.gridOffset = (state.gridOffset + dt * (0.45 + state.bassEnergy * 0.9)) % 1;

        ctx.save();
        ctx.strokeStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 8 * scale;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = Math.max(1, 1.5 * scale);

        // Vertical perspective rays
        for (let i = -10; i <= 10; i++) {
            ctx.beginPath();
            ctx.moveTo(w / 2 + i * (w * 0.03), horizonY);
            ctx.lineTo(w / 2 + i * (w * 0.16), h);
            ctx.stroke();
        }
        // Horizontal scrolling depth lines
        for (let i = 0; i < 10; i++) {
            const p = (i + state.gridOffset) / 10;
            const y = horizonY + Math.pow(p, 2.2) * (h - horizonY);
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }
        ctx.restore();
    }

    function drawRadarSweep(dt, scale) {
        const c = canvas();
        const cx = c.width / 2;
        const cy = c.height / 2;
        const maxR = Math.min(c.width, c.height) * 0.4;
        state.radarAngle = (state.radarAngle + dt * (1.2 + state.bassEnergy * 1.1)) % (Math.PI * 2);

        ctx.save();
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.28)';
        ctx.lineWidth = Math.max(1, 1.5 * scale);
        for (let r = 1; r <= 4; r++) {
            ctx.beginPath();
            ctx.arc(cx, cy, (maxR / 4) * r, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(cx - maxR, cy);
        ctx.lineTo(cx + maxR, cy);
        ctx.moveTo(cx, cy - maxR);
        ctx.lineTo(cx, cy + maxR);
        ctx.stroke();

        // Sweep wedge
        ctx.translate(cx, cy);
        ctx.rotate(state.radarAngle);
        const sweepGrad = ctx.createLinearGradient(0, 0, maxR, -maxR * 0.45);
        sweepGrad.addColorStop(0, 'rgba(74, 222, 128, 0.45)');
        sweepGrad.addColorStop(1, 'rgba(74, 222, 128, 0)');
        ctx.fillStyle = sweepGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, maxR, -0.45, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    function drawGoldFrame(scale) {
        const c = canvas();
        const pad = 28 * scale;
        const pulse = state.bassEnergy * 6 * scale;
        ctx.save();
        const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
        grad.addColorStop(0, '#b45309');
        grad.addColorStop(0.5, '#fef08a');
        grad.addColorStop(1, '#d97706');
        ctx.strokeStyle = grad;
        ctx.lineWidth = (3 + pulse * 0.35) * scale;
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = (10 + pulse * 2) * scale;
        ctx.strokeRect(pad, pad, c.width - pad * 2, c.height - pad * 2);
        ctx.lineWidth = 1.2 * scale;
        ctx.strokeRect(pad + 10 * scale, pad + 10 * scale, c.width - (pad + 10 * scale) * 2, c.height - (pad + 10 * scale) * 2);
        ctx.restore();
    }

    // ---------- Layer 2 & 3: Spectrum Renderers (Bass & Treble) ----------
    function drawSpectrumLayer(layer, layerKey, scale) {
        if (!layer.visible) return;
        const c = canvas();
        const w = c.width;
        const h = c.height;
        const cx = w / 2 + (layer.offsetX || 0) * scale;
        const cy = h / 2 + (layer.offsetY || 0) * scale;
        const count = Math.max(16, Math.min(256, Math.round(layer.barCount || 64)));
        const values = sampleRangeBins(layer.range || 'bass', count);
        const energy = layer.range === 'treble' ? state.trebleEnergy : state.bassEnergy;

        ctx.save();
        ctx.globalAlpha = layer.opacity !== undefined ? layer.opacity : 1;
        ctx.translate(cx, cy);
        ctx.rotate(((layer.rotation || 0) * Math.PI) / 180);
        ctx.scale(layer.scale || 1, layer.scale || 1);

        // Special clip handling for Fire & Ice split halves
        const isFireIce = state.config.specialEffect === 'fireIce';
        if (isFireIce && layer.mode === 'ring') {
            ctx.save();
            ctx.beginPath();
            if (layerKey === 'bass') ctx.rect(-w, -h, w, h * 2);
            else ctx.rect(0, -h, w, h * 2);
            ctx.clip();
        }

        const fillImg = layerKey === 'bass'
            ? (state.images.bassBarFill || defaultBarTexture)
            : (state.images.trebleBarFill || defaultBarTexture);

        const useImageMask = layer.colorMode === 'image' && fillImg;

        ctx.shadowColor = layer.color1 || '#22d3ee';
        ctx.shadowBlur = (layer.glow || 0) * scale;

        const rBase = ((layer.radius || 130) + energy * 18) * scale;
        const amp = (layer.amplitude || 140) * scale;
        const bw = Math.max(1, (layer.barWidth || 5) * scale);
        const cr = (layer.cornerRadius || 0) * scale;

        switch (layer.mode) {
            case 'ring':
            case 'mirrorRing':
            case 'spikes':
            case 'dotsRing':
            case 'prism':
            case 'radar':
                drawRadialMode(layer, values, rBase, amp, bw, cr, useImageMask, fillImg, scale);
                break;
            case 'halfCircle':
                drawHalfCircleMode(layer, values, rBase, amp, bw, cr, scale);
                break;
            case 'segmentedBars':
                drawLinearMode(layer, values, amp, bw, cr, true, useImageMask, fillImg, scale);
                break;
            case 'oscilloscope':
                drawOscilloscopeMode(layer, amp, bw, scale);
                break;
            case 'auroraWave':
                drawAuroraMode(layer, values, amp, scale);
                break;
            case 'helix':
                drawHelixMode(layer, values, amp, bw, scale);
                break;
            case 'woofer':
                drawWooferMode(layer, values, rBase, amp, bw, energy, scale);
                break;
            case 'vortex':
                drawVortexMode(layer, values, rBase, amp, bw, scale);
                break;
            case 'linearBars':
            default:
                drawLinearMode(layer, values, amp, bw, cr, false, useImageMask, fillImg, scale);
                break;
        }

        if (isFireIce && layer.mode === 'ring') {
            ctx.restore();
        }
        ctx.restore();
    }

    function drawRadialMode(layer, values, rBase, amp, bw, cr, useImageMask, fillImg, scale) {
        const count = values.length;
        const step = (Math.PI * 2) / count;

        if (useImageMask) {
            ctx.save();
            ctx.beginPath();
            for (let i = 0; i < count; i++) {
                const v = values[i];
                const barLen = Math.max(4 * scale, v * amp);
                const angle = i * step - Math.PI / 2;
                ctx.save();
                ctx.rotate(angle);
                ctx.rect(rBase, -bw / 2, barLen, bw);
                ctx.restore();
            }
            ctx.clip();
            const span = (rBase + amp) * 2;
            drawCoverImage(fillImg, -span / 2, -span / 2, span, span);
            ctx.restore();
            return;
        }

        for (let i = 0; i < count; i++) {
            const v = values[i];
            const barLen = Math.max(3 * scale, v * amp);
            const angle = i * step - Math.PI / 2;
            const style = makeLayerStyle(layer, rBase, 0, rBase + amp, 0, i, count);

            ctx.save();
            ctx.rotate(angle);
            ctx.fillStyle = style;
            ctx.strokeStyle = style;

            if (layer.mode === 'dotsRing') {
                const dotR = Math.max(1.8 * scale, bw * (0.45 + v * 0.55));
                ctx.beginPath();
                ctx.arc(rBase + barLen, 0, dotR, 0, Math.PI * 2);
                ctx.fill();
            } else if (layer.mode === 'spikes' || layer.mode === 'prism') {
                const halfW = layer.mode === 'prism' ? bw * 0.85 : bw * 0.55;
                ctx.beginPath();
                ctx.moveTo(rBase, -halfW);
                ctx.lineTo(rBase + barLen, 0);
                ctx.lineTo(rBase, halfW);
                ctx.closePath();
                ctx.fill();
            } else if (layer.mode === 'radar') {
                if (v > 0.25) {
                    ctx.beginPath();
                    ctx.arc(v * rBase, 0, Math.max(2 * scale, bw * v), 0, Math.PI * 2);
                    ctx.fill();
                }
            } else if (layer.mode === 'mirrorRing') {
                const inward = barLen * 0.42;
                roundedRectPath(rBase - inward, -bw / 2, barLen + inward, bw, cr);
                ctx.fill();
            } else {
                roundedRectPath(rBase, -bw / 2, barLen, bw, cr);
                ctx.fill();
            }
            ctx.restore();
        }
    }

    function drawHalfCircleMode(layer, values, rBase, amp, bw, cr, scale) {
        const count = values.length;
        for (let i = 0; i < count; i++) {
            const v = values[i];
            const barLen = Math.max(4 * scale, v * amp);
            const angle = Math.PI + (i / Math.max(1, count - 1)) * Math.PI;
            ctx.save();
            ctx.rotate(angle);
            ctx.fillStyle = makeLayerStyle(layer, rBase, 0, rBase + amp, 0, i, count);
            roundedRectPath(rBase, -bw / 2, barLen, bw, cr);
            ctx.fill();
            ctx.restore();
        }
    }

    function drawLinearMode(layer, values, amp, bw, cr, segmented, useImageMask, fillImg, scale) {
        const count = values.length;
        const gap = Math.max(1, (layer.barGap || 3) * scale);
        const totalW = count * (bw + gap) - gap;
        const startX = -totalW / 2;

        const barRects = [];
        for (let i = 0; i < count; i++) {
            const v = values[i];
            const barH = Math.max(3 * scale, v * amp);
            const x = startX + i * (bw + gap);
            let y = -barH;
            let h = barH;
            if (layer.mirror === 'down') {
                y = 0;
            } else if (layer.mirror === 'both') {
                y = -barH / 2;
            }
            barRects.push({ x, y, w: bw, h, v, i });
        }

        if (useImageMask) {
            ctx.save();
            ctx.beginPath();
            for (const b of barRects) {
                const rad = Math.min(cr, b.w / 2, b.h / 2);
                ctx.moveTo(b.x + rad, b.y);
                ctx.lineTo(b.x + b.w - rad, b.y);
                ctx.quadraticCurveTo(b.x + b.w, b.y, b.x + b.w, b.y + rad);
                ctx.lineTo(b.x + b.w, b.y + b.h - rad);
                ctx.quadraticCurveTo(b.x + b.w, b.y + b.h, b.x + b.w - rad, b.y + b.h);
                ctx.lineTo(b.x + rad, b.y + b.h);
                ctx.quadraticCurveTo(b.x, b.y + b.h, b.x, b.y + b.h - rad);
                ctx.lineTo(b.x, b.y + rad);
                ctx.quadraticCurveTo(b.x, b.y, b.x + rad, b.y);
            }
            ctx.clip();
            drawCoverImage(fillImg, startX, -amp, totalW, amp * 2);
            ctx.restore();
            return;
        }

        for (const b of barRects) {
            ctx.fillStyle = makeLayerStyle(layer, b.x, b.y + b.h, b.x, b.y, b.i, count);
            if (segmented) {
                const segH = Math.max(4 * scale, 9 * scale);
                const segGap = Math.max(2 * scale, 4 * scale);
                const segCount = Math.max(1, Math.floor(b.h / (segH + segGap)));
                for (let s = 0; s < segCount; s++) {
                    const sy = b.y + b.h - (s + 1) * (segH + segGap) + segGap;
                    if (layer.colorMode === 'rainbow') {
                        const hue = (state.rainbowHue + (b.i / count) * 300 + s * 10) % 360;
                        ctx.fillStyle = `hsl(${hue}, 95%, 56%)`;
                    }
                    roundedRectPath(b.x, sy, b.w, segH, cr);
                    ctx.fill();
                }
            } else {
                roundedRectPath(b.x, b.y, b.w, b.h, cr);
                ctx.fill();
            }
        }
    }

    function drawOscilloscopeMode(layer, amp, bw, scale) {
        const c = canvas();
        const spanW = c.width * 0.88;
        const startX = -spanW / 2;
        const len = Math.min(timeData.length, Math.max(48, layer.barCount || 128));

        ctx.beginPath();
        ctx.strokeStyle = makeLayerStyle(layer, startX, 0, startX + spanW, 0, 0, 1);
        ctx.lineWidth = Math.max(1.5 * scale, bw);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        for (let i = 0; i < len; i++) {
            const idx = Math.floor((i / len) * timeData.length);
            const sample = (timeData[idx] - 128) / 128;
            const x = startX + (i / (len - 1)) * spanW;
            const y = sample * amp;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();
    }

    function drawAuroraMode(layer, values, amp, scale) {
        const c = canvas();
        const spanW = c.width * 1.04;
        const startX = -spanW / 2;
        const bottomY = c.height * 0.48;
        const pts = [];
        for (let i = 0; i < values.length; i++) {
            pts.push({
                x: startX + (i / Math.max(1, values.length - 1)) * spanW,
                y: -values[i] * amp,
            });
        }

        ctx.beginPath();
        ctx.moveTo(startX, bottomY);
        ctx.lineTo(pts[0].x, pts[0].y);
        for (let i = 0; i < pts.length - 1; i++) {
            const mx = (pts[i].x + pts[i + 1].x) / 2;
            const my = (pts[i].y + pts[i + 1].y) / 2;
            ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        ctx.lineTo(startX + spanW, bottomY);
        ctx.closePath();

        ctx.fillStyle = makeLayerStyle(layer, startX, -amp, startX + spanW, bottomY * 0.4, 0, 1);
        ctx.fill();
        ctx.strokeStyle = layer.color1;
        ctx.lineWidth = Math.max(1.5, 2.5 * scale);
        ctx.stroke();
    }

    function drawHelixMode(layer, values, amp, bw, scale) {
        const c = canvas();
        const spanW = c.width * 0.78;
        const startX = -spanW / 2;
        const t = performance.now() * 0.0025;
        const count = values.length;

        ctx.strokeStyle = makeLayerStyle(layer, startX, 0, startX + spanW, 0, 0, 1);
        ctx.lineWidth = Math.max(1.5, bw * 0.65);

        for (let i = 0; i < count; i++) {
            const p = i / Math.max(1, count - 1);
            const x = startX + p * spanW;
            const y = Math.sin(p * Math.PI * 4 + t) * (35 * scale + values[i] * amp);
            ctx.fillStyle = makeLayerStyle(layer, startX, 0, startX + spanW, 0, i, count);
            ctx.beginPath();
            ctx.arc(x, y, Math.max(2 * scale, bw * (0.45 + values[i] * 0.6)), 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function drawWooferMode(layer, values, rBase, amp, bw, energy, scale) {
        // Concentric pulsing speaker cone rings
        const ringCount = 5;
        for (let i = 0; i < ringCount; i++) {
            const r = rBase + i * (18 * scale) + energy * (i + 1) * (10 * scale);
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.strokeStyle = makeLayerStyle(layer, -r, 0, r, 0, i, ringCount);
            ctx.lineWidth = Math.max(2 * scale, (6 - i) * scale * (0.8 + energy * 0.5));
            ctx.globalAlpha = (layer.opacity || 0.9) * (1 - i * 0.16);
            ctx.stroke();
        }
        ctx.globalAlpha = layer.opacity || 0.95;
        // Short radial accent bars
        drawRadialMode({ ...layer, mode: 'ring' }, values, rBase + 10 * scale, amp * 0.55, bw, 4 * scale, false, null, scale);
    }

    function drawVortexMode(layer, values, rBase, amp, bw, scale) {
        const count = values.length;
        const spin = performance.now() * 0.0007;
        for (let i = 0; i < count; i++) {
            const v = values[i];
            const angle = i * 0.34 + spin;
            const r = rBase * 0.55 + (i / count) * amp * 1.15 + v * 36 * scale;
            const x = Math.cos(angle) * r;
            const y = Math.sin(angle) * r;
            ctx.fillStyle = makeLayerStyle(layer, -r, -r, r, r, i, count);
            ctx.beginPath();
            ctx.arc(x, y, Math.max(1.8 * scale, bw * (0.4 + v * 0.95)), 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // ---------- Layer 4: Center Logo / Cover Art ----------
    function drawLogo(dt, scale) {
        const logo = state.config.logo;
        if (!logo.visible) return;
        const c = canvas();
        const cx = c.width / 2 + (logo.offsetX || 0) * scale;
        const cy = c.height / 2 + (logo.offsetY || 0) * scale;

        state.logoAngle = (state.logoAngle + ((logo.rotationSpeed || 0) * Math.PI / 180) * dt) % (Math.PI * 2);
        const pulse = 1 + state.bassEnergy * (logo.beatReact || 0);
        const size = (logo.size || 160) * scale * pulse;
        const half = size / 2;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(state.logoAngle);

        // Glow ring behind shape
        ctx.shadowColor = logo.borderColor || '#22d3ee';
        ctx.shadowBlur = (logo.glowBlur || 0) * scale;

        ctx.beginPath();
        if (logo.shape === 'circle') {
            ctx.arc(0, 0, half, 0, Math.PI * 2);
        } else if (logo.shape === 'rounded') {
            roundedRectPath(-half, -half, size, size, size * 0.18);
        } else {
            ctx.rect(-half, -half, size, size);
        }

        ctx.save();
        ctx.clip();
        if (state.images.logo) {
            drawCoverImage(state.images.logo, -half, -half, size, size);
        } else {
            // Crisp built-in procedural emblem
            const g = ctx.createLinearGradient(-half, -half, half, half);
            g.addColorStop(0, '#0f172a');
            g.addColorStop(1, '#1e1b4b');
            ctx.fillStyle = g;
            ctx.fillRect(-half, -half, size, size);

            // Stylized sound icon inside center circle
            ctx.shadowBlur = 0;
            ctx.fillStyle = logo.borderColor || '#22d3ee';
            const barHeights = [0.24, 0.52, 0.38, 0.62, 0.30];
            const barW = size * 0.08;
            const gap = size * 0.055;
            const totW = barHeights.length * barW + (barHeights.length - 1) * gap;
            barHeights.forEach((bh, i) => {
                const h = size * bh * (0.78 + state.bassEnergy * 0.38);
                roundedRectPath(-totW / 2 + i * (barW + gap), -h / 2, barW, h, barW / 2);
                ctx.fill();
            });
        }
        ctx.restore();

        // Crisp border stroke
        if ((logo.borderWidth || 0) > 0) {
            ctx.strokeStyle = logo.borderColor || '#22d3ee';
            ctx.lineWidth = (logo.borderWidth || 3) * scale;
            ctx.stroke();
        }
        ctx.restore();
    }

    // ---------- Layer 5: Song Title, Artist, Progress Bar & Watermark ----------
    function drawTextAndProgress(scale) {
        const t = state.config.text;
        if (!t.visible) return;
        const c = canvas();
        const cx = c.width / 2 + (t.offsetX || 0) * scale;
        const cy = c.height / 2 + (t.offsetY || 240) * scale;

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const fs = (t.fontSize || 34) * scale;
        if (t.title) {
            ctx.font = `800 ${fs}px Inter, system-ui, sans-serif`;
            ctx.fillStyle = t.color || '#ffffff';
            ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
            ctx.shadowBlur = 12 * scale;
            ctx.fillText(t.title, cx, cy);
        }
        if (t.artist) {
            ctx.font = `500 ${fs * 0.52}px Inter, system-ui, sans-serif`;
            ctx.fillStyle = t.subColor || '#94a3b8';
            ctx.shadowBlur = 6 * scale;
            ctx.fillText(t.artist, cx, cy + fs * 0.85);
        }

        // Progress bar
        if (t.showProgress) {
            const barW = Math.min(c.width * 0.46, 460 * scale);
            const barH = Math.max(3 * scale, 5 * scale);
            const bx = cx - barW / 2;
            const by = cy + fs * 1.48;
            let progress = 0;
            if (state.sourceMode === 'file' && els.audioElement.duration > 0) {
                progress = els.audioElement.currentTime / els.audioElement.duration;
            } else {
                progress = (state.demoElapsed % state.demoDuration) / state.demoDuration;
            }
            progress = Math.max(0, Math.min(1, progress));

            ctx.shadowBlur = 0;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
            roundedRectPath(bx, by, barW, barH, barH / 2);
            ctx.fill();

            ctx.fillStyle = t.progressColor || '#22d3ee';
            ctx.shadowColor = t.progressColor || '#22d3ee';
            ctx.shadowBlur = 10 * scale;
            roundedRectPath(bx, by, Math.max(barH, barW * progress), barH, barH / 2);
            ctx.fill();
        }

        // Channel Watermark
        if (t.showWatermark && t.watermark) {
            ctx.shadowBlur = 6 * scale;
            ctx.textAlign = 'right';
            ctx.font = `700 ${16 * scale}px "JetBrains Mono", monospace`;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
            ctx.fillText(t.watermark, c.width - 26 * scale, c.height - 24 * scale);
        }

        ctx.restore();
    }

    // ---------- Main Render Loop with FPS Limiter ----------
    let lastDrawTime = 0;
    let fpsFrameCount = 0;
    let fpsLastReport = 0;

    function renderFrame(now) {
        requestAnimationFrame(renderFrame);

        const targetInterval = 1000 / Math.max(15, state.fps);
        if (now - lastDrawTime < targetInterval - 1.5) return;

        const dt = Math.min(0.1, (now - lastDrawTime) / 1000 || 0.016);
        lastDrawTime = now;

        // Track FPS readout
        fpsFrameCount++;
        if (now - fpsLastReport >= 500) {
            const fps = Math.round((fpsFrameCount * 1000) / (now - fpsLastReport));
            els.fpsReadout.textContent = `${fps} FPS`;
            fpsFrameCount = 0;
            fpsLastReport = now;
        }

        // Update time / seek bar
        if (state.isPlaying && state.sourceMode === 'demo') {
            state.demoElapsed += dt;
            if (state.demoElapsed >= state.demoDuration) state.demoElapsed = state.loop ? 0 : state.demoDuration;
            els.currentTimeLabel.textContent = formatTime(state.demoElapsed);
            els.durationLabel.textContent = formatTime(state.demoDuration);
            els.seekBar.value = (state.demoElapsed / state.demoDuration) * 100;
        } else if (state.sourceMode === 'file' && isFinite(els.audioElement.duration) && els.audioElement.duration > 0) {
            els.currentTimeLabel.textContent = formatTime(els.audioElement.currentTime);
            els.durationLabel.textContent = formatTime(els.audioElement.duration);
            els.seekBar.value = (els.audioElement.currentTime / els.audioElement.duration) * 100;
        }

        state.rainbowHue = (state.rainbowHue + dt * 52) % 360;
        updateAudioMetrics();

        const scale = getUiScale();
        drawBackground(dt, scale);
        drawParticles(dt, scale);
        drawSpectrumLayer(state.config.bass, 'bass', scale);
        drawSpectrumLayer(state.config.treble, 'treble', scale);
        drawLogo(dt, scale);
        drawTextAndProgress(scale);

        if (state.isRecording) updateRecordingUI();
    }

    // ---------- MediaRecorder Video Export (.webm) ----------
    let mediaRecorder = null;
    let recordedChunks = [];

    function pickBestMimeType() {
        const candidates = [
            'video/webm;codecs=vp9,opus',
            'video/webm;codecs=vp8,opus',
            'video/webm',
        ];
        return candidates.find(m => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
    }

    function toggleRecording() {
        if (state.isRecording) {
            stopRecording();
        } else {
            startRecording();
        }
    }

    function startRecording() {
        if (typeof MediaRecorder === 'undefined') {
            showToast('MediaRecorder is not supported in this browser.', 'error');
            return;
        }
        ensureAudioContext();
        if (!state.isPlaying) playAudio();

        const c = canvas();
        const videoStream = c.captureStream(state.fps);
        const tracks = [...videoStream.getVideoTracks()];
        if (mediaStreamDest) {
            tracks.push(...mediaStreamDest.stream.getAudioTracks());
        }
        const combined = new MediaStream(tracks);

        const mimeType = pickBestMimeType();
        recordedChunks = [];
        state.recBytes = 0;

        try {
            mediaRecorder = new MediaRecorder(combined, mimeType ? { mimeType, videoBitsPerSecond: 6000000 } : undefined);
        } catch (err) {
            showToast('Failed to start video recorder.', 'error');
            return;
        }

        mediaRecorder.ondataavailable = e => {
            if (e.data && e.data.size > 0) {
                recordedChunks.push(e.data);
                state.recBytes += e.data.size;
            }
        };

        mediaRecorder.onstop = () => {
            const blob = new Blob(recordedChunks, { type: mimeType || 'video/webm' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const cleanName = (state.config.text.title || 'visualizer').toLowerCase().replace(/[^a-z0-9]+/g, '-');
            a.href = url;
            a.download = `${cleanName}-${state.aspect.replace(':', 'x')}-${state.resolution}p.webm`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
            showToast(`Exported ${(blob.size / (1024 * 1024)).toFixed(1)} MB WebM video!`, 'success');
        };

        mediaRecorder.start(250);
        state.isRecording = true;
        state.recStartTime = performance.now();
        els.recordingBanner.classList.remove('hidden');
        els.exportBtnIcon.className = 'fa-solid fa-stop text-[10px]';
        els.exportBtnText.textContent = 'Stop';
        showToast('Recording started — press Stop & Save anytime!', 'info');
    }

    function stopRecording() {
        if (!mediaRecorder || !state.isRecording) return;
        state.isRecording = false;
        try { mediaRecorder.stop(); } catch { /* ignore */ }
        els.recordingBanner.classList.add('hidden');
        els.exportBtnIcon.className = 'fa-solid fa-video text-[10px]';
        els.exportBtnText.textContent = 'Export';
    }

    function updateRecordingUI() {
        const elapsed = (performance.now() - state.recStartTime) / 1000;
        els.recTimer.textContent = formatTime(elapsed);
        els.recSizeLabel.textContent = `${(state.recBytes / (1024 * 1024)).toFixed(1)} MB`;
        let pct = (elapsed % 30) / 30 * 100;
        if (state.sourceMode === 'file' && els.audioElement.duration > 0) {
            pct = (els.audioElement.currentTime / els.audioElement.duration) * 100;
        }
        els.recProgressBar.style.width = `${Math.min(100, pct)}%`;
    }

    // ---------- Left Panel: Preset Gallery & Layer Tree ----------
    function renderPresetFilters() {
        const cats = ['All', ...new Set(PRESETS.map(p => p.category))];
        els.presetFilterChips.innerHTML = '';
        cats.forEach(cat => {
            const btn = document.createElement('button');
            btn.type = 'button';
            const active = cat === state.activePresetCategory;
            btn.className = `px-2 py-0.5 rounded-full text-[10px] font-semibold border transition ${
                active
                    ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-300'
                    : 'bg-studio-950 border-slate-800 text-slate-400 hover:text-slate-200'
            }`;
            btn.textContent = cat;
            btn.addEventListener('click', () => {
                state.activePresetCategory = cat;
                renderPresetFilters();
                renderPresetGrid(els.presetSearchInput.value);
            });
            els.presetFilterChips.appendChild(btn);
        });
    }

    function renderPresetGrid(search = '') {
        const q = search.trim().toLowerCase();
        els.presetGrid.innerHTML = '';
        els.presetCount.textContent = PRESETS.length;

        const filtered = PRESETS.filter(p => {
            const matchCat = state.activePresetCategory === 'All' || p.category === state.activePresetCategory;
            const matchQ = !q || p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
            return matchCat && matchQ;
        });

        filtered.forEach((preset, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            const isActive = preset.id === state.activePresetId;
            btn.className = `preset-card ${isActive ? 'active-preset' : ''}`;
            const c1 = preset.previewColors[0] || '#06b6d4';
            const c2 = preset.previewColors[1] || '#8b5cf6';

            btn.innerHTML = `
                <span class="w-9 h-9 rounded-lg shrink-0 flex items-center justify-center text-[11px] font-mono font-bold text-white shadow-inner"
                    style="background: linear-gradient(135deg, ${c1}, ${c2});">
                    ${String(PRESETS.indexOf(preset) + 1).padStart(2, '0')}
                </span>
                <span class="min-w-0 flex-1">
                    <span class="flex items-center justify-between gap-1">
                        <span class="text-[11px] font-bold text-slate-100 truncate">${preset.name}</span>
                        ${preset.recommendedAspect ? `<span class="text-[9px] px-1 rounded bg-fuchsia-500/20 text-fuchsia-300 font-mono">${preset.recommendedAspect}</span>` : ''}
                    </span>
                    <span class="block text-[10px] text-slate-400 truncate">${preset.desc}</span>
                </span>
            `;
            btn.addEventListener('click', () => applyPreset(preset.id));
            els.presetGrid.appendChild(btn);
        });
    }

    function applyPreset(presetId) {
        const preset = PRESETS.find(p => p.id === presetId);
        if (!preset) return;
        const preserveTitle = state.sourceMode === 'file' ? state.config.text.title : preset.text.title;
        state.activePresetId = presetId;
        state.config = clonePreset(preset);
        if (state.sourceMode === 'file') {
            state.config.text.title = preserveTitle;
        }

        if (preset.recommendedAspect && preset.recommendedAspect !== state.aspect) {
            state.aspect = preset.recommendedAspect;
            updateCanvasResolution();
        } else {
            initParticles();
        }

        els.activePresetLabel.textContent = preset.name;
        renderPresetGrid(els.presetSearchInput.value);
        renderLayerTree();
        renderInspector();
        showToast(`Preset: ${preset.name}`, 'info');
    }

    function renderLayerTree() {
        els.layerTree.innerHTML = '';
        LAYERS.forEach(layer => {
            const visible = Boolean(state.config[layer.id].visible);
            const active = state.selectedLayer === layer.id;

            const row = document.createElement('div');
            row.className = `layer-row ${active ? 'active-layer' : ''}`;
            row.innerHTML = `
                <i class="${layer.icon} ${layer.color} text-xs w-4 text-center shrink-0"></i>
                <span class="flex-1 text-xs font-medium truncate ${visible ? 'text-slate-100' : 'text-slate-500 line-through'}">${layer.label}</span>
            `;

            const eyeBtn = document.createElement('button');
            eyeBtn.type = 'button';
            eyeBtn.title = visible ? 'Hide layer' : 'Show layer';
            eyeBtn.className = `w-6 h-6 rounded flex items-center justify-center text-[11px] transition ${visible ? 'text-cyan-400 hover:bg-cyan-500/15' : 'text-slate-500 hover:bg-slate-700/50'}`;
            eyeBtn.innerHTML = `<i class="fa-solid ${visible ? 'fa-eye' : 'fa-eye-slash'}"></i>`;
            eyeBtn.addEventListener('click', e => {
                e.stopPropagation();
                state.config[layer.id].visible = !visible;
                renderLayerTree();
                if (state.selectedLayer === layer.id) els.inspectorVisibleToggle.checked = state.config[layer.id].visible;
            });

            row.appendChild(eyeBtn);
            row.addEventListener('click', () => {
                state.selectedLayer = layer.id;
                renderLayerTree();
                renderInspector();
            });
            els.layerTree.appendChild(row);
        });
    }

    // ---------- Right Panel: Dynamic Layer Inspector Builders ----------
    function makeGroup(title) {
        const g = document.createElement('div');
        g.className = 'insp-group';
        const t = document.createElement('div');
        t.className = 'insp-group-title';
        t.textContent = title;
        g.appendChild(t);
        return g;
    }

    function addSlider(parent, label, value, min, max, step, unit, onChange) {
        const wrap = document.createElement('div');
        wrap.className = 'space-y-1';
        const top = document.createElement('div');
        top.className = 'flex justify-between items-center text-[11px]';
        const lbl = document.createElement('span');
        lbl.className = 'text-slate-300';
        lbl.textContent = label;
        const val = document.createElement('span');
        val.className = 'font-mono text-cyan-400 text-[10px]';
        val.textContent = `${value}${unit}`;
        top.appendChild(lbl);
        top.appendChild(val);

        const input = document.createElement('input');
        input.type = 'range';
        input.className = 'studio-range w-full';
        input.min = min;
        input.max = max;
        input.step = step;
        input.value = value;
        input.addEventListener('input', () => {
            const v = Number(input.value);
            val.textContent = `${v}${unit}`;
            onChange(v);
        });

        wrap.appendChild(top);
        wrap.appendChild(input);
        parent.appendChild(wrap);
    }

    function addSelect(parent, label, value, options, onChange) {
        const wrap = document.createElement('div');
        wrap.className = 'space-y-1';
        const lbl = document.createElement('label');
        lbl.className = 'block text-[11px] text-slate-300';
        lbl.textContent = label;
        const sel = document.createElement('select');
        sel.className = 'insp-select cursor-pointer';
        options.forEach(o => {
            const opt = document.createElement('option');
            opt.value = o.value;
            opt.textContent = o.label;
            if (o.value === value) opt.selected = true;
            sel.appendChild(opt);
        });
        sel.addEventListener('change', () => onChange(sel.value));
        wrap.appendChild(lbl);
        wrap.appendChild(sel);
        parent.appendChild(wrap);
    }

    function addColor(parent, label, value, onChange) {
        const row = document.createElement('div');
        row.className = 'flex items-center justify-between gap-2 text-[11px]';
        const lbl = document.createElement('span');
        lbl.className = 'text-slate-300';
        lbl.textContent = label;
        const input = document.createElement('input');
        input.type = 'color';
        input.className = 'insp-color';
        input.value = value || '#22d3ee';
        input.addEventListener('input', () => onChange(input.value));
        row.appendChild(lbl);
        row.appendChild(input);
        parent.appendChild(row);
    }

    function addText(parent, label, value, onChange, placeholder = '') {
        const wrap = document.createElement('div');
        wrap.className = 'space-y-1';
        const lbl = document.createElement('label');
        lbl.className = 'block text-[11px] text-slate-300';
        lbl.textContent = label;
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'insp-input';
        input.value = value || '';
        input.placeholder = placeholder;
        input.addEventListener('input', () => onChange(input.value));
        wrap.appendChild(lbl);
        wrap.appendChild(input);
        parent.appendChild(wrap);
    }

    function addCheckbox(parent, label, checked, onChange) {
        const row = document.createElement('label');
        row.className = 'flex items-center justify-between gap-2 text-[11px] text-slate-300 cursor-pointer';
        const span = document.createElement('span');
        span.textContent = label;
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.className = 'accent-cyan-500 w-3.5 h-3.5 cursor-pointer';
        input.checked = Boolean(checked);
        input.addEventListener('change', () => onChange(input.checked));
        row.appendChild(span);
        row.appendChild(input);
        parent.appendChild(row);
    }

    function addImageUpload(parent, label, currentImg, onLoad, onClear) {
        const wrap = document.createElement('div');
        wrap.className = 'space-y-1.5';
        const lbl = document.createElement('label');
        lbl.className = 'insp-upload-btn';
        lbl.innerHTML = `<i class="fa-solid fa-image text-[11px]"></i><span>${label}</span>`;
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.className = 'hidden';
        input.addEventListener('change', e => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                const img = new Image();
                img.onload = () => {
                    onLoad(img);
                    renderInspector();
                    showToast('Image loaded locally!', 'success');
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
        lbl.appendChild(input);
        wrap.appendChild(lbl);

        if (currentImg) {
            const clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.className = 'w-full py-1 rounded text-[10px] font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/25 hover:bg-rose-500/20 transition';
            clearBtn.innerHTML = '<i class="fa-solid fa-trash-can mr-1"></i>Remove Uploaded Image';
            clearBtn.addEventListener('click', () => {
                onClear();
                renderInspector();
            });
            wrap.appendChild(clearBtn);
        }
        parent.appendChild(wrap);
    }

    function renderInspector() {
        const meta = LAYERS.find(l => l.id === state.selectedLayer) || LAYERS[2];
        const cfg = state.config[meta.id];
        els.inspectorIcon.className = `${meta.icon} ${meta.color} text-xs`;
        els.inspectorTitle.textContent = meta.label;
        els.inspectorVisibleToggle.checked = Boolean(cfg.visible);
        els.inspectorBody.innerHTML = '';

        if (meta.id === 'bass' || meta.id === 'treble') {
            renderSpectrumInspector(meta.id, cfg);
        } else if (meta.id === 'background') {
            renderBackgroundInspector(cfg);
        } else if (meta.id === 'logo') {
            renderLogoInspector(cfg);
        } else if (meta.id === 'particles') {
            renderParticlesInspector(cfg);
        } else if (meta.id === 'text') {
            renderTextInspector(cfg);
        }
    }

    function renderSpectrumInspector(layerKey, cfg) {
        const gMode = makeGroup('Shape & Frequency');
        addSelect(gMode, 'Visualizer Style', cfg.mode, [
            { value: 'ring', label: 'Circular Ring' },
            { value: 'mirrorRing', label: 'Mirror Ring (Trap Nation)' },
            { value: 'spikes', label: 'Radial Spikes (Dhumal)' },
            { value: 'dotsRing', label: 'Floating Dots Ring (NCS)' },
            { value: 'prism', label: 'Shattered Prism Triangles' },
            { value: 'halfCircle', label: 'Half-Circle Horizon' },
            { value: 'linearBars', label: 'Linear Horizontal Bars' },
            { value: 'segmentedBars', label: 'Segmented RGB LED Bars' },
            { value: 'oscilloscope', label: 'Oscilloscope Waveform' },
            { value: 'auroraWave', label: 'Liquid Aurora Wave' },
            { value: 'helix', label: 'Double Helix Sine Wave' },
            { value: 'radar', label: 'Radar Frequency Blips' },
            { value: 'woofer', label: 'Boombox Woofer Cone' },
            { value: 'vortex', label: 'Galaxy Spiral Vortex' },
        ], v => { cfg.mode = v; });

        addSelect(gMode, 'Frequency Band', cfg.range, [
            { value: 'sub-bass', label: 'Sub-Bass (20–95 Hz)' },
            { value: 'bass', label: 'Bass (20–250 Hz)' },
            { value: 'mid', label: 'Mid (250–2000 Hz)' },
            { value: 'treble', label: 'Treble (2–14 kHz)' },
            { value: 'full', label: 'Full Spectrum' },
        ], v => { cfg.range = v; });

        addSelect(gMode, 'Mirror Direction', cfg.mirror, [
            { value: 'up', label: 'Up Only' },
            { value: 'down', label: 'Down Only' },
            { value: 'both', label: 'Both (Mirrored)' },
        ], v => { cfg.mirror = v; });
        els.inspectorBody.appendChild(gMode);

        const gGeo = makeGroup('Bars & Geometry');
        addSlider(gGeo, 'Bar Count', cfg.barCount, 16, 256, 2, '', v => { cfg.barCount = v; });
        addSlider(gGeo, 'Bar Width', cfg.barWidth, 1, 24, 1, 'px', v => { cfg.barWidth = v; });
        addSlider(gGeo, 'Bar Gap', cfg.barGap, 0, 16, 1, 'px', v => { cfg.barGap = v; });
        addSlider(gGeo, 'Corner Radius', cfg.cornerRadius, 0, 16, 1, 'px', v => { cfg.cornerRadius = v; });
        addSlider(gGeo, 'Amplitude / Height', cfg.amplitude, 20, 420, 5, 'px', v => { cfg.amplitude = v; });
        addSlider(gGeo, 'Ring Radius', cfg.radius, 40, 320, 4, 'px', v => { cfg.radius = v; });
        els.inspectorBody.appendChild(gGeo);

        const gPos = makeGroup('Position & Transform');
        addSlider(gPos, 'Offset X', cfg.offsetX, -500, 500, 5, 'px', v => { cfg.offsetX = v; });
        addSlider(gPos, 'Offset Y', cfg.offsetY, -500, 500, 5, 'px', v => { cfg.offsetY = v; });
        addSlider(gPos, 'Rotation Angle', cfg.rotation, -180, 180, 5, '°', v => { cfg.rotation = v; });
        addSlider(gPos, 'Scale', cfg.scale, 0.3, 2.0, 0.05, '×', v => { cfg.scale = v; });
        els.inspectorBody.appendChild(gPos);

        const gCol = makeGroup('Color & Image Fill');
        addSelect(gCol, 'Fill Mode', cfg.colorMode, [
            { value: 'solid', label: 'Solid Color' },
            { value: 'gradient', label: 'Dual Gradient' },
            { value: 'rainbow', label: 'Rainbow Cycle' },
            { value: 'image', label: 'Image Mask Inside Bars' },
        ], v => { cfg.colorMode = v; renderInspector(); });

        if (cfg.colorMode === 'image') {
            const imgKey = layerKey === 'bass' ? 'bassBarFill' : 'trebleBarFill';
            addImageUpload(gCol, 'Upload Bar Texture Image', state.images[imgKey], img => {
                state.images[imgKey] = img;
            }, () => {
                state.images[imgKey] = null;
            });
        } else {
            addColor(gCol, 'Primary Color', cfg.color1, v => { cfg.color1 = v; });
            if (cfg.colorMode === 'gradient') {
                addColor(gCol, 'Secondary Color', cfg.color2, v => { cfg.color2 = v; });
            }
        }
        addSlider(gCol, 'Glow / Shadow Blur', cfg.glow, 0, 48, 1, 'px', v => { cfg.glow = v; });
        addSlider(gCol, 'Opacity', cfg.opacity, 0.1, 1.0, 0.05, '', v => { cfg.opacity = v; });
        els.inspectorBody.appendChild(gCol);
    }

    function renderBackgroundInspector(cfg) {
        const gImg = makeGroup('Custom Background Image');
        addImageUpload(gImg, 'Upload Background Photo', state.images.background, img => {
            state.images.background = img;
        }, () => {
            state.images.background = null;
        });
        addSlider(gImg, 'Blur Amount', cfg.blur, 0, 28, 1, 'px', v => { cfg.blur = v; });
        addSlider(gImg, 'Darkness Overlay', cfg.dim, 0, 0.92, 0.04, '', v => { cfg.dim = v; });
        addSlider(gImg, 'Beat-Zoom Shake', cfg.beatZoom, 0, 0.25, 0.01, '', v => { cfg.beatZoom = v; });
        els.inspectorBody.appendChild(gImg);

        const gGrad = makeGroup('Gradient & Atmosphere');
        addColor(gGrad, 'Gradient Start', cfg.color1, v => { cfg.color1 = v; });
        addColor(gGrad, 'Gradient End', cfg.color2, v => { cfg.color2 = v; });
        addColor(gGrad, 'Center Glow Color', cfg.glowColor, v => { cfg.glowColor = v; });
        addCheckbox(gGrad, 'Retro Synthwave Grid', cfg.showGrid, v => { cfg.showGrid = v; });
        els.inspectorBody.appendChild(gGrad);
    }

    function renderLogoInspector(cfg) {
        const gImg = makeGroup('Center Logo / Cover Art');
        addImageUpload(gImg, 'Upload Artist Photo / Logo', state.images.logo, img => {
            state.images.logo = img;
        }, () => {
            state.images.logo = null;
        });
        addSelect(gImg, 'Crop Shape', cfg.shape, [
            { value: 'circle', label: 'Circle' },
            { value: 'rounded', label: 'Rounded Square' },
            { value: 'square', label: 'Sharp Square' },
        ], v => { cfg.shape = v; });
        addSlider(gImg, 'Size', cfg.size, 50, 420, 5, 'px', v => { cfg.size = v; });
        addSlider(gImg, 'Offset X', cfg.offsetX, -450, 450, 5, 'px', v => { cfg.offsetX = v; });
        addSlider(gImg, 'Offset Y', cfg.offsetY, -450, 450, 5, 'px', v => { cfg.offsetY = v; });
        els.inspectorBody.appendChild(gImg);

        const gMotion = makeGroup('Motion & Border');
        addSlider(gMotion, 'Bass-React Scale', cfg.beatReact, 0, 0.6, 0.02, '', v => { cfg.beatReact = v; });
        addSlider(gMotion, 'Spin Speed', cfg.rotationSpeed, -90, 90, 2, '°/s', v => { cfg.rotationSpeed = v; });
        addColor(gMotion, 'Border / Glow Color', cfg.borderColor, v => { cfg.borderColor = v; });
        addSlider(gMotion, 'Border Width', cfg.borderWidth, 0, 14, 1, 'px', v => { cfg.borderWidth = v; });
        addSlider(gMotion, 'Glow Blur', cfg.glowBlur, 0, 50, 2, 'px', v => { cfg.glowBlur = v; });
        els.inspectorBody.appendChild(gMotion);
    }

    function renderParticlesInspector(cfg) {
        const g = makeGroup('Particle Physics');
        addSlider(g, 'Particle Count', cfg.count, 0, 220, 5, '', v => { cfg.count = v; initParticles(); });
        addSelect(g, 'Direction', cfg.direction, [
            { value: 'radial', label: 'Radial Outward (Trap)' },
            { value: 'hyperspace', label: 'Hyperspace Warp Streaks' },
            { value: 'up', label: 'Float Up (Sparks)' },
            { value: 'down', label: 'Fall Down (Rain / Snow)' },
        ], v => { cfg.direction = v; initParticles(); });
        addSlider(g, 'Base Speed', cfg.speed, 0.1, 5.0, 0.1, '×', v => { cfg.speed = v; });
        addSlider(g, 'Beat Boost Multiplier', cfg.beatBoost, 0, 6.0, 0.2, '×', v => { cfg.beatBoost = v; });
        addSlider(g, 'Particle Size', cfg.size, 1, 8, 0.2, 'px', v => { cfg.size = v; });
        addSlider(g, 'Glow Blur', cfg.glow, 0, 32, 1, 'px', v => { cfg.glow = v; });
        addColor(g, 'Color', cfg.color, v => { cfg.color = v; });
        els.inspectorBody.appendChild(g);
    }

    function renderTextInspector(cfg) {
        const g = makeGroup('Song Title & Branding');
        addText(g, 'Song Title', cfg.title, v => { cfg.title = v; }, 'Enter track title');
        addText(g, 'Artist / Subtitle', cfg.artist, v => { cfg.artist = v; }, 'Enter artist name');
        addSlider(g, 'Font Size', cfg.fontSize, 16, 72, 2, 'px', v => { cfg.fontSize = v; });
        addColor(g, 'Title Color', cfg.color, v => { cfg.color = v; });
        addColor(g, 'Subtitle Color', cfg.subColor, v => { cfg.subColor = v; });
        addSlider(g, 'Offset X', cfg.offsetX, -450, 450, 5, 'px', v => { cfg.offsetX = v; });
        addSlider(g, 'Offset Y', cfg.offsetY, -450, 450, 5, 'px', v => { cfg.offsetY = v; });
        els.inspectorBody.appendChild(g);

        const gExtra = makeGroup('Progress Bar & Watermark');
        addCheckbox(gExtra, 'Show Audio Progress Bar', cfg.showProgress, v => { cfg.showProgress = v; });
        addColor(gExtra, 'Progress Color', cfg.progressColor, v => { cfg.progressColor = v; });
        addCheckbox(gExtra, 'Show Channel Handle', cfg.showWatermark, v => { cfg.showWatermark = v; });
        addText(gExtra, 'Channel Handle', cfg.watermark, v => { cfg.watermark = v; }, '@NMusicBay');
        els.inspectorBody.appendChild(gExtra);
    }

    // ---------- Event Binding ----------
    function bindEvents() {
        // Aspect Ratio / Resolution / FPS
        els.mode16x9Btn.addEventListener('click', () => {
            state.aspect = '16:9';
            updateCanvasResolution();
        });
        els.mode9x16Btn.addEventListener('click', () => {
            state.aspect = '9:16';
            updateCanvasResolution();
        });
        els.resolutionSelect.addEventListener('change', e => {
            state.resolution = Number(e.target.value);
            updateCanvasResolution();
        });
        els.fpsSelect.addEventListener('change', e => {
            state.fps = Number(e.target.value);
            showToast(`Target FPS set to ${state.fps}`, 'info');
        });

        // Audio Sources
        els.demoBeatBtn.addEventListener('click', () => {
            state.sourceMode = 'demo';
            els.nowPlayingTitle.textContent = 'Midnight Pulse (Demo Synth)';
            els.nowPlayingSub.textContent = '124 BPM Trap Beat • Built-in Generator';
            playAudio();
        });

        els.audioUploadInput.addEventListener('change', e => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            ensureAudioContext();
            const url = URL.createObjectURL(file);
            els.audioElement.src = url;
            state.sourceMode = 'file';
            state.audioFileName = file.name.replace(/\.[^/.]+$/, '');
            state.config.text.title = state.audioFileName;
            els.nowPlayingTitle.textContent = state.audioFileName;
            els.nowPlayingSub.textContent = `Local File • ${(file.size / (1024 * 1024)).toFixed(1)} MB`;
            if (state.selectedLayer === 'text') renderInspector();
            playAudio();
            showToast(`Loaded: ${file.name}`, 'success');
        });

        // Transport Controls
        els.playPauseBtn.addEventListener('click', togglePlay);
        els.centerPlayOverlayBtn.addEventListener('click', togglePlay);
        els.restartBtn.addEventListener('click', restartAudio);
        els.loopBtn.addEventListener('click', () => {
            state.loop = !state.loop;
            els.audioElement.loop = state.loop;
            els.loopBtn.className = state.loop
                ? 'w-8 h-8 rounded-lg border border-cyan-500/50 bg-cyan-500/15 text-cyan-300 transition flex items-center justify-center shrink-0'
                : 'w-8 h-8 rounded-lg border border-slate-700/80 bg-studio-800 text-slate-500 transition flex items-center justify-center shrink-0';
        });

        els.seekBar.addEventListener('input', e => {
            const pct = Number(e.target.value) / 100;
            if (state.sourceMode === 'file' && isFinite(els.audioElement.duration)) {
                els.audioElement.currentTime = pct * els.audioElement.duration;
            } else {
                state.demoElapsed = pct * state.demoDuration;
            }
        });

        els.volumeSlider.addEventListener('input', e => {
            state.volume = Number(e.target.value);
            state.muted = state.volume === 0;
            if (gainNode) gainNode.gain.value = state.volume;
            els.volumeIcon.className = state.muted
                ? 'fa-solid fa-volume-xmark text-xs text-rose-400'
                : 'fa-solid fa-volume-high text-xs';
        });

        els.muteBtn.addEventListener('click', () => {
            state.muted = !state.muted;
            if (gainNode) gainNode.gain.value = state.muted ? 0 : state.volume;
            els.volumeIcon.className = state.muted
                ? 'fa-solid fa-volume-xmark text-xs text-rose-400'
                : 'fa-solid fa-volume-high text-xs';
        });

        els.audioElement.addEventListener('ended', () => {
            if (!state.loop) {
                pauseAudio();
                if (state.isRecording) stopRecording();
            }
        });

        // Snapshot PNG & Fullscreen
        els.snapshotBtn.addEventListener('click', () => {
            const link = document.createElement('a');
            link.download = `visualizer-frame-${Date.now()}.png`;
            link.href = canvas().toDataURL('image/png');
            link.click();
            showToast('Frame snapshot saved as PNG!', 'success');
        });

        els.fullscreenBtn.addEventListener('click', () => {
            if (!document.fullscreenElement) {
                els.canvasStage.requestFullscreen?.().catch(() => {});
            } else {
                document.exitFullscreen?.().catch(() => {});
            }
        });

        // Export Video Recording
        els.exportVideoBtn.addEventListener('click', toggleRecording);
        els.stopRecordBtn.addEventListener('click', stopRecording);

        // Left Panel Tabs & Search
        els.tabPresetsBtn.addEventListener('click', () => {
            els.tabPresetsBtn.classList.add('active-left-tab');
            els.tabLayersBtn.classList.remove('active-left-tab');
            els.presetsView.classList.remove('hidden');
            els.layersView.classList.add('hidden');
        });
        els.tabLayersBtn.addEventListener('click', () => {
            els.tabLayersBtn.classList.add('active-left-tab');
            els.tabPresetsBtn.classList.remove('active-left-tab');
            els.layersView.classList.remove('hidden');
            els.presetsView.classList.add('hidden');
            renderLayerTree();
        });
        els.presetSearchInput.addEventListener('input', e => renderPresetGrid(e.target.value));

        // FFT & Smoothing
        els.fftSizeSelect.addEventListener('change', e => {
            state.fftSize = Number(e.target.value);
            updateAnalyserSettings();
        });
        els.smoothingSlider.addEventListener('input', e => {
            state.smoothing = Number(e.target.value);
            els.smoothingVal.textContent = state.smoothing.toFixed(2);
            updateAnalyserSettings();
        });

        // Inspector Header Toggle
        els.inspectorVisibleToggle.addEventListener('change', e => {
            state.config[state.selectedLayer].visible = e.target.checked;
            renderLayerTree();
        });

        els.resetPresetBtn.addEventListener('click', () => applyPreset(state.activePresetId));
        els.randomizeBtn.addEventListener('click', () => {
            const p = PRESETS[Math.floor(Math.random() * PRESETS.length)];
            applyPreset(p.id);
        });

        // Mobile Drawer Controls
        const closeMobilePanels = () => {
            els.leftPanel.classList.add('-translate-x-full');
            els.rightPanel.classList.add('translate-x-full');
            els.panelBackdrop.classList.add('hidden');
        };
        els.toggleLeftPanelBtn.addEventListener('click', () => {
            els.rightPanel.classList.add('translate-x-full');
            els.leftPanel.classList.toggle('-translate-x-full');
            els.panelBackdrop.classList.toggle('hidden', els.leftPanel.classList.contains('-translate-x-full'));
        });
        els.toggleRightPanelBtn.addEventListener('click', () => {
            els.leftPanel.classList.add('-translate-x-full');
            els.rightPanel.classList.toggle('translate-x-full');
            els.panelBackdrop.classList.toggle('hidden', els.rightPanel.classList.contains('translate-x-full'));
        });
        els.panelBackdrop.addEventListener('click', closeMobilePanels);

        // Spacebar Play/Pause shortcut
        document.addEventListener('keydown', e => {
            if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
                e.preventDefault();
                togglePlay();
            }
        });
    }

    // ---------- Boot ----------
    document.addEventListener('DOMContentLoaded', () => {
        cacheDom();
        ctx = canvas().getContext('2d');
        buildDefaultBarTexture();
        renderPresetFilters();
        renderPresetGrid();
        renderLayerTree();
        renderInspector();
        updateCanvasResolution();
        bindEvents();
        requestAnimationFrame(renderFrame);
    });
})();
