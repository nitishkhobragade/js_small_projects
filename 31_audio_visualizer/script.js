/* ==========================================================================
   NMusicBay Audio Visualizer Studio — Avee / Poweramp Pro Engine
   Author: Nitish Khobragade | Company: NMusicBay
   Pure Vanilla JS: Web Audio API + HTML5 Canvas + MediaRecorder API
   Features: 56+ Presets, Twin Circles, Measure Rot/Scale/Pos (13 Avee modes),
             JukeBox Multi-Song Mode, Preset/Bars Shuffle, Eco Mobile Perf,
             Copyright Metadata Sidecar, WebM Video Export
   ========================================================================== */

(() => {
    'use strict';

    const PRESETS = window.AV_PRESETS || [];
    const MEASURE_OPTIONS = window.AV_MEASURE_OPTIONS || [{ value: 'Nothing', label: 'Nothing' }];
    const clonePreset = window.cloneAvPreset || (p => JSON.parse(JSON.stringify(p)));

    // Auto-detect mobile / lower-power device for smooth out-of-the-box FPS
    const IS_MOBILE_HINT = window.innerWidth < 768 || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

    // ---------- Application State ----------
    const state = {
        aspect: '16:9',
        resolution: 720,
        fps: 30,
        perfMode: IS_MOBILE_HINT ? 'eco' : 'balanced', // 'eco' | 'balanced' | 'ultra'
        fftSize: IS_MOBILE_HINT ? 512 : 1024,
        smoothing: 0.80,
        volume: 0.85,
        muted: false,
        loop: true,

        // Audio source & JukeBox playlist
        sourceMode: 'demo', // 'demo' | 'file'
        isPlaying: false,
        audioFileName: '',
        demoElapsed: 0,
        demoDuration: 180,
        jukebox: [],        // Array of { id, name, url, size, duration }
        jukeboxIndex: -1,
        jukeboxAutoPlay: true,

        // Visual Shuffle mode (works for single track AND JukeBox!)
        shuffleMode: 'single',      // 'single' | 'presets' | 'bars'
        shuffleInterval: '20',      // '10' | '20' | '30' | '60' | 'track'
        shuffleElapsed: 0,

        activePresetId: PRESETS[0] ? PRESETS[0].id : 'winged_halo',
        activePresetCategory: 'All',
        selectedLayer: 'bass',
        config: clonePreset(PRESETS[0]),

        images: {
            background: null,
            logo: null,
            bassBarFill: null,
            trebleBarFill: null,
        },

        // Real-time audio & animation state
        bassEnergy: 0,
        prevBassEnergy: 0,
        beatPulse: 0,
        beatTrigger: 0,
        trebleEnergy: 0,
        midEnergy: 0,
        totalTime: 0,
        playTime: 0,
        radarAngle: 0,
        gridOffset: 0,
        rainbowHue: 0,

        // Video Recording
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

    const BAR_MODES = [
        'ring', 'mirrorRing', 'spikes', 'dotsRing', 'prism', 'halfCircle',
        'linearBars', 'segmentedBars', 'oscilloscope', 'auroraWave', 'helix',
        'woofer', 'vortex', 'wingedHalo', 'twinRings', 'twinBars', 'twinSpikes',
        'twinCatEars', 'catEars',
    ];

    const SHUFFLE_PALETTES = [
        ['#06b6d4', '#8b5cf6'], ['#ec4899', '#facc15'], ['#22c55e', '#06b6d4'],
        ['#f97316', '#ef4444'], ['#38bdf8', '#e879f9'], ['#fbbf24', '#fb7185'],
        ['#14b8a6', '#6366f1'], ['#ffffff', '#38bdf8'], ['#a855f7', '#22d3ee'],
    ];

    // ---------- DOM Cache ----------
    const els = {};
    function cacheDom() {
        const ids = [
            'mode16x9Btn', 'mode9x16Btn', 'resolutionSelect', 'fpsSelect', 'perfModeSelect',
            'demoBeatBtn', 'audioUploadInput', 'exportVideoBtn', 'exportBtnIcon', 'exportBtnText',
            'recordingBanner', 'recTimer', 'recSizeLabel', 'recProgressBar', 'stopRecordBtn',
            'toggleLeftPanelBtn', 'toggleRightPanelBtn', 'closeLeftPanelBtn', 'closeRightPanelBtn',
            'panelBackdrop', 'leftPanel', 'rightPanel',
            'tabPresetsBtn', 'tabJukeboxBtn', 'tabLayersBtn',
            'presetsView', 'jukeboxView', 'layersView',
            'presetCount', 'jukeboxCount', 'presetSearchInput', 'presetFilterChips', 'presetGrid',
            'shuffleModeSelect', 'shuffleIntervalSelect',
            'jukeboxAddInput', 'jukeboxClearBtn', 'jukeboxAutoPlayToggle', 'jukeboxTotalDur', 'jukeboxList',
            'layerTree', 'fftSizeSelect', 'smoothingSlider', 'smoothingVal',
            'sourceBadge', 'sourceBadgeText', 'activePresetLabel', 'canvasDimLabel',
            'fpsReadout', 'bassPeakReadout', 'treblePeakReadout',
            'canvasStage', 'canvasFrame', 'visualizerCanvas', 'canvasStartHint', 'centerPlayOverlayBtn',
            'currentTimeLabel', 'seekBar', 'durationLabel',
            'prevTrackBtn', 'nextTrackBtn', 'skipBackBtn', 'skipFwdBtn',
            'playPauseBtn', 'playPauseIcon', 'loopBtn',
            'nowPlayingTitle', 'nowPlayingSub',
            'muteBtn', 'volumeIcon', 'volumeSlider', 'snapshotBtn', 'fullscreenBtn',
            'inspectorLayerRail', 'inspectorIcon', 'inspectorTitle', 'inspectorVisibleToggle', 'inspectorBody',
            'resetPresetBtn', 'randomizeBtn',
            'exportModal', 'closeExportModalBtn', 'cancelExportBtn', 'confirmExportBtn',
            'expFileName', 'expPresetSize', 'expFps', 'expBitrate', 'expCodec', 'expIncludeAudio',
            'expSaveMetaSidecar', 'copyMetadataBtn',
            'metaAuthor', 'metaCompany', 'metaAlbumArtist', 'metaCopyright', 'metaYear', 'metaGenre', 'metaComment',
            'toast', 'toastIcon', 'toastText',
            'audioElement',
        ];
        ids.forEach(id => { els[id] = document.getElementById(id); });
    }

    const canvas = () => els.visualizerCanvas;
    let ctx = null;

    // Helper: scale glow blur by Performance Mode (Eco eliminates heavy Android blur lag!)
    function glowPx(amount, scale) {
        if (state.perfMode === 'eco') return 0;
        const mult = state.perfMode === 'balanced' ? 0.58 : 1.0;
        return Math.max(0, amount * mult * scale);
    }

    // ---------- Procedural Default Texture for Image-Filled Modes ----------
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
        for (let i = 0; i < 16; i++) {
            g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
            g.beginPath();
            g.arc((i * 73) % 512, (i * 131) % 512, 42 + (i % 5) * 18, 0, Math.PI * 2);
            g.fill();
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

    // ---------- Built-in Procedural Demo Synth Beat (124 BPM) ----------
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
        osc.connect(g); g.connect(gainNode);
        osc.start(t); osc.stop(t + 0.38);
    }

    function triggerSnare(t) {
        const src = audioCtx.createBufferSource();
        src.buffer = getNoiseBuffer();
        const bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.setValueAtTime(1850, t); bp.Q.value = 0.85;
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.4, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        src.connect(bp); bp.connect(g); g.connect(gainNode);
        src.start(t); src.stop(t + 0.2);
    }

    function triggerHiHat(t, accent = false) {
        const src = audioCtx.createBufferSource();
        src.buffer = getNoiseBuffer();
        const hp = audioCtx.createBiquadFilter();
        hp.type = 'highpass'; hp.frequency.setValueAtTime(accent ? 6800 : 8800, t);
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(accent ? 0.17 : 0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + (accent ? 0.09 : 0.04));
        src.connect(hp); hp.connect(g); g.connect(gainNode);
        src.start(t); src.stop(t + 0.1);
    }

    function triggerBassNote(t, freq) {
        const osc = audioCtx.createOscillator();
        const lp = audioCtx.createBiquadFilter();
        const g = audioCtx.createGain();
        osc.type = 'sawtooth'; osc.frequency.setValueAtTime(freq, t);
        lp.type = 'lowpass'; lp.frequency.setValueAtTime(420, t); lp.frequency.exponentialRampToValueAtTime(120, t + 0.22);
        g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(lp); lp.connect(g); g.connect(gainNode);
        osc.start(t); osc.stop(t + 0.26);
    }

    function triggerSynthPluck(t, freq) {
        const osc = audioCtx.createOscillator();
        const lp = audioCtx.createBiquadFilter();
        const g = audioCtx.createGain();
        osc.type = 'triangle'; osc.frequency.setValueAtTime(freq, t);
        lp.type = 'lowpass'; lp.frequency.setValueAtTime(3400, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.2);
        g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(lp); lp.connect(g); g.connect(gainNode);
        osc.start(t); osc.stop(t + 0.24);
    }

    const BASS_SEQ = [55, 0, 55, 0, 65.41, 0, 49, 0, 55, 0, 55, 0, 73.42, 0, 65.41, 0];
    const ARP_SEQ = [440, 523.25, 659.25, 783.99, 659.25, 523.25, 493.88, 659.25, 440, 523.25, 659.25, 880, 783.99, 659.25, 587.33, 523.25];
    const STEP_MS = (60 / 124 / 4) * 1000;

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
        if (demoTimer) { clearInterval(demoTimer); demoTimer = null; }
    }

    // ---------- JukeBox Multi-Song Queue Helpers ----------
    function addFilesToJukebox(fileList, autoSwitchToPlay = true) {
        const files = Array.from(fileList || []);
        if (!files.length) return;
        const wasEmpty = state.jukebox.length === 0;
        const firstNewIdx = state.jukebox.length;

        files.forEach(file => {
            const url = URL.createObjectURL(file);
            const entry = {
                id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                name: file.name.replace(/\.[^/.]+$/, ''),
                url,
                size: file.size,
                duration: 0,
            };
            state.jukebox.push(entry);

            // Probe duration asynchronously
            const probe = new Audio();
            probe.preload = 'metadata';
            probe.src = url;
            probe.onloadedmetadata = () => {
                if (isFinite(probe.duration)) {
                    entry.duration = probe.duration;
                    renderJukeboxList();
                }
            };
        });

        renderJukeboxList();
        showToast(files.length > 1 ? `Added ${files.length} songs to JukeBox!` : `Loaded: ${files[0].name}`, 'success');

        if (autoSwitchToPlay) {
            playJukeboxTrack(wasEmpty ? 0 : firstNewIdx);
            if (files.length > 1) switchLeftTab('jukebox');
        }
    }

    function playJukeboxTrack(index) {
        if (index < 0 || index >= state.jukebox.length) return;
        const track = state.jukebox[index];
        state.jukeboxIndex = index;
        state.sourceMode = 'file';
        state.audioFileName = track.name;
        els.audioElement.src = track.url;
        els.audioElement.loop = state.jukebox.length === 1 && state.loop;
        state.config.text.title = track.name;
        els.nowPlayingTitle.textContent = track.name;
        els.nowPlayingSub.textContent = state.jukebox.length > 1
            ? `JukeBox ${index + 1}/${state.jukebox.length} • ${(track.size / (1024 * 1024)).toFixed(1)} MB`
            : `Local Track • ${(track.size / (1024 * 1024)).toFixed(1)} MB`;

        // Trigger Shuffle on song change if enabled!
        if (state.shuffleMode !== 'single' && state.shuffleInterval === 'track') {
            triggerVisualShuffle(true);
        }

        if (state.selectedLayer === 'text') renderInspector();
        renderJukeboxList();
        playAudio();
    }

    function renderJukeboxList() {
        els.jukeboxCount.textContent = state.jukebox.length;
        const totalSec = state.jukebox.reduce((acc, t) => acc + (t.duration || 0), 0);
        els.jukeboxTotalDur.textContent = `${formatTime(totalSec)} total`;
        els.jukeboxList.innerHTML = '';

        if (!state.jukebox.length) {
            els.jukeboxList.innerHTML = `
                <div class="text-center py-8 px-3 text-[11px] text-slate-400 space-y-2">
                    <i class="fa-solid fa-music text-2xl text-slate-600"></i>
                    <p>Select multiple MP3/WAV songs to build a non-stop JukeBox video!</p>
                    <p class="text-[10px] text-slate-500">Pair with <strong>Shuffle Presets</strong> for dynamic visuals per track.</p>
                </div>`;
            return;
        }

        state.jukebox.forEach((track, i) => {
            const active = state.sourceMode === 'file' && i === state.jukeboxIndex;
            const row = document.createElement('div');
            row.className = `flex items-center gap-2 p-2 rounded-lg border transition cursor-pointer ${
                active
                    ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-200'
                    : 'bg-studio-950/70 border-slate-800/80 text-slate-300 hover:border-slate-600'
            }`;
            row.innerHTML = `
                <span class="w-5 text-center font-mono text-[10px] ${active ? 'text-cyan-300' : 'text-slate-500'}">
                    ${active && state.isPlaying ? '<i class="fa-solid fa-volume-high"></i>' : String(i + 1).padStart(2, '0')}
                </span>
                <span class="flex-1 min-w-0">
                    <span class="block text-[11px] font-semibold truncate">${track.name}</span>
                    <span class="block text-[9px] font-mono text-slate-500">${track.duration ? formatTime(track.duration) : '...'} &bull; ${(track.size / (1024 * 1024)).toFixed(1)} MB</span>
                </span>
            `;
            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'w-6 h-6 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center shrink-0';
            delBtn.innerHTML = '<i class="fa-solid fa-xmark text-[10px]"></i>';
            delBtn.addEventListener('click', e => {
                e.stopPropagation();
                URL.revokeObjectURL(track.url);
                state.jukebox.splice(i, 1);
                if (state.jukeboxIndex >= state.jukebox.length) state.jukeboxIndex = state.jukebox.length - 1;
                renderJukeboxList();
            });
            row.appendChild(delBtn);
            row.addEventListener('click', () => playJukeboxTrack(i));
            els.jukeboxList.appendChild(row);
        });
    }

    // ---------- Preset / Bars Shuffle Logic ----------
    function triggerVisualShuffle(silent = false) {
        if (state.shuffleMode === 'presets') {
            const others = PRESETS.filter(p => p.id !== state.activePresetId);
            const next = others[Math.floor(Math.random() * others.length)] || PRESETS[0];
            if (next) {
                const keepTitle = state.config.text.title;
                const keepArtist = state.config.text.artist;
                state.activePresetId = next.id;
                state.config = clonePreset(next);
                if (state.sourceMode === 'file') {
                    state.config.text.title = keepTitle;
                    state.config.text.artist = keepArtist;
                }
                initParticles();
                els.activePresetLabel.textContent = next.name;
                renderPresetGrid(els.presetSearchInput.value);
                renderInspector();
                if (!silent) showToast(`Shuffled Preset: ${next.name}`, 'info');
            }
        } else if (state.shuffleMode === 'bars') {
            const mode = BAR_MODES[Math.floor(Math.random() * BAR_MODES.length)];
            const pal = SHUFFLE_PALETTES[Math.floor(Math.random() * SHUFFLE_PALETTES.length)];
            state.config.bass.mode = mode;
            state.config.bass.colorMode = Math.random() > 0.78 ? 'rainbow' : 'gradient';
            state.config.bass.color1 = pal[0];
            state.config.bass.color2 = pal[1];
            state.config.treble.color1 = pal[1];
            state.config.treble.color2 = pal[0];
            if (state.selectedLayer === 'bass' || state.selectedLayer === 'treble') renderInspector();
            if (!silent) showToast(`Shuffled Bars: ${mode}`, 'info');
        }
    }

    // ---------- Playback Controls ----------
    function togglePlay() {
        ensureAudioContext();
        if (state.isPlaying) pauseAudio();
        else playAudio();
    }

    function playAudio() {
        ensureAudioContext();
        state.isPlaying = true;
        els.canvasStartHint.classList.add('hidden');
        els.playPauseIcon.className = 'fa-solid fa-pause text-xs';

        if (state.sourceMode === 'demo') {
            els.audioElement.pause();
            startDemoSynth();
            els.sourceBadgeText.textContent = 'Demo Live';
        } else {
            stopDemoSynth();
            els.audioElement.loop = state.jukebox.length <= 1 && state.loop;
            els.audioElement.play().catch(() => showToast('Tap Play again to start audio', 'error'));
            els.sourceBadgeText.textContent = state.jukebox.length > 1 ? `JukeBox ${state.jukeboxIndex + 1}/${state.jukebox.length}` : 'Playing';
        }
        renderJukeboxList();
    }

    function pauseAudio() {
        state.isPlaying = false;
        els.playPauseIcon.className = 'fa-solid fa-play text-xs ml-0.5';
        stopDemoSynth();
        els.audioElement.pause();
        els.sourceBadgeText.textContent = 'Paused';
        renderJukeboxList();
    }

    function prevTrack() {
        if (state.sourceMode === 'file' && state.jukebox.length > 1 && els.audioElement.currentTime < 3) {
            const idx = (state.jukeboxIndex - 1 + state.jukebox.length) % state.jukebox.length;
            playJukeboxTrack(idx);
            return;
        }
        demoStep = 0;
        if (state.sourceMode === 'demo') state.demoElapsed = 0;
        else els.audioElement.currentTime = 0;
        if (!state.isPlaying) playAudio();
    }

    function nextTrack() {
        if (state.sourceMode === 'file' && state.jukebox.length > 1) {
            const idx = (state.jukeboxIndex + 1) % state.jukebox.length;
            playJukeboxTrack(idx);
        } else {
            skipSeconds(15);
        }
    }

    function skipSeconds(delta) {
        if (state.sourceMode === 'file' && isFinite(els.audioElement.duration)) {
            const next = Math.max(0, Math.min(els.audioElement.duration, els.audioElement.currentTime + delta));
            els.audioElement.currentTime = next;
            els.currentTimeLabel.textContent = formatTime(next);
            els.seekBar.value = els.audioElement.duration > 0 ? (next / els.audioElement.duration) * 100 : 0;
        } else {
            state.demoElapsed = Math.max(0, Math.min(state.demoDuration, state.demoElapsed + delta));
            els.currentTimeLabel.textContent = formatTime(state.demoElapsed);
            els.seekBar.value = (state.demoElapsed / state.demoDuration) * 100;
        }
        showToast(`${delta > 0 ? '+' : ''}${delta}s`, 'info');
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
        }, 2300);
    }

    // ---------- Canvas Sizing ----------
    function updateCanvasResolution() {
        const c = canvas();
        if (state.aspect === '16:9') {
            c.height = state.resolution;
            c.width = Math.round((state.resolution * 16) / 9);
            els.canvasFrame.classList.add('aspect-16x9');
            els.canvasFrame.classList.remove('aspect-9x16');
        } else {
            c.width = state.resolution;
            c.height = Math.round((state.resolution * 16) / 9);
            els.canvasFrame.classList.add('aspect-9x16');
            els.canvasFrame.classList.remove('aspect-16x9');
        }
        els.canvasDimLabel.textContent = `${c.width}×${c.height}`;
        els.mode16x9Btn.classList.toggle('active-hdr-tab', state.aspect === '16:9');
        els.mode9x16Btn.classList.toggle('active-hdr-tab', state.aspect === '9:16');
        initParticles();
    }

    function getUiScale() {
        const c = canvas();
        return Math.min(c.width, c.height) / 720;
    }

    // ---------- Frequency Analysis ----------
    const RANGE_HZ = {
        'sub-bass': [20, 95],
        'bass': [20, 250],
        'mid': [250, 2000],
        'treble': [2000, 14000],
        'full': [20, 16000],
    };

    // Smooth Attack/Decay buffers & peak caps (silky Avee/Poweramp motion physics!)
    const smoothedBins = {
        bass: new Float32Array(256),
        treble: new Float32Array(256),
    };
    const peakCaps = new Float32Array(256);

    // Build real miniature SVG preview thumbnail matching each preset's geometry & colors
    function makePresetMiniSvg(preset) {
        const c1 = preset.previewColors[0] || '#06b6d4';
        const c2 = preset.previewColors[1] || '#8b5cf6';
        const mode = preset.bass.mode;
        const gid = `g_${preset.id}`;
        let shape = '';
        if (mode === 'wingedHalo') {
            shape = `<circle cx="24" cy="24" r="10" fill="none" stroke="${c1}" stroke-width="1.2" opacity=".85"/>
                     <path d="M16 18 L8 7 L19 15 Z" fill="${c2}"/>
                     <path d="M32 18 L40 7 L29 15 Z" fill="${c2}"/>
                     <circle cx="17" cy="31" r="1.8" fill="#fff"/><circle cx="31" cy="31" r="1.8" fill="#fff"/>
                     <line x1="3" y1="24" x2="45" y2="24" stroke="${c1}" stroke-width=".9" opacity=".6"/>`;
        } else if (mode === 'twinRings' || mode === 'twinBars' || mode === 'twinSpikes') {
            shape = `<circle cx="14" cy="24" r="7.5" fill="none" stroke="${c1}" stroke-width="1.8" stroke-dasharray="1.5 2"/>
                     <circle cx="34" cy="24" r="7.5" fill="none" stroke="${c2}" stroke-width="1.8" stroke-dasharray="1.5 2"/>
                     <path d="M6 20 L3 19 M6 24 L2 24 M6 28 L3 29 M42 20 L45 19 M42 24 L46 24 M42 28 L45 29" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>`;
        } else if (mode === 'catEars' || mode === 'twinCatEars') {
            shape = `<path d="M14 25 C14 19 15 11 19 14 C21 15.5 27 15.5 29 14 C33 11 34 19 34 25 C34 32 29.5 36 24 36 C18.5 36 14 32 14 25 Z" fill="rgba(5,12,20,.65)" stroke="url(#${gid})" stroke-width="2.4"/>`;
        } else if (mode === 'linearBars' || mode === 'segmentedBars') {
            shape = [8, 18, 28, 20, 34, 24, 14, 26].map((h, i) =>
                `<rect x="${4 + i * 5.2}" y="${40 - h}" width="3.4" height="${h}" rx="1.2" fill="url(#${gid})"/>`
            ).join('');
        } else if (mode === 'auroraWave' || mode === 'oscilloscope' || mode === 'helix') {
            shape = `<path d="M2 28 Q10 10 18 26 T34 22 T46 26 L46 42 L2 42 Z" fill="url(#${gid})" opacity=".75"/>
                     <path d="M2 28 Q10 10 18 26 T34 22 T46 26" fill="none" stroke="#fff" stroke-width="1.4"/>`;
        } else if (mode === 'halfCircle') {
            shape = `<path d="M9 32 A15 15 0 0 1 39 32" fill="none" stroke="url(#${gid})" stroke-width="3.5" stroke-dasharray="2.5 2"/>
                     <line x1="4" y1="34" x2="44" y2="34" stroke="${c2}" stroke-width="1.2" opacity=".7"/>`;
        } else if (mode === 'vortex' || mode === 'radar') {
            shape = `<circle cx="24" cy="24" r="14" fill="none" stroke="${c1}" stroke-width="1" opacity=".45"/>
                     <circle cx="24" cy="24" r="9" fill="none" stroke="${c2}" stroke-width="1.5" stroke-dasharray="3 2"/>
                     <path d="M24 24 L36 16" stroke="${c1}" stroke-width="2" stroke-linecap="round"/>
                     <circle cx="24" cy="24" r="2.5" fill="#fff"/>`;
        } else if (mode === 'spikes' || mode === 'prism') {
            shape = `<circle cx="24" cy="24" r="10.5" fill="none" stroke="${c1}" stroke-width="1.5"/>
                     <path d="M24 6 L26 13 L22 13 Z M24 42 L26 35 L22 35 Z M6 24 L13 22 L13 26 Z M42 24 L35 22 L35 26 Z M11 11 L17 15 L15 17 Z M37 11 L31 15 L33 17 Z M11 37 L17 33 L15 31 Z M37 37 L31 33 L33 31 Z" fill="url(#${gid})"/>`;
        } else {
            shape = `<circle cx="24" cy="24" r="9.5" fill="#090d1a" stroke="url(#${gid})" stroke-width="2.4"/>
                     <circle cx="24" cy="24" r="14.5" fill="none" stroke="url(#${gid})" stroke-width="2.8" stroke-dasharray="2.2 2.2"/>`;
        }
        return `<svg viewBox="0 0 48 48" class="w-10 h-10 rounded-lg shrink-0 bg-studio-950 border border-slate-700/70">
            <defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs>
            <rect width="48" height="48" rx="8" fill="${preset.background.color1 || '#060a14'}"/>
            ${shape}
        </svg>`;
    }

    function sampleRangeBins(rangeKey, count, bufferKey = null) {
        const [minHz, maxHz] = RANGE_HZ[rangeKey] || RANGE_HZ.bass;
        const sr = audioCtx ? audioCtx.sampleRate : 44100;
        const binCount = freqData.length;
        const hzPerBin = (sr / 2) / binCount;
        const startIdx = Math.max(0, Math.floor(minHz / hzPerBin));
        const endIdx = Math.min(binCount - 1, Math.max(startIdx + 2, Math.ceil(maxHz / hzPerBin)));
        const span = Math.max(1, endIdx - startIdx);

        const out = new Float32Array(count);
        const smoothBuf = bufferKey ? smoothedBins[bufferKey] : null;
        for (let i = 0; i < count; i++) {
            const lo = Math.floor(startIdx + (i / count) * span);
            const hi = Math.min(binCount - 1, Math.max(lo, Math.floor(startIdx + ((i + 1) / count) * span)));
            let sum = 0, n = 0;
            for (let b = lo; b <= hi; b++) { sum += freqData[b]; n++; }
            const raw = n > 0 ? sum / (n * 255) : 0;
            const boost = rangeKey === 'treble' ? 1.48 : rangeKey === 'mid' ? 1.2 : 1.08;
            const target = Math.min(1, Math.pow(raw * boost, 1.08));
            if (smoothBuf && i < smoothBuf.length) {
                // Fast punchy attack, silky smooth exponential release!
                const alpha = target > smoothBuf[i] ? 0.58 : 0.16;
                smoothBuf[i] = smoothBuf[i] + (target - smoothBuf[i]) * alpha;
                out[i] = smoothBuf[i];
                if (bufferKey === 'bass') {
                    peakCaps[i] = target >= peakCaps[i] ? target : Math.max(0, peakCaps[i] - 0.012);
                }
            } else {
                out[i] = target;
            }
        }
        return out;
    }

    function updateAudioMetrics(dt) {
        if (analyser && state.isPlaying) {
            analyser.getByteFrequencyData(freqData);
            analyser.getByteTimeDomainData(timeData);
        } else {
            // Subtle calm idle breathing (stays cleanly rounded until audio actually plays!)
            const t = performance.now() * 0.0018;
            const gentle = Math.sin(t * 1.4) * 0.5 + 0.5;
            for (let i = 0; i < freqData.length; i++) {
                const frac = i / freqData.length;
                const breath = Math.exp(-frac * 4.5) * (6 + gentle * 14);
                const shimmer = (Math.sin(t * 2.2 + i * 0.22) * 0.5 + 0.5) * 6;
                freqData[i] = Math.floor(breath + shimmer);
            }
            for (let i = 0; i < timeData.length; i++) {
                timeData[i] = Math.floor(128 + Math.sin(t * 2 + i * 0.08) * (4 + gentle * 6));
            }
        }

        const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
        state.prevBassEnergy = state.bassEnergy;
        state.bassEnergy = state.bassEnergy * 0.55 + avg(sampleRangeBins('bass', 10)) * 0.45;
        state.midEnergy = state.midEnergy * 0.6 + avg(sampleRangeBins('mid', 10)) * 0.4;
        state.trebleEnergy = state.trebleEnergy * 0.5 + avg(sampleRangeBins('treble', 10)) * 0.5;

        // Beat trigger impulse for Avee BeatTriggerAnim & Shake measures
        const deltaBass = state.bassEnergy - state.prevBassEnergy;
        if (deltaBass > 0.075 && state.bassEnergy > 0.25) {
            state.beatTrigger = 1.0;
        } else {
            state.beatTrigger = Math.max(0, state.beatTrigger - dt * 4.5);
        }
        state.beatPulse = state.bassEnergy;

        els.bassPeakReadout.textContent = `B: ${Math.round(state.bassEnergy * 100)}%`;
        els.treblePeakReadout.textContent = `T: ${Math.round(state.trebleEnergy * 100)}%`;
    }

    // ---------- Exact Avee Player Measure Evaluator (13 Modes!) ----------
    function evaluateMeasure(measureName, baseType = 'rot') {
        if (!measureName || measureName === 'Nothing') return 0;
        const b = state.bassEnergy;
        const t = state.totalTime;
        const tp = state.playTime;
        let trackRatio = 0;
        if (state.sourceMode === 'file' && isFinite(els.audioElement.duration) && els.audioElement.duration > 0) {
            trackRatio = els.audioElement.currentTime / els.audioElement.duration;
        } else {
            trackRatio = (state.demoElapsed % state.demoDuration) / state.demoDuration;
        }

        switch (measureName) {
            case 'Beat': return b;
            case 'TotalTime': return (t * 0.22) % 1;
            case 'TotalTimeBackward': return -((t * 0.22) % 1);
            case 'TotalTimeWhenPlaying': return (tp * 0.22) % 1;
            case 'TotalTimeAndBeat': return ((tp * 0.16) + b * 0.25);
            case 'TrackPosition': return trackRatio;
            case 'BeatRandomShake': return (Math.random() - 0.5) * 2 * Math.pow(b, 1.4);
            case 'BeatCamShakeRotMore': return Math.sin(t * 14) * b * 1.4;
            case 'BeatCamShakeRotLess': return Math.sin(t * 11) * b * 0.55;
            case 'ConstantShakeRotMore': return Math.sin(t * 9) * 0.75 + Math.cos(t * 5.3) * 0.4;
            case 'ConstantShakeRotLess': return Math.sin(t * 6.5) * 0.35;
            case 'BeatTriggerAnim': return state.beatTrigger;
            default: return 0;
        }
    }

    function getLayerTransform(cfg, scale) {
        const mPos = evaluateMeasure(cfg.measurePos, 'pos');
        const mScale = evaluateMeasure(cfg.measureScale, 'scale');
        const mRot = evaluateMeasure(cfg.measureRot, 'rot');

        const tx = ((cfg.offsetX || 0) + (cfg.measurePos && cfg.measurePos !== 'Nothing' ? Math.sin(state.totalTime * 17) * mPos * 26 : 0)) * scale;
        const ty = ((cfg.offsetY || 0) + (cfg.measurePos && cfg.measurePos !== 'Nothing' ? Math.cos(state.totalTime * 13) * mPos * 22 : 0)) * scale;
        const sx = Math.max(0.15, (cfg.scaleX ?? cfg.scale ?? 1) * (1 + mScale * 0.22));
        const sy = Math.max(0.15, (cfg.scaleY ?? cfg.scale ?? 1) * (1 + mScale * 0.22));
        const speedRad = ((cfg.rotSpeed || cfg.rotationSpeed || 0) * Math.PI / 180) * state.playTime;
        const rotRad = ((cfg.rotation || 0) * Math.PI) / 180 + speedRad + mRot * (cfg.measureRot && cfg.measureRot.includes('TotalTime') ? Math.PI * 2 : 0.28);
        return { tx, ty, sx, sy, rotRad };
    }

    // ---------- Particle Engine ----------
    let particles = [];
    function initParticles() {
        const cfg = state.config.particles;
        const c = canvas();
        const cap = state.perfMode === 'eco' ? 40 : state.perfMode === 'balanced' ? 110 : 220;
        const target = Math.max(0, Math.min(cap, Number(cfg.count) || 0));
        particles = [];
        for (let i = 0; i < target; i++) particles.push(createParticle(c.width, c.height, true));
    }

    function createParticle(w, h, randomPos = false) {
        const dir = state.config.particles.direction;
        const angle = Math.random() * Math.PI * 2;
        if (dir === 'radial' || dir === 'hyperspace') {
            const dist = randomPos ? Math.random() * Math.max(w, h) * 0.6 : (10 + Math.random() * 45);
            return { x: w / 2 + Math.cos(angle) * dist, y: h / 2 + Math.sin(angle) * dist, angle, dist, speed: 0.4 + Math.random() * 1.1, size: 0.5 + Math.random() * 1.1, alpha: 0.25 + Math.random() * 0.7 };
        }
        return { x: Math.random() * w, y: randomPos ? Math.random() * h : (dir === 'down' ? -10 : h + 10), vx: (Math.random() - 0.5) * 0.6, speed: 0.5 + Math.random() * 1.0, size: 0.5 + Math.random() * 1.1, alpha: 0.25 + Math.random() * 0.7 };
    }

    function drawParticles(dt, scale) {
        const cfg = state.config.particles;
        if (!cfg.visible || cfg.count <= 0) return;
        const c = canvas();
        const w = c.width, h = c.height;
        const cap = state.perfMode === 'eco' ? 40 : state.perfMode === 'balanced' ? 110 : 220;
        const desired = Math.min(cap, Number(cfg.count) || 0);
        if (particles.length !== desired) initParticles();

        const tr = getLayerTransform(cfg, scale);
        const boost = 1 + state.bassEnergy * (cfg.beatBoost || 2.0);
        const moveScale = cfg.speed * boost * dt * 65 * scale;
        const layerOpacity = cfg.opacity !== undefined ? cfg.opacity : 1;

        ctx.save();
        ctx.globalCompositeOperation = cfg.blendMode || 'source-over';
        ctx.translate(w / 2 + tr.tx, h / 2 + tr.ty);
        ctx.rotate(tr.rotRad);
        ctx.scale(tr.sx, tr.sy);
        ctx.translate(-w / 2, -h / 2);
        ctx.fillStyle = cfg.color || '#67e8f9';
        ctx.shadowColor = cfg.color || '#67e8f9';
        ctx.shadowBlur = glowPx(cfg.glow || 0, scale);

        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            if (cfg.direction === 'radial' || cfg.direction === 'hyperspace') {
                const warp = cfg.direction === 'hyperspace' ? (1 + p.dist / (Math.max(w, h) * 0.45)) : 1;
                p.dist += p.speed * moveScale * warp;
                const prevX = p.x, prevY = p.y;
                p.x = w / 2 + Math.cos(p.angle) * p.dist;
                p.y = h / 2 + Math.sin(p.angle) * p.dist;
                if (p.dist > Math.hypot(w, h) * 0.58) { particles[i] = createParticle(w, h, false); continue; }
                ctx.globalAlpha = layerOpacity * Math.min(1, p.alpha * (0.4 + state.bassEnergy * 0.8));
                if (cfg.direction === 'hyperspace') {
                    ctx.strokeStyle = cfg.color || '#e0f2fe';
                    ctx.lineWidth = Math.max(1, cfg.size * p.size * 0.65 * scale);
                    ctx.beginPath(); ctx.moveTo(prevX, prevY); ctx.lineTo(p.x, p.y); ctx.stroke();
                } else {
                    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, cfg.size * p.size * scale), 0, Math.PI * 2); ctx.fill();
                }
            } else {
                p.y += (cfg.direction === 'down' ? 1 : -1) * p.speed * moveScale;
                p.x += p.vx * moveScale * 0.4;
                if (p.y < -20 || p.y > h + 20 || p.x < -20 || p.x > w + 20) { particles[i] = createParticle(w, h, false); continue; }
                ctx.globalAlpha = layerOpacity * p.alpha;
                if (cfg.direction === 'down' && state.activePresetId === 'lofi_rain') {
                    ctx.strokeStyle = cfg.color; ctx.lineWidth = Math.max(1, 1.4 * scale);
                    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 2 * scale, p.y + 14 * p.size * scale); ctx.stroke();
                } else {
                    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, cfg.size * p.size * scale), 0, Math.PI * 2); ctx.fill();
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
        const s = Math.max(w / iw, h / ih);
        ctx.drawImage(img, x + (w - iw * s) / 2, y + (h - ih * s) / 2, iw * s, ih * s);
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
            return `hsl(${(state.rainbowHue + (idx / Math.max(1, total)) * 360) % 360}, 92%, 58%)`;
        }
        const grad = ctx.createLinearGradient(x1, y1, x2, y2);
        grad.addColorStop(0, layer.color1);
        grad.addColorStop(1, layer.color2);
        return grad;
    }

    // ---------- Layer 1: Background & Special FX ----------
    function drawBackground(dt, scale) {
        const c = canvas();
        const w = c.width, h = c.height;
        const bg = state.config.background;
        ctx.fillStyle = '#050811';
        ctx.fillRect(0, 0, w, h);
        if (!bg.visible) return;

        const tr = getLayerTransform(bg, scale);
        const zoom = 1 + state.bassEnergy * (bg.beatZoom || 0);
        ctx.save();
        ctx.globalCompositeOperation = bg.blendMode || 'source-over';
        ctx.globalAlpha = bg.opacity !== undefined ? bg.opacity : 1;
        ctx.translate(w / 2 + tr.tx, h / 2 + tr.ty);
        ctx.rotate(tr.rotRad);
        ctx.scale(tr.sx * zoom, tr.sy * zoom);
        ctx.translate(-w / 2, -h / 2);

        if (state.images.background) {
            // Skip expensive ctx.filter blur on Eco mobile mode for huge FPS boost!
            if (bg.blur > 0 && state.perfMode !== 'eco') {
                ctx.filter = `blur(${(bg.blur * (state.perfMode === 'balanced' ? 0.6 : 1)) * scale}px)`;
            }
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
            const glowR = Math.max(w, h) * (0.38 + state.bassEnergy * 0.14);
            const rg = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, glowR);
            rg.addColorStop(0, bg.glowColor + '44');
            rg.addColorStop(1, 'transparent');
            ctx.fillStyle = rg;
            ctx.fillRect(0, 0, w, h);
        }
        ctx.restore();

        // Subtle cinematic vignette (enhances contrast & depth so visuals look handcrafted!)
        if (state.perfMode !== 'eco') {
            ctx.save();
            const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.hypot(w, h) * 0.56);
            vig.addColorStop(0, 'rgba(0,0,0,0)');
            vig.addColorStop(1, 'rgba(0,0,0,0.42)');
            ctx.fillStyle = vig;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
        }

        const fx = state.config.specialEffect;
        if (fx === 'grid' || bg.showGrid) drawSynthwaveGrid(dt, scale, bg.gridColor || '#ec4899');
        if (fx === 'fireIce') {
            ctx.save();
            const gL = ctx.createRadialGradient(w * 0.25, h * 0.5, 10, w * 0.25, h * 0.5, w * 0.4);
            gL.addColorStop(0, `rgba(249, 115, 22, ${0.18 + state.bassEnergy * 0.16})`);
            gL.addColorStop(1, 'transparent');
            ctx.fillStyle = gL; ctx.fillRect(0, 0, w / 2, h);
            const gR = ctx.createRadialGradient(w * 0.75, h * 0.5, 10, w * 0.75, h * 0.5, w * 0.4);
            gR.addColorStop(0, `rgba(6, 182, 212, ${0.18 + state.trebleEnergy * 0.18})`);
            gR.addColorStop(1, 'transparent');
            ctx.fillStyle = gR; ctx.fillRect(w / 2, 0, w / 2, h);
            ctx.restore();
        }
        if ((fx === 'bassFlash' || fx === 'vignettePulse') && state.bassEnergy > 0.34) {
            ctx.save();
            const alpha = Math.min(0.28, (state.bassEnergy - 0.34) * 0.46);
            const flash = ctx.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.65);
            flash.addColorStop(0, fx === 'vignettePulse' ? `rgba(220, 38, 38, ${alpha})` : `rgba(255, 120, 40, ${alpha})`);
            flash.addColorStop(1, 'transparent');
            ctx.fillStyle = flash; ctx.fillRect(0, 0, w, h);
            ctx.restore();
        }
        if (fx === 'neonTunnel') {
            ctx.save();
            const cx = w / 2, cy = h / 2;
            const maxR = Math.hypot(w, h) * 0.5;
            for (let i = 0; i < 6; i++) {
                const p = ((state.totalTime * 0.45 + i / 6) % 1);
                const r = p * maxR * (1 + state.bassEnergy * 0.08);
                ctx.strokeStyle = i % 2 === 0 ? 'rgba(236, 72, 153, 0.32)' : 'rgba(34, 211, 238, 0.32)';
                ctx.lineWidth = Math.max(1.5, 4 * p * scale);
                ctx.globalAlpha = (1 - p) * 0.7;
                ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
            }
            ctx.restore();
        }
        if (fx === 'radarSweep') drawRadarSweep(dt, scale);
        if (fx === 'goldFrame') drawGoldFrame(scale);
    }

    function drawSynthwaveGrid(dt, scale, color) {
        const c = canvas();
        const w = c.width, h = c.height, horizonY = h * 0.56;
        state.gridOffset = (state.gridOffset + dt * (0.45 + state.bassEnergy * 0.9)) % 1;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = glowPx(8, scale);
        ctx.globalAlpha = 0.52;
        ctx.lineWidth = Math.max(1, 1.5 * scale);
        for (let i = -10; i <= 10; i++) {
            ctx.beginPath(); ctx.moveTo(w / 2 + i * (w * 0.03), horizonY); ctx.lineTo(w / 2 + i * (w * 0.16), h); ctx.stroke();
        }
        for (let i = 0; i < 10; i++) {
            const p = (i + state.gridOffset) / 10;
            const y = horizonY + Math.pow(p, 2.2) * (h - horizonY);
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
        ctx.restore();
    }

    function drawRadarSweep(dt, scale) {
        const c = canvas();
        const cx = c.width / 2, cy = c.height / 2, maxR = Math.min(c.width, c.height) * 0.4;
        state.radarAngle = (state.radarAngle + dt * (1.2 + state.bassEnergy * 1.1)) % (Math.PI * 2);
        ctx.save();
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.28)';
        ctx.lineWidth = Math.max(1, 1.5 * scale);
        for (let r = 1; r <= 4; r++) { ctx.beginPath(); ctx.arc(cx, cy, (maxR / 4) * r, 0, Math.PI * 2); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(cx - maxR, cy); ctx.lineTo(cx + maxR, cy); ctx.moveTo(cx, cy - maxR); ctx.lineTo(cx, cy + maxR); ctx.stroke();
        ctx.translate(cx, cy); ctx.rotate(state.radarAngle);
        const sg = ctx.createLinearGradient(0, 0, maxR, -maxR * 0.45);
        sg.addColorStop(0, 'rgba(74, 222, 128, 0.42)'); sg.addColorStop(1, 'rgba(74, 222, 128, 0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, maxR, -0.45, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
    }

    function drawGoldFrame(scale) {
        const c = canvas();
        const pad = 28 * scale, pulse = state.bassEnergy * 6 * scale;
        ctx.save();
        const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
        grad.addColorStop(0, '#b45309'); grad.addColorStop(0.5, '#fef08a'); grad.addColorStop(1, '#d97706');
        ctx.strokeStyle = grad;
        ctx.lineWidth = (3 + pulse * 0.35) * scale;
        ctx.shadowColor = '#f59e0b'; ctx.shadowBlur = glowPx(14 + pulse * 2, scale);
        ctx.strokeRect(pad, pad, c.width - pad * 2, c.height - pad * 2);
        ctx.lineWidth = 1.2 * scale;
        ctx.strokeRect(pad + 10 * scale, pad + 10 * scale, c.width - (pad + 10 * scale) * 2, c.height - (pad + 10 * scale) * 2);
        ctx.restore();
    }

    // ---------- Layers 2 & 3: Bass & Treble Spectrums ----------
    function drawSpectrumLayer(layer, layerKey, scale) {
        if (!layer.visible) return;
        const c = canvas();
        const w = c.width, h = c.height;
        const tr = getLayerTransform(layer, scale);
        const maxBars = state.perfMode === 'eco' ? 96 : 256;
        const count = Math.max(16, Math.min(maxBars, Math.round(layer.barCount || 64)));
        const values = sampleRangeBins(layer.range || 'bass', count, layerKey);
        const energy = layer.range === 'treble' ? state.trebleEnergy : state.bassEnergy;

        ctx.save();
        ctx.globalCompositeOperation = layer.blendMode || 'source-over';
        ctx.globalAlpha = layer.opacity !== undefined ? layer.opacity : 1;
        ctx.translate(w / 2 + tr.tx, h / 2 + tr.ty);
        ctx.rotate(tr.rotRad);
        ctx.scale(tr.sx, tr.sy);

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
        ctx.shadowBlur = glowPx(layer.glow || 0, scale);

        const rBase = ((layer.radius || 130) + energy * 18) * scale;
        const amp = (layer.amplitude || 140) * scale;
        const bw = Math.max(1, (layer.barWidth || 5) * scale);
        const cr = (layer.cornerRadius || 0) * scale;

        switch (layer.mode) {
            case 'ring': case 'mirrorRing': case 'spikes': case 'dotsRing': case 'prism': case 'radar':
                drawRadialMode(layer, values, rBase, amp, bw, cr, useImageMask, fillImg, scale); break;
            case 'halfCircle':
                drawHalfCircleMode(layer, values, rBase, amp, bw, cr, scale); break;
            case 'segmentedBars':
                drawLinearMode(layer, values, amp, bw, cr, true, useImageMask, fillImg, scale); break;
            case 'oscilloscope':
                drawOscilloscopeMode(layer, amp, bw, scale); break;
            case 'auroraWave':
                drawAuroraMode(layer, values, amp, scale); break;
            case 'helix':
                drawHelixMode(layer, values, amp, bw, scale); break;
            case 'woofer':
                drawWooferMode(layer, values, rBase, amp, bw, energy, scale); break;
            case 'vortex':
                drawVortexMode(layer, values, rBase, amp, bw, scale); break;
            case 'wingedHalo':
                drawWingedHaloMode(layer, values, rBase, amp, bw, energy, scale); break;
            case 'twinRings':
                drawTwinCirclesMode(layer, values, rBase, amp, bw, energy, scale, 'dots'); break;
            case 'twinBars':
                drawTwinCirclesMode(layer, values, rBase, amp, bw, energy, scale, 'bars'); break;
            case 'twinSpikes':
                drawTwinCirclesMode(layer, values, rBase, amp, bw, energy, scale, 'spikes'); break;
            case 'twinCatEars':
                drawTwinCatEarsMode(layer, values, rBase, amp, bw, energy, scale); break;
            case 'catEars':
                drawCatEarsSingle(layer, values, rBase, amp, bw, energy, scale); break;
            case 'linearBars':
            default:
                drawLinearMode(layer, values, amp, bw, cr, false, useImageMask, fillImg, scale); break;
        }

        if (isFireIce && layer.mode === 'ring') ctx.restore();
        ctx.restore();
    }

    function drawRadialMode(layer, values, rBase, amp, bw, cr, useImageMask, fillImg, scale) {
        const c = canvas();
        const maxSafeR = Math.min(c.width, c.height) * 0.44;
        const safeBase = Math.min(rBase, maxSafeR * 0.68);
        const safeAmp = Math.max(18 * scale, Math.min(amp, maxSafeR - safeBase - 6 * scale));
        const count = values.length, step = (Math.PI * 2) / count;
        if (useImageMask) {
            ctx.save(); ctx.beginPath();
            for (let i = 0; i < count; i++) {
                const len = Math.max(4 * scale, values[i] * safeAmp);
                ctx.save(); ctx.rotate(i * step - Math.PI / 2); ctx.rect(safeBase, -bw / 2, len, bw); ctx.restore();
            }
            ctx.clip();
            const span = (safeBase + safeAmp) * 2;
            drawCoverImage(fillImg, -span / 2, -span / 2, span, span);
            ctx.restore(); return;
        }
        for (let i = 0; i < count; i++) {
            const v = values[i], len = Math.max(3 * scale, v * safeAmp);
            const style = makeLayerStyle(layer, safeBase, 0, safeBase + safeAmp, 0, i, count);
            ctx.save(); ctx.rotate(i * step - Math.PI / 2);
            ctx.fillStyle = style;
            if (layer.mode === 'dotsRing') {
                ctx.beginPath(); ctx.arc(safeBase + len, 0, Math.max(1.8 * scale, bw * (0.45 + v * 0.55)), 0, Math.PI * 2); ctx.fill();
            } else if (layer.mode === 'spikes' || layer.mode === 'prism') {
                const hw = layer.mode === 'prism' ? bw * 0.85 : bw * 0.55;
                ctx.beginPath(); ctx.moveTo(safeBase, -hw); ctx.lineTo(safeBase + len, 0); ctx.lineTo(safeBase, hw); ctx.closePath(); ctx.fill();
            } else if (layer.mode === 'radar') {
                if (v > 0.25) { ctx.beginPath(); ctx.arc(v * safeBase, 0, Math.max(2 * scale, bw * v), 0, Math.PI * 2); ctx.fill(); }
            } else if (layer.mode === 'mirrorRing') {
                const inw = len * 0.42; roundedRectPath(safeBase - inw, -bw / 2, len + inw, bw, cr); ctx.fill();
            } else {
                roundedRectPath(safeBase, -bw / 2, len, bw, cr); ctx.fill();
            }
            ctx.restore();
        }
    }

    function drawHalfCircleMode(layer, values, rBase, amp, bw, cr, scale) {
        const count = values.length;
        for (let i = 0; i < count; i++) {
            const len = Math.max(4 * scale, values[i] * amp);
            ctx.save(); ctx.rotate(Math.PI + (i / Math.max(1, count - 1)) * Math.PI);
            ctx.fillStyle = makeLayerStyle(layer, rBase, 0, rBase + amp, 0, i, count);
            roundedRectPath(rBase, -bw / 2, len, bw, cr); ctx.fill(); ctx.restore();
        }
    }

    function drawLinearMode(layer, values, amp, bw, cr, segmented, useImageMask, fillImg, scale) {
        const count = values.length, gap = Math.max(1, (layer.barGap || 3) * scale);
        const totalW = count * (bw + gap) - gap, startX = -totalW / 2;
        const bars = [];
        for (let i = 0; i < count; i++) {
            const h = Math.max(3 * scale, values[i] * amp);
            const x = startX + i * (bw + gap);
            const y = layer.mirror === 'down' ? 0 : layer.mirror === 'both' ? -h / 2 : -h;
            bars.push({ x, y, w: bw, h, i });
        }
        if (useImageMask) {
            ctx.save(); ctx.beginPath();
            for (const b of bars) ctx.rect(b.x, b.y, b.w, b.h);
            ctx.clip(); drawCoverImage(fillImg, startX, -amp, totalW, amp * 2); ctx.restore(); return;
        }
        for (const b of bars) {
            ctx.fillStyle = makeLayerStyle(layer, b.x, b.y + b.h, b.x, b.y, b.i, count);
            if (segmented) {
                const segH = Math.max(4 * scale, 9 * scale), segGap = Math.max(2 * scale, 4 * scale);
                const n = Math.max(1, Math.floor(b.h / (segH + segGap)));
                for (let s = 0; s < n; s++) {
                    const sy = b.y + b.h - (s + 1) * (segH + segGap) + segGap;
                    if (layer.colorMode === 'rainbow') ctx.fillStyle = `hsl(${(state.rainbowHue + (b.i / count) * 300 + s * 10) % 360}, 95%, 56%)`;
                    roundedRectPath(b.x, sy, b.w, segH, cr); ctx.fill();
                }
            } else {
                roundedRectPath(b.x, b.y, b.w, b.h, cr); ctx.fill();
            }
            // Crisp floating peak-cap indicator (Poweramp / Pro EQ aesthetic!)
            const capH = Math.max(3 * scale, peakCaps[b.i] * amp);
            if (layer.mirror !== 'down' && capH > b.h + 3 * scale && capH > 6 * scale) {
                const capY = (layer.mirror === 'both' ? -capH / 2 : -capH) - 4 * scale;
                ctx.fillStyle = 'rgba(255,255,255,0.85)';
                roundedRectPath(b.x, capY, b.w, Math.max(2.2 * scale, 3 * scale), 1.5 * scale);
                ctx.fill();
            }
        }
    }

    function drawOscilloscopeMode(layer, amp, bw, scale) {
        const spanW = canvas().width * 0.88, startX = -spanW / 2;
        const len = Math.min(timeData.length, Math.max(48, layer.barCount || 128));
        ctx.beginPath();
        ctx.strokeStyle = makeLayerStyle(layer, startX, 0, startX + spanW, 0, 0, 1);
        ctx.lineWidth = Math.max(1.5 * scale, bw); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        for (let i = 0; i < len; i++) {
            const idx = Math.floor((i / len) * timeData.length);
            const x = startX + (i / (len - 1)) * spanW;
            const y = ((timeData[idx] - 128) / 128) * amp;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
    }

    function drawAuroraMode(layer, values, amp, scale) {
        const c = canvas(), spanW = c.width * 1.04, startX = -spanW / 2, bottomY = c.height * 0.48;
        const pts = values.map((v, i) => ({ x: startX + (i / Math.max(1, values.length - 1)) * spanW, y: -v * amp }));
        ctx.beginPath(); ctx.moveTo(startX, bottomY); ctx.lineTo(pts[0].x, pts[0].y);
        for (let i = 0; i < pts.length - 1; i++) {
            ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y); ctx.lineTo(startX + spanW, bottomY); ctx.closePath();
        ctx.fillStyle = makeLayerStyle(layer, startX, -amp, startX + spanW, bottomY * 0.4, 0, 1);
        ctx.fill(); ctx.strokeStyle = layer.color1; ctx.lineWidth = Math.max(1.5, 2.5 * scale); ctx.stroke();
    }

    function drawHelixMode(layer, values, amp, bw, scale) {
        const spanW = canvas().width * 0.78, startX = -spanW / 2, t = state.totalTime * 2.5;
        for (let i = 0; i < values.length; i++) {
            const p = i / Math.max(1, values.length - 1);
            const x = startX + p * spanW;
            const y = Math.sin(p * Math.PI * 4 + t) * (35 * scale + values[i] * amp);
            ctx.fillStyle = makeLayerStyle(layer, startX, 0, startX + spanW, 0, i, values.length);
            ctx.beginPath(); ctx.arc(x, y, Math.max(2 * scale, bw * (0.45 + values[i] * 0.6)), 0, Math.PI * 2); ctx.fill();
        }
    }

    function drawWooferMode(layer, values, rBase, amp, bw, energy, scale) {
        for (let i = 0; i < 5; i++) {
            const r = rBase + i * (18 * scale) + energy * (i + 1) * (10 * scale);
            ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.strokeStyle = makeLayerStyle(layer, -r, 0, r, 0, i, 5);
            ctx.lineWidth = Math.max(2 * scale, (6 - i) * scale * (0.8 + energy * 0.5));
            ctx.globalAlpha = (layer.opacity || 0.9) * (1 - i * 0.16); ctx.stroke();
        }
        ctx.globalAlpha = layer.opacity || 0.95;
        drawRadialMode({ ...layer, mode: 'ring' }, values, rBase + 10 * scale, amp * 0.55, bw, 4 * scale, false, null, scale);
    }

    function drawVortexMode(layer, values, rBase, amp, bw, scale) {
        const spin = state.totalTime * 0.7;
        for (let i = 0; i < values.length; i++) {
            const v = values[i], angle = i * 0.34 + spin;
            const r = rBase * 0.55 + (i / values.length) * amp * 1.15 + v * 36 * scale;
            ctx.fillStyle = makeLayerStyle(layer, -r, -r, r, r, i, values.length);
            ctx.beginPath(); ctx.arc(Math.cos(angle) * r, Math.sin(angle) * r, Math.max(1.8 * scale, bw * (0.4 + v * 0.95)), 0, Math.PI * 2); ctx.fill();
        }
    }

    // ---------- Multi-Layer Smooth Closed Quadratic Bézier Spline Helper ----------
    function strokeClosedSpline(pts) {
        if (pts.length < 3) return;
        ctx.beginPath();
        const last = pts[pts.length - 1];
        ctx.moveTo((pts[0].x + last.x) / 2, (pts[0].y + last.y) / 2);
        for (let i = 0; i < pts.length; i++) {
            const p1 = pts[i];
            const p2 = pts[(i + 1) % pts.length];
            ctx.quadraticCurveTo(p1.x, p1.y, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
        }
        ctx.closePath();
    }

    // Ring buffer for Trap Nation / Avee multi-layer delayed wave trails
    const splineTrail = [];
    const MAX_TRAIL = 6;

    function buildMirroredRadialPoints(values, rBase, maxDisp, maxSafeR, topDip = true) {
        // Mirror the spectrum symmetrically Left & Right around the circle:
        // Low-frequency bass sits near the upper sides (top-left & top-right) when topDip=true,
        // creating organic twin ear/wing waves ONLY when real bass hits — PERFECT CIRCLE in silence!
        const half = Math.max(24, Math.min(64, Math.floor(values.length / 2)));
        const full = new Float32Array(half * 2);
        for (let i = 0; i < half; i++) {
            // Smooth slight gaussian envelope so upper-left/right naturally bloom on bass while staying 0 in silence
            const v = values[Math.min(values.length - 1, Math.floor((i / half) * values.length))] || 0;
            // Right half (top -> right -> bottom), mirrored identically onto Left half
            full[i] = v;
            full[full.length - 1 - i] = v;
        }
        // Extra 3-tap spatial smoothing so curves are liquid-silky instead of polygonal
        const smooth = new Float32Array(full.length);
        for (let i = 0; i < full.length; i++) {
            const prev = full[(i - 1 + full.length) % full.length];
            const curr = full[i];
            const next = full[(i + 1) % full.length];
            const prev2 = full[(i - 2 + full.length) % full.length];
            const next2 = full[(i + 2) % full.length];
            smooth[i] = (prev2 + prev * 2 + curr * 3 + next * 2 + next2) / 9;
        }

        const pts = [];
        for (let i = 0; i < smooth.length; i++) {
            // Start angle at -PI/2 (top center) sweeping clockwise
            const frac = i / smooth.length;
            const theta = -Math.PI / 2 + frac * Math.PI * 2;
            // Optional gentle cosine notch at dead-top center so bass blooms outward symmetrically on BOTH sides!
            const sideFactor = topDip ? (0.45 + 0.55 * Math.pow(Math.sin(frac * Math.PI * 2), 2)) : 1.0;
            // Pure audio-driven displacement: when smooth[i] === 0, r === rBase (PERFECT CIRCLE!)
            const disp = smooth[i] * maxDisp * sideFactor;
            const r = Math.min(maxSafeR, rBase + disp);
            pts.push({ x: Math.cos(theta) * r, y: Math.sin(theta) * r });
        }
        return pts;
    }

    function drawWingedHaloMode(layer, values, rBase, amp, bw, energy, scale) {
        const c = canvas();
        const w = c.width, h = c.height;
        const maxSafeR = Math.min(w, h) * 0.43;
        const safeBase = Math.min(rBase, maxSafeR * 0.62);
        const safeAmp = Math.min(amp, maxSafeR - safeBase - 8 * scale);

        ctx.save();
        // Delicate static outer reference halo (clean Avee silence circle)
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.22)';
        ctx.lineWidth = Math.max(1.2, 1.8 * scale);
        ctx.beginPath();
        ctx.arc(0, 0, safeBase * 1.12, 0, Math.PI * 2);
        ctx.stroke();

        // Main split open halo arcs (left & right)
        ctx.strokeStyle = layer.color1 || '#ffffff';
        ctx.lineWidth = Math.max(1.5, 2.2 * scale);
        ctx.beginPath(); ctx.arc(0, 0, safeBase, -Math.PI * 0.44, Math.PI * 0.44); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, safeBase, Math.PI * 0.56, Math.PI * 1.44); ctx.stroke();

        // REAL audio-driven mirrored smooth spline halo layered over the ring (ZERO hardcoded triangles!)
        const outerPts = buildMirroredRadialPoints(values, safeBase, safeAmp * 0.92, maxSafeR, true);
        const haloGrad = ctx.createLinearGradient(-safeBase, -safeBase, safeBase, safeBase);
        haloGrad.addColorStop(0, layer.color1 || '#ffffff');
        haloGrad.addColorStop(0.5, layer.color2 || '#fde68a');
        haloGrad.addColorStop(1, layer.color1 || '#ffffff');

        // Multi-pass fast neon bloom (looks cinematic & never lags mobile!)
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        strokeClosedSpline(outerPts);
        ctx.strokeStyle = layer.color2 || '#fde68a';
        ctx.globalAlpha = 0.22; ctx.lineWidth = Math.max(10 * scale, bw * 3.6); ctx.stroke();
        ctx.globalAlpha = 0.55; ctx.lineWidth = Math.max(4 * scale, bw * 1.5); ctx.strokeStyle = haloGrad; ctx.stroke();
        ctx.globalAlpha = 0.95; ctx.lineWidth = Math.max(1.5 * scale, bw * 0.48); ctx.strokeStyle = '#ffffff'; ctx.stroke();

        // Live mirrored radial bars strictly driven by real frequency bins (0 height in silence!)
        const count = Math.min(36, Math.floor(values.length / 2));
        ctx.globalAlpha = 0.92;
        for (let i = 0; i < count; i++) {
            const v = values[i] || 0;
            const barH = Math.min(safeAmp, v * safeAmp * 0.95);
            if (barH < 2.5 * scale) continue;
            const angleOffset = (i / Math.max(1, count - 1)) * Math.PI * 0.88 + 0.14;
            [-1, 1].forEach(side => {
                const ang = -Math.PI / 2 + side * angleOffset;
                ctx.save();
                ctx.rotate(ang);
                const gBar = ctx.createLinearGradient(safeBase, 0, safeBase + barH, 0);
                gBar.addColorStop(0, layer.color1 || '#ffffff');
                gBar.addColorStop(1, layer.color2 || '#fde68a');
                ctx.fillStyle = gBar;
                roundedRectPath(safeBase, -bw * 0.36, barH, bw * 0.72, bw * 0.35);
                ctx.fill();
                ctx.restore();
            });
        }

        // Tall edge mirrored EQ columns reacting softly on left & right sides
        const sideX = Math.min(w * 0.44, w / 2 - 22 * scale);
        for (let i = 0; i < 10; i++) {
            const v = values[(i * 2) % values.length] || 0;
            const barH = Math.min(h * 0.38, (6 + v * 155) * scale);
            const off = (i - 4.5) * (8 * scale);
            ctx.fillStyle = 'rgba(224, 242, 254, 0.38)';
            roundedRectPath(-sideX + off, -barH / 2, 3.5 * scale, barH, 2 * scale); ctx.fill();
            roundedRectPath(sideX + off, -barH / 2, 3.5 * scale, barH, 2 * scale); ctx.fill();
        }
        ctx.restore();
    }

    function drawTwinCirclesMode(layer, values, rBase, amp, bw, energy, scale, styleType) {
        const c = canvas(), isVert = c.height > c.width;
        // Leave generous room for Beat MeasureScale (+22%) so outer bars NEVER touch canvas edges!
        const maxSafeR = isVert ? Math.min(c.width * 0.36, c.height * 0.18) : Math.min(c.height * 0.36, c.width * 0.19);
        const safeR = Math.min(rBase * (isVert ? 0.72 : 0.78), maxSafeR * 0.65);
        const safeAmp = Math.max(18 * scale, maxSafeR - safeR - 8 * scale);
        const sx = isVert ? 0 : Math.min(c.width * 0.255, c.width / 2 - maxSafeR * 1.24 - 16 * scale);
        const sy = isVert ? Math.min(c.height * 0.21, c.height / 2 - maxSafeR * 1.24 - 16 * scale) : 0;
        const dotCount = Math.max(36, Math.min(72, values.length));
        const pulseR = safeR + energy * 10 * scale;

        [-1, 1].forEach(side => {
            ctx.save(); ctx.translate(side * sx, side * sy);
            // Subtle inner guide ring
            ctx.beginPath(); ctx.arc(0, 0, pulseR * 0.96, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = Math.max(1, 1.4 * scale); ctx.stroke();

            for (let i = 0; i < dotCount; i++) {
                // Mirror spectrum cleanly across top/bottom of each circle
                const symIdx = i < dotCount / 2 ? i : dotCount - 1 - i;
                const v = values[Math.floor((symIdx / (dotCount / 2)) * (values.length - 1))] || 0;
                const angle = (i / dotCount) * Math.PI * 2;
                const sideAlign = Math.cos(angle) * side;
                const barLen = Math.min(safeAmp, v * safeAmp * (0.28 + Math.max(0, sideAlign * 0.78 + 0.22) * 1.1));

                ctx.save(); ctx.rotate(angle);
                const col = makeLayerStyle(layer, pulseR, 0, pulseR + safeAmp, 0, i, dotCount);
                ctx.fillStyle = col;
                const dotR = Math.max(2.2 * scale, bw * 0.48);
                if (styleType === 'dots') {
                    ctx.beginPath(); ctx.arc(pulseR, 0, dotR, 0, Math.PI * 2); ctx.fill();
                    if (barLen > 4 * scale) { roundedRectPath(pulseR - dotR * 0.35, -dotR * 0.65, barLen + dotR * 0.35, dotR * 1.3, dotR * 0.6); ctx.fill(); }
                } else if (styleType === 'spikes') {
                    ctx.beginPath(); ctx.moveTo(pulseR, -dotR * 0.85); ctx.lineTo(pulseR + Math.max(3 * scale, barLen), 0); ctx.lineTo(pulseR, dotR * 0.85); ctx.closePath(); ctx.fill();
                } else {
                    roundedRectPath(pulseR, -dotR * 0.62, Math.max(3 * scale, barLen), dotR * 1.24, dotR * 0.5); ctx.fill();
                }
                ctx.restore();
            }
            ctx.restore();
        });
    }

    function drawTwinCatEarsMode(layer, values, rBase, amp, bw, energy, scale) {
        const c = canvas(), isVert = c.height > c.width;
        const maxSafeR = isVert ? Math.min(c.width * 0.4, c.height * 0.2) : Math.min(c.height * 0.4, c.width * 0.21);
        const sx = isVert ? 0 : Math.min(c.width * 0.27, c.width / 2 - maxSafeR - 14 * scale);
        const sy = isVert ? Math.min(c.height * 0.22, c.height / 2 - maxSafeR - 14 * scale) : 0;
        [-1, 1].forEach(side => {
            ctx.save(); ctx.translate(side * sx, side * sy);
            drawCatEarsSingle(layer, values, rBase * 0.72, amp * 0.68, bw * 0.82, energy, scale, maxSafeR);
            ctx.restore();
        });
    }

    // REAL Audio-Driven Multi-Layer Trap Nation / Avee Mirrored Spline Wave!
    // In silence = PERFECT SMOOTH CIRCLE. On bass drops = organic mirrored ear/wave peaks!
    function drawCatEarsSingle(layer, values, rBase, amp, bw, energy, scale, overrideMaxR = null) {
        const c = canvas();
        const maxSafeR = overrideMaxR || Math.min(c.width, c.height) * 0.43;
        const safeBase = Math.min(rBase, maxSafeR * 0.62);
        const safeDisp = Math.max(24 * scale, Math.min(amp, maxSafeR - safeBase - 8 * scale));
        const pulseR = safeBase + energy * 10 * scale;

        // Store smoothed audio snapshot for silky trailing secondary ribbon
        const snap = Float32Array.from(values);
        splineTrail.unshift(snap);
        if (splineTrail.length > MAX_TRAIL) splineTrail.pop();
        const delayedValues = splineTrail[Math.min(splineTrail.length - 1, 3)] || snap;
        const delayedValues2 = splineTrail[Math.min(splineTrail.length - 1, 5)] || snap;

        const ptsBack = buildMirroredRadialPoints(delayedValues2, pulseR, safeDisp * 1.08, maxSafeR, true);
        const ptsMid = buildMirroredRadialPoints(delayedValues, pulseR, safeDisp * 0.98, maxSafeR, true);
        const ptsFront = buildMirroredRadialPoints(values, pulseR, safeDisp * 0.88, maxSafeR, true);

        const ng = ctx.createLinearGradient(-safeBase, -maxSafeR * 0.85, safeBase, maxSafeR * 0.85);
        ng.addColorStop(0.0, '#10b981');
        ng.addColorStop(0.28, '#22d3ee');
        ng.addColorStop(0.55, '#ec4899');
        ng.addColorStop(0.80, '#a855f7');
        ng.addColorStop(1.0, '#38bdf8');
        const mainStroke = layer.colorMode === 'solid' ? layer.color1 : ng;

        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.shadowBlur = 0; // Multi-pass strokes give cleaner neon bloom at 4x mobile FPS!

        // Layer 1 (Back Delayed Glow Ribbon)
        strokeClosedSpline(ptsBack);
        ctx.strokeStyle = layer.color2 || '#ec4899';
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = Math.max(14 * scale, bw * 4.0);
        ctx.stroke();

        // Layer 2 (Mid Delayed Secondary Wave)
        strokeClosedSpline(ptsMid);
        ctx.strokeStyle = mainStroke;
        ctx.globalAlpha = 0.58;
        ctx.lineWidth = Math.max(7 * scale, bw * 2.1);
        ctx.stroke();

        // Layer 3 (Foreground Translucent Frosted Fill + Crisp Primary Neon Stroke)
        strokeClosedSpline(ptsFront);
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(6, 12, 22, 0.56)';
        ctx.fill();
        ctx.strokeStyle = mainStroke;
        ctx.lineWidth = Math.max(3.5 * scale, bw * 1.15);
        ctx.stroke();

        // Layer 4 (Pure White Inner Specular Core Filament)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = Math.max(1.2 * scale, bw * 0.34);
        ctx.stroke();

        // Delicate clean inner base ring (shows exact silence-circle reference)
        ctx.beginPath();
        ctx.arc(0, 0, safeBase, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = Math.max(1, 1.4 * scale);
        ctx.stroke();
        ctx.restore();
    }

    // ---------- Layer 4: Center Logo ----------
    function drawLogo(dt, scale) {
        const logo = state.config.logo;
        if (!logo.visible) return;
        const c = canvas(), tr = getLayerTransform(logo, scale);
        const pulse = 1 + state.bassEnergy * (logo.beatReact || 0);
        const size = (logo.size || 160) * scale * pulse, half = size / 2;

        ctx.save();
        ctx.globalCompositeOperation = logo.blendMode || 'source-over';
        ctx.globalAlpha = logo.opacity !== undefined ? logo.opacity : 1;
        ctx.translate(c.width / 2 + tr.tx, c.height / 2 + tr.ty);
        ctx.rotate(tr.rotRad); ctx.scale(tr.sx, tr.sy);
        ctx.shadowColor = logo.borderColor || '#22d3ee';
        ctx.shadowBlur = glowPx(logo.glowBlur || 0, scale);

        ctx.beginPath();
        if (logo.shape === 'circle') ctx.arc(0, 0, half, 0, Math.PI * 2);
        else if (logo.shape === 'rounded') roundedRectPath(-half, -half, size, size, size * 0.18);
        else ctx.rect(-half, -half, size, size);

        ctx.save(); ctx.clip();
        if (state.images.logo) drawCoverImage(state.images.logo, -half, -half, size, size);
        else {
            const g = ctx.createLinearGradient(-half, -half, half, half);
            g.addColorStop(0, '#0f172a'); g.addColorStop(1, '#1e1b4b');
            ctx.fillStyle = g; ctx.fillRect(-half, -half, size, size);
            ctx.shadowBlur = 0; ctx.fillStyle = logo.borderColor || '#22d3ee';
            const hs = [0.24, 0.52, 0.38, 0.62, 0.30], bw = size * 0.08, gap = size * 0.055;
            const totW = hs.length * bw + (hs.length - 1) * gap;
            hs.forEach((bh, i) => {
                const h = size * bh * (0.78 + state.bassEnergy * 0.38);
                roundedRectPath(-totW / 2 + i * (bw + gap), -h / 2, bw, h, bw / 2); ctx.fill();
            });
        }
        ctx.restore();
        if ((logo.borderWidth || 0) > 0) { ctx.strokeStyle = logo.borderColor || '#22d3ee'; ctx.lineWidth = logo.borderWidth * scale; ctx.stroke(); }
        ctx.restore();
    }

    // ---------- Layer 5: Title, Clock, Progress & Watermark ----------
    function drawTextAndProgress(scale) {
        const t = state.config.text;
        if (!t.visible) return;
        const c = canvas(), tr = getLayerTransform(t, scale);
        ctx.save();
        ctx.globalCompositeOperation = t.blendMode || 'source-over';
        ctx.globalAlpha = t.opacity !== undefined ? t.opacity : 1;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const fs = (t.fontSize || 34) * scale;

        ctx.save();
        ctx.translate(c.width / 2 + tr.tx, c.height / 2 + tr.ty);
        ctx.rotate(tr.rotRad); ctx.scale(tr.sx, tr.sy);
        if (t.title) {
            ctx.font = `800 ${fs}px Inter, system-ui, sans-serif`;
            ctx.fillStyle = t.color || '#ffffff';
            ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = glowPx(12, scale);
            ctx.fillText(t.title, 0, 0);
        }
        if (t.artist) {
            ctx.font = `500 ${fs * 0.52}px Inter, system-ui, sans-serif`;
            ctx.fillStyle = t.subColor || '#cbd5e1'; ctx.shadowBlur = glowPx(6, scale);
            ctx.fillText(t.artist, 0, fs * 0.85);
        }
        if (t.showProgress) {
            const barW = Math.min(c.width * 0.46, 460 * scale), barH = Math.max(3 * scale, 5 * scale);
            const prog = state.sourceMode === 'file' && els.audioElement.duration > 0
                ? els.audioElement.currentTime / els.audioElement.duration
                : (state.demoElapsed % state.demoDuration) / state.demoDuration;
            ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,255,255,0.18)';
            roundedRectPath(-barW / 2, fs * 1.48, barW, barH, barH / 2); ctx.fill();
            ctx.fillStyle = t.progressColor || '#22d3ee';
            ctx.shadowColor = t.progressColor || '#22d3ee'; ctx.shadowBlur = glowPx(10, scale);
            roundedRectPath(-barW / 2, fs * 1.48, Math.max(barH, barW * Math.max(0, Math.min(1, prog))), barH, barH / 2); ctx.fill();
        }
        ctx.restore();

        if (t.showClock) {
            const cur = state.sourceMode === 'file' && isFinite(els.audioElement.currentTime) ? els.audioElement.currentTime : state.demoElapsed;
            ctx.font = `600 ${Math.round(38 * scale)}px Inter, system-ui, sans-serif`;
            ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(255,255,255,0.45)'; ctx.shadowBlur = glowPx(10, scale);
            ctx.fillText(formatTime(cur), c.width / 2, c.height / 2 + (t.clockOffsetY ?? 112) * scale);
        }
        if (t.showWatermark && t.watermark) {
            ctx.shadowBlur = glowPx(5, scale); ctx.textAlign = 'right';
            ctx.font = `700 ${16 * scale}px "JetBrains Mono", monospace`;
            ctx.fillStyle = 'rgba(255,255,255,0.58)';
            ctx.fillText(t.watermark, c.width - 24 * scale, c.height - 22 * scale);
        }
        ctx.restore();
    }

    // ---------- Main Render Loop (FPS Limited + Timed Shuffle) ----------
    let lastDrawTime = 0, fpsCount = 0, fpsReport = 0;

    function renderFrame(now) {
        requestAnimationFrame(renderFrame);
        const interval = 1000 / Math.max(15, state.fps);
        if (now - lastDrawTime < interval - 1.5) return;
        const dt = Math.min(0.1, (now - lastDrawTime) / 1000 || 0.016);
        lastDrawTime = now;
        state.totalTime += dt;
        if (state.isPlaying) state.playTime += dt;

        // Timed Preset / Bars Shuffle
        if (state.isPlaying && state.shuffleMode !== 'single' && state.shuffleInterval !== 'track') {
            state.shuffleElapsed += dt;
            if (state.shuffleElapsed >= Number(state.shuffleInterval)) {
                state.shuffleElapsed = 0;
                triggerVisualShuffle(true);
            }
        }

        fpsCount++;
        if (now - fpsReport >= 500) {
            els.fpsReadout.textContent = `${Math.round((fpsCount * 1000) / (now - fpsReport))} FPS`;
            fpsCount = 0; fpsReport = now;
        }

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
        updateAudioMetrics(dt);

        const scale = getUiScale();
        drawBackground(dt, scale);
        drawParticles(dt, scale);
        drawSpectrumLayer(state.config.bass, 'bass', scale);
        drawSpectrumLayer(state.config.treble, 'treble', scale);
        drawLogo(dt, scale);
        drawTextAndProgress(scale);

        if (state.isRecording) updateRecordingUI();
    }

    // ---------- Export Video + Metadata Sidecar ----------
    let mediaRecorder = null, recordedChunks = [];

    function buildMetadataText() {
        return [
            `Title: ${state.config.text.title || state.audioFileName || 'Audio Visualizer Video'}`,
            `Author: ${els.metaAuthor.value || 'Nitish Khobragade'}`,
            `Company: ${els.metaCompany.value || 'NMusicBay'}`,
            `Album Artist: ${els.metaAlbumArtist.value || 'Nitish Khobragade'}`,
            `Copyright: © ${els.metaYear.value || '2026'} ${els.metaCopyright.value || 'NMusicBay'}`,
            `Year: ${els.metaYear.value || '2026'}`,
            `Genre: ${els.metaGenre.value || 'Music'}`,
            `Preset: ${state.config.name}`,
            `Credits: ${els.metaComment.value || 'Produced by Nitish Khobragade • © NMusicBay'}`,
            state.jukebox.length > 1 ? `\nTracklist (JukeBox):\n${state.jukebox.map((t, i) => `${i + 1}. ${t.name}`).join('\n')}` : '',
        ].filter(Boolean).join('\n');
    }

    function pickBestMimeType(codecPref = 'auto') {
        if (codecPref === 'vp9') return MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus' : '';
        if (codecPref === 'vp8') return MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus') ? 'video/webm;codecs=vp8,opus' : '';
        return ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
            .find(m => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
    }

    function openExportModal() {
        const base = (state.config.text.title || 'nmusicbay-visualizer').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'nmusicbay-visualizer';
        els.expFileName.value = `${base}-${state.aspect.replace(':', 'x')}`;
        els.expPresetSize.value = `${state.aspect}-${state.resolution}`;
        els.expFps.value = String(state.fps);
        els.exportModal.classList.remove('hidden');
    }

    function closeExportModal() { els.exportModal.classList.add('hidden'); }

    function toggleRecording() {
        if (state.isRecording) stopRecording();
        else openExportModal();
    }

    function startRecording(opts = {}) {
        if (typeof MediaRecorder === 'undefined') { showToast('MediaRecorder not supported in this browser.', 'error'); return; }
        if (opts.presetSize) {
            const [asp, res] = opts.presetSize.split('-');
            state.aspect = asp; state.resolution = Number(res);
            els.resolutionSelect.value = String(state.resolution);
            updateCanvasResolution();
        }
        if (opts.fps) { state.fps = Number(opts.fps); els.fpsSelect.value = String(state.fps); }

        ensureAudioContext();
        if (!state.isPlaying) playAudio();

        const videoStream = canvas().captureStream(state.fps);
        const tracks = [...videoStream.getVideoTracks()];
        if (opts.includeAudio !== false && mediaStreamDest) tracks.push(...mediaStreamDest.stream.getAudioTracks());

        const mimeType = pickBestMimeType(opts.codec || 'auto');
        const bps = (Number(opts.bitrateMbps) || 8) * 1000000;
        const customName = (opts.fileName || 'nmusicbay-visualizer').trim().replace(/[^a-zA-Z0-9_\-]+/g, '-');
        recordedChunks = []; state.recBytes = 0;

        try {
            mediaRecorder = new MediaRecorder(new MediaStream(tracks), mimeType ? { mimeType, videoBitsPerSecond: bps } : { videoBitsPerSecond: bps });
        } catch {
            showToast('Failed to start video recorder.', 'error'); return;
        }

        mediaRecorder.ondataavailable = e => {
            if (e.data && e.data.size > 0) { recordedChunks.push(e.data); state.recBytes += e.data.size; }
        };

        mediaRecorder.onstop = () => {
            const blob = new Blob(recordedChunks, { type: mimeType || 'video/webm' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a'); a.href = url; a.download = `${customName}.webm`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);

            if (opts.saveMetaSidecar) {
                const mb = new Blob([buildMetadataText()], { type: 'text/plain;charset=utf-8' });
                const mu = URL.createObjectURL(mb);
                const ma = document.createElement('a'); ma.href = mu; ma.download = `${customName}-metadata.txt`;
                document.body.appendChild(ma); ma.click(); ma.remove();
                setTimeout(() => URL.revokeObjectURL(mu), 1500);
            }
            showToast(`Exported ${(blob.size / (1024 * 1024)).toFixed(1)} MB WebM!`, 'success');
        };

        mediaRecorder.start(250);
        state.isRecording = true; state.recStartTime = performance.now();
        els.recordingBanner.classList.remove('hidden');
        els.exportBtnIcon.className = 'fa-solid fa-stop text-[10px]';
        els.exportBtnText.textContent = 'Stop';
        showToast('Recording started — press Stop & Save when done!', 'info');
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
        if (state.sourceMode === 'file' && els.audioElement.duration > 0) pct = (els.audioElement.currentTime / els.audioElement.duration) * 100;
        els.recProgressBar.style.width = `${Math.min(100, pct)}%`;
    }

    // ---------- Left Panel Tabs & Presets ----------
    function switchLeftTab(tab) {
        els.tabPresetsBtn.classList.toggle('active-left-tab', tab === 'presets');
        els.tabJukeboxBtn.classList.toggle('active-left-tab', tab === 'jukebox');
        els.tabLayersBtn.classList.toggle('active-left-tab', tab === 'layers');
        els.presetsView.classList.toggle('hidden', tab !== 'presets');
        els.jukeboxView.classList.toggle('hidden', tab !== 'jukebox');
        els.layersView.classList.toggle('hidden', tab !== 'layers');
        if (tab === 'layers') renderLayerTree();
        if (tab === 'jukebox') renderJukeboxList();
    }

    function renderPresetFilters() {
        const cats = ['All', ...new Set(PRESETS.map(p => p.category))];
        els.presetFilterChips.innerHTML = '';
        cats.forEach(cat => {
            const btn = document.createElement('button');
            btn.type = 'button';
            const active = cat === state.activePresetCategory;
            btn.className = `px-2 py-0.5 rounded-full text-[10px] font-semibold border transition ${
                active ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-300' : 'bg-studio-950 border-slate-800 text-slate-400 hover:text-slate-200'
            }`;
            btn.textContent = cat;
            btn.addEventListener('click', () => { state.activePresetCategory = cat; renderPresetFilters(); renderPresetGrid(els.presetSearchInput.value); });
            els.presetFilterChips.appendChild(btn);
        });
    }

    function renderPresetGrid(search = '') {
        const q = search.trim().toLowerCase();
        els.presetGrid.innerHTML = '';
        els.presetCount.textContent = PRESETS.length;
        PRESETS.filter(p => (state.activePresetCategory === 'All' || p.category === state.activePresetCategory) &&
            (!q || p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
        ).forEach(preset => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `preset-card ${preset.id === state.activePresetId ? 'active-preset' : ''}`;
            btn.innerHTML = `
                ${makePresetMiniSvg(preset)}
                <span class="min-w-0 flex-1">
                    <span class="flex items-center justify-between gap-1">
                        <span class="text-[11px] font-bold text-slate-100 truncate">${preset.name}</span>
                        ${preset.recommendedAspect ? `<span class="text-[9px] px-1 rounded bg-fuchsia-500/20 text-fuchsia-300 font-mono">${preset.recommendedAspect}</span>` : ''}
                    </span>
                    <span class="block text-[10px] text-slate-400 truncate">${preset.desc}</span>
                </span>`;
            btn.addEventListener('click', () => applyPreset(preset.id));
            els.presetGrid.appendChild(btn);
        });
    }

    function applyPreset(presetId) {
        const preset = PRESETS.find(p => p.id === presetId);
        if (!preset) return;
        const keepTitle = state.sourceMode === 'file' ? state.config.text.title : preset.text.title;
        state.activePresetId = presetId;
        state.config = clonePreset(preset);
        if (state.sourceMode === 'file') state.config.text.title = keepTitle;
        if (preset.recommendedAspect && preset.recommendedAspect !== state.aspect) {
            state.aspect = preset.recommendedAspect; updateCanvasResolution();
        } else { initParticles(); }
        els.activePresetLabel.textContent = preset.name;
        renderPresetGrid(els.presetSearchInput.value);
        renderLayerTree(); renderInspector();
        showToast(`Preset: ${preset.name}`, 'info');
    }

    function renderLayerTree() {
        els.layerTree.innerHTML = '';
        LAYERS.forEach(layer => {
            const visible = Boolean(state.config[layer.id].visible);
            const row = document.createElement('div');
            row.className = `layer-row ${state.selectedLayer === layer.id ? 'active-layer' : ''}`;
            row.innerHTML = `<i class="${layer.icon} ${layer.color} text-xs w-4 text-center shrink-0"></i>
                <span class="flex-1 text-xs font-medium truncate ${visible ? 'text-slate-100' : 'text-slate-500 line-through'}">${layer.label}</span>`;
            const eye = document.createElement('button');
            eye.type = 'button';
            eye.className = `w-6 h-6 rounded flex items-center justify-center text-[11px] ${visible ? 'text-cyan-400' : 'text-slate-500'}`;
            eye.innerHTML = `<i class="fa-solid ${visible ? 'fa-eye' : 'fa-eye-slash'}"></i>`;
            eye.addEventListener('click', e => {
                e.stopPropagation();
                state.config[layer.id].visible = !visible;
                renderLayerTree();
                if (state.selectedLayer === layer.id) els.inspectorVisibleToggle.checked = !visible;
            });
            row.appendChild(eye);
            row.addEventListener('click', () => { state.selectedLayer = layer.id; renderLayerTree(); renderInspector(); });
            els.layerTree.appendChild(row);
        });
    }

    // ---------- Right Panel: Avee-Style Collapsible Inspector ----------
    function makeGroup(title, openByDefault = true) {
        const d = document.createElement('details');
        d.className = 'insp-details'; d.open = openByDefault;
        const s = document.createElement('summary'); s.className = 'insp-summary';
        s.innerHTML = `<span>${title}</span><i class="fa-solid fa-chevron-down insp-chevron text-[10px] text-slate-400 transition-transform duration-150"></i>`;
        const b = document.createElement('div'); b.className = 'insp-details-body';
        d.appendChild(s); d.appendChild(b);
        const orig = d.appendChild.bind(d);
        d.appendChild = node => (node === s || node === b) ? orig(node) : b.appendChild(node);
        return d;
    }

    function addSlider(parent, label, value, min, max, step, unit, onChange) {
        const w = document.createElement('div'); w.className = 'space-y-1';
        w.innerHTML = `<div class="flex justify-between text-[11px]"><span class="text-slate-300">${label}</span><span class="font-mono text-cyan-400 text-[10px]">${value}${unit}</span></div>`;
        const valEl = w.querySelector('span:last-child');
        const input = document.createElement('input');
        input.type = 'range'; input.className = 'studio-range w-full';
        input.min = min; input.max = max; input.step = step; input.value = value;
        input.addEventListener('input', () => { const v = Number(input.value); valEl.textContent = `${v}${unit}`; onChange(v); });
        w.appendChild(input); parent.appendChild(w);
    }

    function addSelect(parent, label, value, options, onChange) {
        const w = document.createElement('div'); w.className = 'space-y-1';
        const lbl = document.createElement('label'); lbl.className = 'block text-[11px] text-slate-300'; lbl.textContent = label;
        const sel = document.createElement('select'); sel.className = 'insp-select cursor-pointer';
        options.forEach(o => {
            const opt = document.createElement('option'); opt.value = o.value; opt.textContent = o.label;
            if (o.value === value) opt.selected = true;
            sel.appendChild(opt);
        });
        sel.addEventListener('change', () => onChange(sel.value));
        w.appendChild(lbl); w.appendChild(sel); parent.appendChild(w);
    }

    function addColor(parent, label, value, onChange) {
        const r = document.createElement('div'); r.className = 'flex items-center justify-between text-[11px]';
        r.innerHTML = `<span class="text-slate-300">${label}</span>`;
        const input = document.createElement('input'); input.type = 'color'; input.className = 'insp-color'; input.value = value || '#22d3ee';
        input.addEventListener('input', () => onChange(input.value));
        r.appendChild(input); parent.appendChild(r);
    }

    function addText(parent, label, value, onChange, ph = '') {
        const w = document.createElement('div'); w.className = 'space-y-1';
        const lbl = document.createElement('label'); lbl.className = 'block text-[11px] text-slate-300'; lbl.textContent = label;
        const input = document.createElement('input'); input.type = 'text'; input.className = 'insp-input'; input.value = value || ''; input.placeholder = ph;
        input.addEventListener('input', () => onChange(input.value));
        w.appendChild(lbl); w.appendChild(input); parent.appendChild(w);
    }

    function addCheckbox(parent, label, checked, onChange) {
        const r = document.createElement('label'); r.className = 'flex items-center justify-between text-[11px] text-slate-300 cursor-pointer';
        const s = document.createElement('span'); s.textContent = label;
        const input = document.createElement('input'); input.type = 'checkbox'; input.className = 'accent-cyan-500 w-3.5 h-3.5'; input.checked = Boolean(checked);
        input.addEventListener('change', () => onChange(input.checked));
        r.appendChild(s); r.appendChild(input); parent.appendChild(r);
    }

    function addImageUpload(parent, label, currentImg, onLoad, onClear) {
        const w = document.createElement('div'); w.className = 'space-y-1.5';
        const lbl = document.createElement('label'); lbl.className = 'insp-upload-btn';
        lbl.innerHTML = `<i class="fa-solid fa-image text-[11px]"></i><span>${label}</span>`;
        const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.className = 'hidden';
        input.addEventListener('change', e => {
            const file = e.target.files && e.target.files[0]; if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                const img = new Image();
                img.onload = () => { onLoad(img); renderInspector(); showToast('Image loaded locally!', 'success'); };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
        lbl.appendChild(input); w.appendChild(lbl);
        if (currentImg) {
            const clr = document.createElement('button'); clr.type = 'button';
            clr.className = 'w-full py-1 rounded text-[10px] font-semibold text-rose-400 bg-rose-500/10 border border-rose-500/25';
            clr.innerHTML = '<i class="fa-solid fa-trash-can mr-1"></i>Remove Image';
            clr.addEventListener('click', () => { onClear(); renderInspector(); });
            w.appendChild(clr);
        }
        parent.appendChild(w);
    }

    function renderInspectorRail() {
        els.inspectorLayerRail.innerHTML = '';
        LAYERS.forEach(layer => {
            const btn = document.createElement('button');
            btn.type = 'button'; btn.title = layer.label;
            btn.className = `rail-btn ${state.selectedLayer === layer.id ? 'active-rail' : ''}`;
            btn.innerHTML = `<i class="${layer.icon}"></i>`;
            btn.addEventListener('click', () => { state.selectedLayer = layer.id; renderLayerTree(); renderInspector(); });
            els.inspectorLayerRail.appendChild(btn);
        });
    }

    function appendGeneralTransformGroup(cfg) {
        const g = makeGroup('General (Transform & Measure)', true);
        addSelect(g, 'Blend Mode', cfg.blendMode || 'source-over', [
            { value: 'source-over', label: 'Alpha (Normal)' },
            { value: 'lighter', label: 'Add / Neon Glow' },
            { value: 'screen', label: 'Screen' },
            { value: 'overlay', label: 'Overlay' },
            { value: 'multiply', label: 'Multiply' },
        ], v => { cfg.blendMode = v; });

        addCheckbox(g, 'Scale Is Uniform', cfg.uniformScale !== false, v => {
            cfg.uniformScale = v; if (v) cfg.scaleY = cfg.scaleX ?? 1; renderInspector();
        });
        addSlider(g, cfg.uniformScale !== false ? 'Scale (Uniform)' : 'Scale X', +(cfg.scaleX ?? 1).toFixed(2), 0.2, 3.0, 0.05, '×', v => {
            cfg.scaleX = v; if (cfg.uniformScale !== false) cfg.scaleY = v;
        });
        if (cfg.uniformScale === false) addSlider(g, 'Scale Y', +(cfg.scaleY ?? 1).toFixed(2), 0.2, 3.0, 0.05, '×', v => { cfg.scaleY = v; });

        addSlider(g, 'Position X', cfg.offsetX || 0, -600, 600, 5, 'px', v => { cfg.offsetX = v; });
        addSlider(g, 'Position Y', cfg.offsetY || 0, -600, 600, 5, 'px', v => { cfg.offsetY = v; });
        addSlider(g, 'Rotation', cfg.rotation || 0, -180, 180, 2, '°', v => { cfg.rotation = v; });
        addSlider(g, 'Auto Spin Speed', cfg.rotSpeed || 0, -90, 90, 2, '°/s', v => { cfg.rotSpeed = v; });

        // Exact Avee Player Measure dropdowns (from user's screenshot!)
        addSelect(g, 'Measure Pos → Measure What', cfg.measurePos || 'Nothing', MEASURE_OPTIONS, v => { cfg.measurePos = v; });
        addSelect(g, 'Measure Scale → Measure What', cfg.measureScale || 'Nothing', MEASURE_OPTIONS, v => { cfg.measureScale = v; });
        addSelect(g, 'Measure Rot → Measure What', cfg.measureRot || 'Nothing', MEASURE_OPTIONS, v => { cfg.measureRot = v; });

        addSlider(g, 'Opacity', +(cfg.opacity ?? 1).toFixed(2), 0.05, 1.0, 0.05, '', v => { cfg.opacity = v; });
        els.inspectorBody.appendChild(g);
    }

    function renderInspector() {
        const meta = LAYERS.find(l => l.id === state.selectedLayer) || LAYERS[2];
        const cfg = state.config[meta.id];
        els.inspectorIcon.className = `${meta.icon} ${meta.color} text-xs`;
        els.inspectorTitle.textContent = meta.label;
        els.inspectorVisibleToggle.checked = Boolean(cfg.visible);
        els.inspectorBody.innerHTML = '';
        renderInspectorRail();
        appendGeneralTransformGroup(cfg);

        if (meta.id === 'bass' || meta.id === 'treble') {
            const gM = makeGroup('Shape & Frequency', true);
            addSelect(gM, 'Visualizer Style', cfg.mode, [
                { value: 'catEars', label: 'Trap/Avee Multi-Layer Spline' },
                { value: 'wingedHalo', label: 'Neon Winged Halo (Audio-Reactive)' },
                { value: 'twinRings', label: 'Twin Banjo Rings (Dots)' },
                { value: 'twinBars', label: 'Twin Circle Bars (Dual)' },
                { value: 'twinSpikes', label: 'Twin Bass Spikes (Dual)' },
                { value: 'twinCatEars', label: 'Twin Mirrored Spline Duo' },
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
            addSelect(gM, 'Frequency Band', cfg.range, [
                { value: 'sub-bass', label: 'Sub-Bass (20–95 Hz)' },
                { value: 'bass', label: 'Bass (20–250 Hz)' },
                { value: 'mid', label: 'Mid (250–2000 Hz)' },
                { value: 'treble', label: 'Treble (2–14 kHz)' },
                { value: 'full', label: 'Full Spectrum' },
            ], v => { cfg.range = v; });
            addSelect(gM, 'Mirror Direction', cfg.mirror, [
                { value: 'up', label: 'Up Only' }, { value: 'down', label: 'Down Only' }, { value: 'both', label: 'Both (Mirrored)' },
            ], v => { cfg.mirror = v; });
            els.inspectorBody.appendChild(gM);

            const gG = makeGroup('Bars & Geometry', false);
            addSlider(gG, 'Bar Count', cfg.barCount, 16, 256, 2, '', v => { cfg.barCount = v; });
            addSlider(gG, 'Bar Width', cfg.barWidth, 1, 24, 1, 'px', v => { cfg.barWidth = v; });
            addSlider(gG, 'Bar Gap', cfg.barGap, 0, 16, 1, 'px', v => { cfg.barGap = v; });
            addSlider(gG, 'Corner Radius', cfg.cornerRadius, 0, 16, 1, 'px', v => { cfg.cornerRadius = v; });
            addSlider(gG, 'Amplitude', cfg.amplitude, 20, 420, 5, 'px', v => { cfg.amplitude = v; });
            addSlider(gG, 'Radius', cfg.radius, 40, 320, 4, 'px', v => { cfg.radius = v; });
            els.inspectorBody.appendChild(gG);

            const gC = makeGroup('Color & Image Fill', true);
            addSelect(gC, 'Fill Mode', cfg.colorMode, [
                { value: 'solid', label: 'Solid Color' }, { value: 'gradient', label: 'Dual Gradient' },
                { value: 'rainbow', label: 'Rainbow Cycle' }, { value: 'image', label: 'Image Mask Inside Bars' },
            ], v => { cfg.colorMode = v; renderInspector(); });
            if (cfg.colorMode === 'image') {
                const k = meta.id === 'bass' ? 'bassBarFill' : 'trebleBarFill';
                addImageUpload(gC, 'Upload Bar Texture Image', state.images[k], img => { state.images[k] = img; }, () => { state.images[k] = null; });
            } else {
                addColor(gC, 'Primary Color', cfg.color1, v => { cfg.color1 = v; });
                if (cfg.colorMode === 'gradient') addColor(gC, 'Secondary Color', cfg.color2, v => { cfg.color2 = v; });
            }
            addSlider(gC, 'Glow Blur', cfg.glow, 0, 48, 1, 'px', v => { cfg.glow = v; });
            els.inspectorBody.appendChild(gC);
        } else if (meta.id === 'background') {
            const gI = makeGroup('Background Image', true);
            addImageUpload(gI, 'Upload Background Photo', state.images.background, img => { state.images.background = img; }, () => { state.images.background = null; });
            addSlider(gI, 'Blur Amount', cfg.blur, 0, 28, 1, 'px', v => { cfg.blur = v; });
            addSlider(gI, 'Darkness Overlay', cfg.dim, 0, 0.92, 0.04, '', v => { cfg.dim = v; });
            addSlider(gI, 'Beat-Zoom Shake', cfg.beatZoom, 0, 0.25, 0.01, '', v => { cfg.beatZoom = v; });
            addColor(gI, 'Gradient Start', cfg.color1, v => { cfg.color1 = v; });
            addColor(gI, 'Gradient End', cfg.color2, v => { cfg.color2 = v; });
            addColor(gI, 'Center Glow Color', cfg.glowColor, v => { cfg.glowColor = v; });
            addCheckbox(gI, 'Retro Synthwave Grid', cfg.showGrid, v => { cfg.showGrid = v; });
            els.inspectorBody.appendChild(gI);
        } else if (meta.id === 'logo') {
            const gL = makeGroup('Logo / Cover Art', true);
            addImageUpload(gL, 'Upload Artist Photo / Logo', state.images.logo, img => { state.images.logo = img; }, () => { state.images.logo = null; });
            addSelect(gL, 'Shape Crop', cfg.shape, [{ value: 'circle', label: 'Circle' }, { value: 'rounded', label: 'Rounded Square' }, { value: 'square', label: 'Square' }], v => { cfg.shape = v; });
            addSlider(gL, 'Size', cfg.size, 50, 420, 5, 'px', v => { cfg.size = v; });
            addSlider(gL, 'Bass-React Scale', cfg.beatReact, 0, 0.6, 0.02, '', v => { cfg.beatReact = v; });
            addColor(gL, 'Border Color', cfg.borderColor, v => { cfg.borderColor = v; });
            addSlider(gL, 'Border Width', cfg.borderWidth, 0, 14, 1, 'px', v => { cfg.borderWidth = v; });
            addSlider(gL, 'Glow Blur', cfg.glowBlur, 0, 50, 2, 'px', v => { cfg.glowBlur = v; });
            els.inspectorBody.appendChild(gL);
        } else if (meta.id === 'particles') {
            const gP = makeGroup('Particle Physics', true);
            addSlider(gP, 'Count', cfg.count, 0, 220, 5, '', v => { cfg.count = v; initParticles(); });
            addSelect(gP, 'Direction', cfg.direction, [
                { value: 'radial', label: 'Radial Outward (Trap)' }, { value: 'hyperspace', label: 'Hyperspace Warp Streaks' },
                { value: 'up', label: 'Float Up (Sparks)' }, { value: 'down', label: 'Fall Down (Rain/Snow)' },
            ], v => { cfg.direction = v; initParticles(); });
            addSlider(gP, 'Speed', cfg.speed, 0.1, 5.0, 0.1, '×', v => { cfg.speed = v; });
            addSlider(gP, 'Beat Boost', cfg.beatBoost, 0, 6.0, 0.2, '×', v => { cfg.beatBoost = v; });
            addSlider(gP, 'Size', cfg.size, 1, 8, 0.2, 'px', v => { cfg.size = v; });
            addColor(gP, 'Color', cfg.color, v => { cfg.color = v; });
            els.inspectorBody.appendChild(gP);
        } else if (meta.id === 'text') {
            const gT = makeGroup('Title, Clock & Branding', true);
            addText(gT, 'Song Title', cfg.title, v => { cfg.title = v; }, 'Track Title');
            addText(gT, 'Artist / Subtitle', cfg.artist, v => { cfg.artist = v; }, 'Nitish Khobragade');
            addSlider(gT, 'Font Size', cfg.fontSize, 16, 72, 2, 'px', v => { cfg.fontSize = v; });
            addColor(gT, 'Title Color', cfg.color, v => { cfg.color = v; });
            addColor(gT, 'Subtitle Color', cfg.subColor, v => { cfg.subColor = v; });
            addCheckbox(gT, 'Show Progress Bar', cfg.showProgress, v => { cfg.showProgress = v; });
            addColor(gT, 'Progress Color', cfg.progressColor, v => { cfg.progressColor = v; });
            addCheckbox(gT, 'Show Center Timer Clock', cfg.showClock, v => { cfg.showClock = v; });
            addSlider(gT, 'Clock Offset Y', cfg.clockOffsetY ?? 112, -300, 350, 5, 'px', v => { cfg.clockOffsetY = v; });
            addCheckbox(gT, 'Show Channel Handle', cfg.showWatermark, v => { cfg.showWatermark = v; });
            addText(gT, 'Channel Handle', cfg.watermark, v => { cfg.watermark = v; }, '@NMusicBay');
            els.inspectorBody.appendChild(gT);
        }
    }

    // ---------- Event Binding ----------
    function closeAllMobileDrawers() {
        els.leftPanel.classList.add('-translate-x-full');
        els.rightPanel.classList.add('translate-x-full');
        els.panelBackdrop.classList.add('hidden');
    }

    function openLeftDrawer(tab) {
        if (tab) switchLeftTab(tab);
        els.rightPanel.classList.add('translate-x-full');
        els.leftPanel.classList.remove('-translate-x-full');
        els.panelBackdrop.classList.remove('hidden');
    }

    function openRightDrawer() {
        els.leftPanel.classList.add('-translate-x-full');
        els.rightPanel.classList.remove('translate-x-full');
        els.panelBackdrop.classList.remove('hidden');
    }

    function bindEvents() {
        els.mode16x9Btn.addEventListener('click', () => { state.aspect = '16:9'; updateCanvasResolution(); });
        els.mode9x16Btn.addEventListener('click', () => { state.aspect = '9:16'; updateCanvasResolution(); });
        els.resolutionSelect.addEventListener('change', e => { state.resolution = Number(e.target.value); updateCanvasResolution(); });
        els.fpsSelect.addEventListener('change', e => { state.fps = Number(e.target.value); showToast(`FPS: ${state.fps}`, 'info'); });
        els.perfModeSelect.value = state.perfMode;
        els.perfModeSelect.addEventListener('change', e => {
            state.perfMode = e.target.value; initParticles();
            showToast(`Quality: ${state.perfMode.toUpperCase()}`, 'info');
        });

        els.demoBeatBtn.addEventListener('click', () => {
            state.sourceMode = 'demo';
            els.nowPlayingTitle.textContent = 'Midnight Pulse (Demo Synth)';
            els.nowPlayingSub.textContent = 'Nitish Khobragade • NMusicBay';
            playAudio();
        });
        els.audioUploadInput.addEventListener('change', e => { addFilesToJukebox(e.target.files, true); e.target.value = ''; });
        els.jukeboxAddInput.addEventListener('change', e => { addFilesToJukebox(e.target.files, state.sourceMode === 'demo'); e.target.value = ''; });
        els.jukeboxClearBtn.addEventListener('click', () => {
            state.jukebox.forEach(t => URL.revokeObjectURL(t.url));
            state.jukebox = []; state.jukeboxIndex = -1; renderJukeboxList(); showToast('JukeBox cleared', 'info');
        });
        els.jukeboxAutoPlayToggle.addEventListener('change', e => { state.jukeboxAutoPlay = e.target.checked; });

        els.shuffleModeSelect.addEventListener('change', e => {
            state.shuffleMode = e.target.value; state.shuffleElapsed = 0;
            showToast(state.shuffleMode === 'single' ? 'Single preset locked' : `Shuffle active: ${state.shuffleMode}`, 'info');
        });
        els.shuffleIntervalSelect.addEventListener('change', e => { state.shuffleInterval = e.target.value; state.shuffleElapsed = 0; });

        els.playPauseBtn.addEventListener('click', togglePlay);
        els.centerPlayOverlayBtn.addEventListener('click', togglePlay);
        els.prevTrackBtn.addEventListener('click', prevTrack);
        els.nextTrackBtn.addEventListener('click', nextTrack);
        els.skipBackBtn.addEventListener('click', () => skipSeconds(-10));
        els.skipFwdBtn.addEventListener('click', () => skipSeconds(10));
        els.loopBtn.addEventListener('click', () => {
            state.loop = !state.loop;
            els.audioElement.loop = state.jukebox.length <= 1 && state.loop;
            els.loopBtn.className = state.loop
                ? 'w-8 h-8 rounded-lg border border-cyan-500/50 bg-cyan-500/15 text-cyan-300 transition flex items-center justify-center shrink-0'
                : 'w-8 h-8 rounded-lg border border-slate-700/80 bg-studio-800 text-slate-500 transition flex items-center justify-center shrink-0';
        });
        els.seekBar.addEventListener('input', e => {
            const pct = Number(e.target.value) / 100;
            if (state.sourceMode === 'file' && isFinite(els.audioElement.duration)) els.audioElement.currentTime = pct * els.audioElement.duration;
            else state.demoElapsed = pct * state.demoDuration;
        });
        els.volumeSlider.addEventListener('input', e => {
            state.volume = Number(e.target.value); state.muted = state.volume === 0;
            if (gainNode) gainNode.gain.value = state.volume;
            els.volumeIcon.className = state.muted ? 'fa-solid fa-volume-xmark text-xs text-rose-400' : 'fa-solid fa-volume-high text-xs';
        });
        els.muteBtn.addEventListener('click', () => {
            state.muted = !state.muted; if (gainNode) gainNode.gain.value = state.muted ? 0 : state.volume;
            els.volumeIcon.className = state.muted ? 'fa-solid fa-volume-xmark text-xs text-rose-400' : 'fa-solid fa-volume-high text-xs';
        });

        els.audioElement.addEventListener('ended', () => {
            if (state.jukebox.length > 1 && state.jukeboxAutoPlay) {
                if (state.jukeboxIndex + 1 < state.jukebox.length) { playJukeboxTrack(state.jukeboxIndex + 1); return; }
                if (state.loop) { playJukeboxTrack(0); return; }
            }
            if (!state.loop) { pauseAudio(); if (state.isRecording) stopRecording(); }
        });

        els.snapshotBtn.addEventListener('click', () => {
            const a = document.createElement('a'); a.download = `nmusicbay-frame-${Date.now()}.png`; a.href = canvas().toDataURL('image/png'); a.click();
            showToast('Frame saved as PNG!', 'success');
        });
        els.fullscreenBtn.addEventListener('click', () => {
            if (!document.fullscreenElement) els.canvasStage.requestFullscreen?.().catch(() => {});
            else document.exitFullscreen?.().catch(() => {});
        });

        els.exportVideoBtn.addEventListener('click', toggleRecording);
        els.stopRecordBtn.addEventListener('click', stopRecording);
        els.closeExportModalBtn.addEventListener('click', closeExportModal);
        els.cancelExportBtn.addEventListener('click', closeExportModal);
        els.copyMetadataBtn.addEventListener('click', () => {
            navigator.clipboard?.writeText(buildMetadataText()).then(() => showToast('Copyright credits copied!', 'success')).catch(() => showToast('Copy failed', 'error'));
        });
        els.confirmExportBtn.addEventListener('click', () => {
            closeExportModal();
            startRecording({
                fileName: els.expFileName.value,
                presetSize: els.expPresetSize.value,
                fps: els.expFps.value,
                bitrateMbps: els.expBitrate.value,
                codec: els.expCodec.value,
                includeAudio: els.expIncludeAudio.checked,
                saveMetaSidecar: els.expSaveMetaSidecar.checked,
            });
        });
        els.exportModal.addEventListener('click', e => { if (e.target === els.exportModal) closeExportModal(); });

        els.tabPresetsBtn.addEventListener('click', () => switchLeftTab('presets'));
        els.tabJukeboxBtn.addEventListener('click', () => switchLeftTab('jukebox'));
        els.tabLayersBtn.addEventListener('click', () => switchLeftTab('layers'));
        els.presetSearchInput.addEventListener('input', e => renderPresetGrid(e.target.value));

        els.fftSizeSelect.value = String(state.fftSize);
        els.fftSizeSelect.addEventListener('change', e => { state.fftSize = Number(e.target.value); updateAnalyserSettings(); });
        els.smoothingSlider.addEventListener('input', e => { state.smoothing = Number(e.target.value); els.smoothingVal.textContent = state.smoothing.toFixed(2); updateAnalyserSettings(); });

        els.inspectorVisibleToggle.addEventListener('change', e => { state.config[state.selectedLayer].visible = e.target.checked; renderLayerTree(); });
        els.resetPresetBtn.addEventListener('click', () => applyPreset(state.activePresetId));
        els.randomizeBtn.addEventListener('click', () => applyPreset(PRESETS[Math.floor(Math.random() * PRESETS.length)].id));

        els.toggleLeftPanelBtn.addEventListener('click', () => openLeftDrawer());
        els.toggleRightPanelBtn.addEventListener('click', openRightDrawer);
        els.closeLeftPanelBtn.addEventListener('click', closeAllMobileDrawers);
        els.closeRightPanelBtn.addEventListener('click', closeAllMobileDrawers);
        els.panelBackdrop.addEventListener('click', closeAllMobileDrawers);

        document.querySelectorAll('[data-mob-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const t = btn.dataset.mobTab;
                if (t === 'inspector') openRightDrawer();
                else openLeftDrawer(t);
            });
        });

        document.addEventListener('keydown', e => {
            if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
                e.preventDefault(); togglePlay();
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
        renderJukeboxList();
        renderLayerTree();
        renderInspector();
        updateCanvasResolution();
        bindEvents();
        requestAnimationFrame(renderFrame);
    });
})();
