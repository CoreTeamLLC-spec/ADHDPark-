/* ============================================================
   CoreTeam.LLC — app.js
   ============================================================ */

'use strict';

const PROJECTS_INDEX = './data/projects/index.json';
const PROJECTS_DIR = './data/projects/';
const CREDITS_FILE = './data/credits.json';
let projectRecordsPromise = null;

const PLAY_ICON = '<path d="M8 5v14l11-7z"/>';
const PAUSE_ICON = '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>';

function t(key, fallback) {
    return window.I18n ? window.I18n.t(key, fallback) : (fallback !== undefined ? fallback : key);
}

const appState = {
    projects: [],
    tracks: [],
    playlists: {},
    tracksLoaded: false,
    favorites: readFavorites(),
    credits: [],
    creditsLoaded: false,
    creditsLoading: false
};

const appUi = {
    main: document.getElementById('main'),
    trackList: document.getElementById('trackList'),
    projectsGrid: document.getElementById('projectsGrid'),
    projectPage: document.getElementById('projectPage'),
    creditsGrid: document.getElementById('creditsGrid')
};

/* ---------- helpers ---------- */
function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));
}

function formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) return '0:00';
    const total = Math.floor(seconds);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = String(total % 60).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

function formatTotalDuration(indices) {
    let total = 0;
    indices.forEach((index) => {
        const track = appState.tracks[index];
        if (track && track.duration) total += track.duration;
    });
    if (!total) return '';
    const minutes = Math.round(total / 60);
    const minUnit = t('playlist.minUnit', 'min');
    const hourUnit = t('playlist.hourUnit', 'h');
    if (minutes >= 60) {
        const hours = Math.floor(minutes / 60);
        const rest = minutes % 60;
        return rest ? `${hours} ${hourUnit} ${rest} ${minUnit}` : `${hours} ${hourUnit}`;
    }
    return `${minutes} ${minUnit}`;
}

function trackCountLabel(count) {
    const lang = window.I18n ? window.I18n.getLang() : 'en';
    if (lang === 'ru') {
        const n10 = count % 10;
        const n100 = count % 100;
        if (n10 === 1 && n100 !== 11) return t('playlist.trackOne', 'трек');
        if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return t('playlist.trackFew', 'трека');
        return t('playlist.trackMany', 'треков');
    }
    return count === 1 ? t('playlist.trackOne', 'track') : t('playlist.tracks', 'tracks');
}

/* ---------- views ---------- */
function showView(name) {
    document.querySelectorAll('.view').forEach(view => view.classList.remove('active'));
    const target = document.getElementById('view-' + name);
    if (target) target.classList.add('active');

    document.querySelectorAll('.side-nav a').forEach(link => {
        const isActive = link.dataset.view === (name === 'project-page' ? 'projects' : name);
        link.classList.toggle('active', isActive);
        if (isActive) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });

    const main = appUi.main;
    if (main) main.scrollTop = 0;
    window.scrollTo(0, 0);
    closeMobileMenu();
}

/* ---------- navigation ---------- */
document.querySelectorAll('.side-nav a').forEach(link => {
    link.addEventListener('click', () => {
        const view = link.dataset.view;
        const isCurrent = location.hash === link.getAttribute('href');
        if (isCurrent) showView(view);
        closeMobileMenu();
    });
});

document.querySelectorAll('[data-view-link]').forEach(link => {
    link.addEventListener('click', (event) => {
        if (location.hash === '' || location.hash === '#') {
            event.preventDefault();
            showView('home');
            history.replaceState(null, '', location.pathname + location.search);
        }
    });
});

/* ---------- navigation on small screens ---------- */
const menuBtn = document.getElementById('menuBtn');
const siteNav = document.getElementById('siteNav');
const header = document.querySelector('.site-header');

function setMobileMenu(open) {
    siteNav.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
}

function closeMobileMenu() {
    if (!siteNav.classList.contains('open')) return;
    if (siteNav.contains(document.activeElement) && menuBtn.getClientRects().length) menuBtn.focus();
    setMobileMenu(false);
}

menuBtn.addEventListener('click', () => {
    const open = !siteNav.classList.contains('open');
    setMobileMenu(open);
    if (open) siteNav.querySelector('a').focus();
});
header.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented && siteNav.classList.contains('open')) {
        menuBtn.focus();
        closeMobileMenu();
    }
});
document.addEventListener('click', event => {
    if (!siteNav.contains(event.target) && !menuBtn.contains(event.target)) closeMobileMenu();
});
window.matchMedia('(max-width: 700px)').addEventListener('change', closeMobileMenu);
document.querySelector('.skip-link').addEventListener('click', event => {
    event.preventDefault();
    appUi.main.focus();
});

/* ---------- project helpers ---------- */
function getProjectIcon(project, size) {
    size = size || 128;
    if (project.icon && typeof project.icon === 'object') {
        const sizes = Object.keys(project.icon).map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b);
        if (project.icon[size]) return project.icon[size];
        const bigger = sizes.find(s => s >= size);
        return project.icon[bigger || sizes[sizes.length - 1]] || '';
    }
    return project.logo || project.cover || '';
}

function getProjectCover(project) {
    return project.cover
        || (Array.isArray(project.screenshots) && project.screenshots[0])
        || project.logo
        || getProjectIcon(project, 512)
        || '';
}

function findProject(projectId) {
    if (!projectId) return null;
    return appState.projects.find(project => project.id === projectId) || null;
}

function getPlaylistCover(projectId, firstTrack) {
    const project = findProject(projectId);
    if (project) {
        const cover = getProjectCover(project);
        if (cover) return cover;
        const icon = getProjectIcon(project, 256);
        if (icon) return icon;
    }
    return firstTrack && firstTrack.cover ? firstTrack.cover : '';
}

function getPlaylistTitle(projectId) {
    const project = findProject(projectId);
    return (project && project.title) || projectId || 'Playlist';
}

function normalizeLinks(links) {
    if (!Array.isArray(links)) return [];
    return links.flatMap(link => {
        const url = typeof link?.url === 'string' ? link.url.trim() : '';
        if (!url) return [];
        try {
            const parsed = new URL(url, location.href);
            if (!['https:', 'http:'].includes(parsed.protocol)) return [];
            const isExternal = parsed.origin !== location.origin;
            return [{
                label: String(link.label || url),
                url: parsed.href,
                host: isExternal ? String(link.source || parsed.hostname) : '',
                isExternal
            }];
        } catch { return []; }
    });
}

/* ---------- project loading ---------- */
function loadProjectRecords() {
    if (projectRecordsPromise) return projectRecordsPromise;

    projectRecordsPromise = (async () => {
        const indexResponse = await fetch(PROJECTS_INDEX, { cache: 'no-cache' });
        if (!indexResponse.ok) throw new Error(`${t('errors.projectsNotFound', 'Projects index not found')} (${indexResponse.status})`);

        const entries = await indexResponse.json();
        if (!Array.isArray(entries)) throw new Error('projects/index.json must be an array');

        const results = await Promise.allSettled(entries.map(entry => {
            const file = typeof entry === 'string'
                ? `${entry.trim()}.json`
                : entry && typeof entry.file === 'string' ? entry.file.trim() : '';
            if (!file || file.startsWith('/') || file.split('/').includes('..')) {
                return Promise.reject(new Error(`Invalid project file: ${file}`));
            }
            const url = PROJECTS_DIR + file.split('/').map(encodeURIComponent).join('/');
            return fetch(url, { cache: 'no-cache' }).then(response => {
                if (!response.ok) throw new Error(`404: ${file}`);
                return response.json();
            });
        }));

        const records = results
            .filter(result => result.status === 'fulfilled' && result.value && result.value.id)
            .map(result => result.value);
        const failed = results.filter(result => result.status === 'rejected');
        if (failed.length) console.warn('[projects] failed:', failed.map(item => item.reason && item.reason.message));
        return records;
    })();

    projectRecordsPromise.catch(() => { projectRecordsPromise = null; });
    return projectRecordsPromise;
}

async function loadProjects() {
    try {
        appState.projects = await loadProjectRecords();
        renderProjectGrids();
    } catch (error) {
        console.error('[projects]', error);
        const message = `<div class="empty-state empty-state-error">${escapeHtml(error.message)}</div>`;
        if (appUi.projectsGrid) appUi.projectsGrid.innerHTML = message;
    }
}

function createProjectCard(project) {
    const card = document.createElement('a');
    card.className = 'project-card';
    card.href = '#project/' + encodeURIComponent(project.id);
    card.setAttribute('aria-label', `${t('projects.open', 'Open project')}: ${project.title || ''}`);
    if (project.id) card.dataset.projectId = project.id;

    const cover = getProjectCover(project);
    const category = projectText(project, 'category');
    const version = project.version || '';
    const updated = project.updated || '';
    const title = project.title || '';
    const letter = title.trim().charAt(0).toUpperCase() || '?';

    card.innerHTML = `
        <div class="project-card-media">
            ${cover
                ? `<img src="${escapeHtml(cover)}" alt="" loading="lazy" decoding="async">`
                : `<span class="project-card-fallback" aria-hidden="true">${escapeHtml(letter)}</span>`}
            <span class="project-card-shade" aria-hidden="true"></span>
            ${category ? `<span class="project-card-tag">${escapeHtml(category)}</span>` : ''}
            <span class="project-card-open" aria-hidden="true">
                <span>${escapeHtml(t('projects.open', 'Open project'))}</span>
                <svg viewBox="0 0 24 24"><path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z"/></svg>
            </span>
        </div>
        <div class="project-card-body">
            <h3 class="project-card-title">${escapeHtml(title)}</h3>
            <p class="project-card-desc">${escapeHtml(projectText(project, 'description'))}</p>
            <div class="project-card-foot">
                ${version ? `<span class="project-card-ver">v${escapeHtml(version)}</span>` : '<span></span>'}
                ${updated ? `<span>${escapeHtml(updated)}</span>` : ''}
            </div>
        </div>
    `;

    return card;
}

function renderProjectGrids() {
    if (!appUi.projectsGrid) return;
    const projects = appState.projects;
    if (!projects.length) {
        appUi.projectsGrid.innerHTML = `<div class="empty-state">${escapeHtml(t('projects.empty', 'No projects yet.'))}</div>`;
        return;
    }
    appUi.projectsGrid.replaceChildren(...projects.map(createProjectCard));
}

function projectText(project, field) {
    const lang = window.I18n?.getLang() || 'en';
    return project.translations?.[lang]?.[field] || project[field] || '';
}

/* ---------- project page ---------- */
function openProject(id) {
    const project = appState.projects.find(item => item.id === id);
    if (!project) {
        showView('projects');
        return;
    }

    window.__currentProjectId = project.id;

    const banner = project.banner || getProjectCover(project);
    const avatar = project.avatar || getProjectIcon(project, 256);
    const screenshots = (Array.isArray(project.screenshots) ? project.screenshots : []).filter(Boolean);
    const links = normalizeLinks(project.links);
    const description = projectText(project, 'fullDescription') || projectText(project, 'description');
    const facts = [
        [t('projects.version', 'Version'), project.version ? `v${project.version}` : ''],
        [t('projects.size', 'Size'), project.size],
        [t('projects.updated', 'Updated'), project.updated]
    ].filter(([, value]) => value);

    appUi.projectPage.innerHTML = `
        <a class="release-back" href="#projects"><span aria-hidden="true">←</span> ${escapeHtml(t('projects.back', 'Back to projects'))}</a>
        <div class="build-layout">
            <section class="build-intro${banner ? ' build-intro-banner' : ''}">
                ${banner ? `<img class="build-banner" src="${escapeHtml(banner)}" alt="" decoding="async">` : ''}
                <div class="build-copy">
                    ${avatar ? `<img class="build-avatar" src="${escapeHtml(avatar)}" width="256" height="256" alt="" decoding="async">` : ''}
                    <p class="build-byline">${escapeHtml(project.developer || '')}</p>
                    <h1>${escapeHtml(project.title || '')}</h1>
                    ${description ? `<p class="build-description">${escapeHtml(description)}</p>` : ''}
                </div>
            </section>
            <section class="build-downloads" aria-labelledby="buildTitle">
                <h2 id="buildTitle">${escapeHtml(t('projects.builds', 'Downloads'))}</h2>
                ${facts.length ? `<dl class="build-facts">${facts.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>` : ''}
                ${links.length ? `<ul class="build-links">${links.map(link => `
                    <li><a class="build-link" href="${escapeHtml(link.url)}" ${link.isExternal ? 'target="_blank" rel="noopener noreferrer"' : 'download'}>
                        <span class="build-link-text"><strong>${escapeHtml(link.label)}</strong><small>${escapeHtml(link.isExternal ? `${link.host} · ${t('projects.externalHint', 'opens in a new tab')}` : t('projects.download', 'Download'))}</small></span>
                        <svg viewBox="0 0 24 24" aria-hidden="true">${link.isExternal ? '<path d="M6 18 18 6M8 6h10v10"/>' : '<path d="M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4"/>'}</svg>
                    </a></li>`).join('')}</ul>` : `<p class="build-unavailable">${escapeHtml(t('projects.noBuilds', 'No downloads are available for this project yet.'))}</p>`}
            </section>
        </div>
        ${screenshots.length ? `<section class="build-gallery" aria-labelledby="galleryTitle">
            <h2 id="galleryTitle">${escapeHtml(t('projects.screenshots', 'Screenshots'))}</h2>
            <div class="build-gallery-grid">${screenshots.map((src, index) => `
                <button class="screenshot-item" type="button" data-index="${index}" aria-label="${escapeHtml(t('projects.screenshots', 'Screenshots'))} ${index + 1}">
                    <img src="${escapeHtml(src)}" alt="" loading="lazy" decoding="async">
                </button>`).join('')}</div>
        </section>` : ''}
    `;

    showView('project-page');
    appUi.projectPage.querySelectorAll('.screenshot-item').forEach(item => {
        item.addEventListener('click', () => openLightbox(screenshots, Number(item.dataset.index)));
    });
}

/* ---------- lightbox ---------- */
function openLightbox(images, startIndex) {
    const list = images.filter(Boolean);
    if (!list.length) return;

    let current = Math.max(0, Math.min(startIndex, list.length - 1));
    const previousFocus = document.activeElement;

    const lightbox = document.createElement('div');
    lightbox.className = 'lightbox';
    lightbox.setAttribute('role', 'dialog');
    lightbox.setAttribute('aria-modal', 'true');
    lightbox.setAttribute('aria-label', 'Screenshots');
    lightbox.innerHTML = `
        <div class="lightbox-backdrop"></div>
        <button class="lightbox-arrow lightbox-prev" aria-label="Previous image">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>
        </button>
        <figure class="lightbox-figure">
            <img src="${escapeHtml(list[current])}" alt="">
        </figure>
        <button class="lightbox-arrow lightbox-next" aria-label="Next image">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.59 16.59 10 18l6-6-6-6-1.41 1.41L13.17 12z"/></svg>
        </button>
        <div class="lightbox-counter">${current + 1} / ${list.length}</div>
        <button class="lightbox-close" aria-label="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z"/></svg>
        </button>
    `;

    document.body.appendChild(lightbox);
    document.body.classList.add('lightbox-open');
    requestAnimationFrame(() => lightbox.classList.add('open'));

    const imageEl = lightbox.querySelector('img');
    const counterEl = lightbox.querySelector('.lightbox-counter');
    const prevBtn = lightbox.querySelector('.lightbox-prev');
    const nextBtn = lightbox.querySelector('.lightbox-next');
    const closeBtn = lightbox.querySelector('.lightbox-close');

    if (list.length <= 1) {
        prevBtn.hidden = true;
        nextBtn.hidden = true;
        counterEl.hidden = true;
    }

    const render = () => {
        imageEl.src = list[current];
        counterEl.textContent = `${current + 1} / ${list.length}`;
        [current - 1, current + 1].forEach((neighbor) => {
            if (neighbor >= 0 && neighbor < list.length) {
                const img = new Image();
                img.src = list[neighbor];
            }
        });
    };

    const goPrev = () => { current = (current - 1 + list.length) % list.length; render(); };
    const goNext = () => { current = (current + 1) % list.length; render(); };

    let closed = false;
    const close = () => {
        if (closed) return;
        closed = true;
        lightbox.classList.remove('open');
        document.body.classList.remove('lightbox-open');
        document.removeEventListener('keydown', onKey);
        if (previousFocus && previousFocus.focus) previousFocus.focus({ preventScroll: true });
        setTimeout(() => lightbox.remove(), 260);
    };

    const onKey = (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            close();
        } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            goPrev();
        } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            goNext();
        }
    };

    lightbox.querySelector('.lightbox-backdrop').addEventListener('click', close);
    closeBtn.addEventListener('click', close);
    prevBtn.addEventListener('click', goPrev);
    nextBtn.addEventListener('click', goNext);
    document.addEventListener('keydown', onKey);
    closeBtn.focus({ preventScroll: true });

    let touchStartX = 0;
    let touchStartY = 0;
    lightbox.addEventListener('touchstart', (event) => {
        touchStartX = event.changedTouches[0].screenX;
        touchStartY = event.changedTouches[0].screenY;
    }, { passive: true });
    lightbox.addEventListener('touchend', (event) => {
        const deltaX = touchStartX - event.changedTouches[0].screenX;
        const deltaY = touchStartY - event.changedTouches[0].screenY;
        if (Math.abs(deltaX) > 50 && Math.abs(deltaX) > Math.abs(deltaY)) {
            if (deltaX > 0) goNext();
            else goPrev();
        }
    }, { passive: true });
}

/* ---------- tracks / playlists ---------- */
function ytIdFromUrl(url) {
    const match = String(url || '').match(/(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/i);
    return match ? match[1] : null;
}

function normalizeTrack(item, globalIndex) {
    const youtubeId = ytIdFromUrl(item.url);
    const projectId = item.project || 'Default';
    const knownDuration = Number(item.duration);

    const base = {
        title: item.title || 'Untitled',
        author: item.author || 'Unknown',
        cover: item.cover || '',
        project: projectId,
        duration: Number.isFinite(knownDuration) && knownDuration > 0 ? knownDuration : null,
        _globalIndex: globalIndex
    };

    if (youtubeId) {
        return {
            ...base,
            type: 'youtube',
            id: youtubeId,
            cover: item.cover || `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`
        };
    }

    return {
        ...base,
        type: 'audio',
        src: item.url
    };
}

async function loadTracks() {
    if (appUi.trackList) {
        appUi.trackList.innerHTML = `<div class="empty-state">${escapeHtml(t('playlist.loading', 'Loading...'))}</div>`;
    }

    try {
        // Soundtracks are declared in the same JSON files as their projects.
        const projects = await loadProjectRecords();
        const tracks = projects.flatMap(project =>
            Array.isArray(project.tracks)
                ? project.tracks.filter(track => track && typeof track.url === 'string' && track.url.trim())
                    .map(track => ({ ...track, project: project.id }))
                : []
        )
            .map((item, index) => normalizeTrack(item, index));

        appState.tracks = tracks;

        const playlists = Object.create(null);
        tracks.forEach((track, index) => {
            const id = track.project || 'Default';
            if (!playlists[id]) playlists[id] = [];
            playlists[id].push(index);
        });
        appState.playlists = playlists;

        if (window.Player) {
            window.Player.setTracks(tracks);
            const pending = tracks[window.Player.state._pendingIndex];
            window.Player.setQueue(playlists[pending?.project] || Object.values(playlists)[0] || []);
            window.Player.restorePending();
        }
        appState.tracksLoaded = true;
    } catch (error) {
        console.error('[tracks]', error);
        if (appUi.trackList) {
            appUi.trackList.innerHTML = `<div class="empty-state empty-state-error">${escapeHtml(error.message)}</div>`;
        }
    }
}

function trackListMeta(indices) {
    return [
        `${indices.length} ${trackCountLabel(indices.length)}`,
        formatTotalDuration(indices)
    ].filter(Boolean).join(' / ');
}

function readFavorites() {
    try {
        const saved = JSON.parse(localStorage.getItem('ct-music-favorites'));
        return new Set(Array.isArray(saved) ? saved.filter(key => typeof key === 'string') : []);
    } catch { return new Set(); }
}

function trackKey(track) {
    return JSON.stringify([track.project, track.src || track.id]);
}

const HEART_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 4.5 13a4.5 4.5 0 0 1 6.4-6.4L12 7.7l1.1-1.1a4.5 4.5 0 1 1 6.4 6.4Z"/></svg>';

function libraryPlaylists() {
    return [
        ...Object.entries(appState.playlists).map(([name, indices]) => ({
            route: `project/${encodeURIComponent(name)}`,
            title: getPlaylistTitle(name),
            indices,
            cover: getPlaylistCover(name, appState.tracks[indices[0]])
        })),
        { route: 'all', title: t('playlist.allTracks', 'All tracks'), indices: appState.tracks.map((_, index) => index) },
        { route: 'favorites', title: t('playlist.favorites', 'Favorites'), indices: appState.tracks.flatMap((track, index) => appState.favorites.has(trackKey(track)) ? [index] : []) }
    ];
}

function playlistRoute(hash = location.hash) {
    return hash.startsWith('#music/') ? hash.slice('#music/'.length) : '';
}

function isMusicRoute(hash) {
    return hash === '#music' || hash.startsWith('#music/');
}

function updateDurationInPlaylist(track) {
    const cell = appUi.trackList.querySelector(`[data-track="${track._globalIndex}"] .sound-time`);
    if (cell) cell.textContent = formatTime(track.duration);
    const playlists = libraryPlaylists();
    appUi.trackList.querySelectorAll('[data-playlist]').forEach(node => {
        const list = playlists.find(item => item.route === node.dataset.playlist);
        if (list) node.querySelector('.sound-meta').textContent = trackListMeta(list.indices);
    });
}

function playlistCover(list, index, className) {
    const art = list.cover ? `<img src="${escapeHtml(list.cover)}" alt="" width="500" height="500" decoding="async">`
        : list.route === 'favorites' ? HEART_ICON : '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h9"/></svg>';
    return `<span aria-hidden="true" class="${className} cover-${list.cover ? 'art' : list.route}" style="view-transition-name: playlist-cover-${index}">${art}</span>`;
}

function renderPlaylistPage({ focus = false } = {}) {
    const container = appUi.trackList;
    if (!container || !appState.tracksLoaded) return;

    const lists = libraryPlaylists();
    const route = playlistRoute();
    const index = lists.findIndex(list => list.route === route);
    const list = lists[index];
    if (!list) {
        container.innerHTML = `
            <header class="music-heading">
                <h1 tabindex="-1">${escapeHtml(t('playlist.title', 'Music'))}</h1>
                <p>${escapeHtml(t('playlist.libraryIntro', 'Game soundtracks and your saved tracks.'))}</p>
            </header>
            <ul class="music-shelf" aria-label="${escapeHtml(t('playlist.library', 'Playlists'))}">
                ${lists.map((item, i) => `<li><a class="playlist-tile" data-playlist="${escapeHtml(item.route)}" href="#music/${escapeHtml(item.route)}">
                    ${playlistCover(item, i, 'playlist-tile-cover')}
                    <span class="playlist-tile-text"><strong>${escapeHtml(item.title)}</strong><span class="sound-meta">${escapeHtml(trackListMeta(item.indices))}</span></span>
                    <svg class="playlist-tile-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
                </a></li>`).join('')}
            </ul>`;
    } else {
        const { indices } = list;
        container.innerHTML = `
            <a class="release-back music-back" href="#music"><span aria-hidden="true">←</span> ${escapeHtml(t('playlist.library', 'Playlists'))}</a>
            <section class="sound-album" data-playlist="${escapeHtml(route)}" aria-labelledby="playlist-title">
                ${playlistCover(list, index, 'sound-sleeve')}
                <div class="sound-content">
                    <div class="sound-header">
                        <div><h1 id="playlist-title" tabindex="-1">${escapeHtml(list.title)}</h1><p class="sound-meta">${escapeHtml(trackListMeta(indices))}</p></div>
                        ${indices.length ? `<button class="sound-play" type="button" data-play-album><svg viewBox="0 0 24 24" aria-hidden="true">${PLAY_ICON}</svg><span>${escapeHtml(t('playlist.playList', 'Play playlist'))}</span></button>` : ''}
                    </div>
                    ${indices.length ? `<ol class="sound-tracks">${indices.map((id, position) => {
                        const track = appState.tracks[id];
                        return `<li>
                            <button class="sound-track" type="button" data-track="${id}" aria-pressed="false">
                                <span class="sound-number" aria-hidden="true"><span>${position + 1}</span><svg viewBox="0 0 24 24">${PLAY_ICON}</svg></span>
                                <span class="sound-track-text"><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(track.author)}</span></span>
                                <span class="sound-time">${track.duration ? formatTime(track.duration) : '—'}</span>
                            </button>
                            <button class="sound-favorite" type="button" data-favorite="${id}" aria-pressed="${appState.favorites.has(trackKey(track))}" aria-label="${escapeHtml(t('playlist.favorites', 'Favorites') + ': ' + track.title)}">${HEART_ICON}</button>
                        </li>`;
                    }).join('')}</ol>` : `<p class="sound-empty">${escapeHtml(route === 'favorites' ? t('playlist.favoritesEmpty', 'Tap the heart next to a track to save it here.') : t('playlist.empty', 'No tracks.'))}</p>`}
                </div>
            </section>`;
    }
    syncPlaylistPlaying();
    if (focus) container.querySelector('h1')?.focus({ preventScroll: true });
}

appUi.trackList.addEventListener('click', event => {
    const favorite = event.target.closest('[data-favorite]');
    if (favorite) {
        const track = appState.tracks[Number(favorite.dataset.favorite)];
        if (!track) return;
        const key = trackKey(track);
        const added = !appState.favorites.delete(key);
        if (added) appState.favorites.add(key);
        try { localStorage.setItem('ct-music-favorites', JSON.stringify([...appState.favorites])); } catch { /* storage disabled */ }
        favorite.setAttribute('aria-pressed', String(added));
        if (playlistRoute() === 'favorites') {
            const next = favorite.closest('li').nextElementSibling || favorite.closest('li').previousElementSibling;
            const nextId = next?.querySelector('[data-favorite]').dataset.favorite;
            renderPlaylistPage();
            (appUi.trackList.querySelector(`[data-favorite="${nextId}"]`) || appUi.trackList.querySelector('h1'))?.focus({ preventScroll: true });
        }
        return;
    }

    const button = event.target.closest('button[data-track], button[data-play-album]');
    if (!button || !window.Player) return;
    const list = libraryPlaylists().find(item => item.route === playlistRoute());
    if (!list?.indices.length) return;
    const { indices } = list;
    const player = window.Player;
    player.setQueue(indices);
    const current = player.state.currentIndex;
    const index = button.hasAttribute('data-track') ? Number(button.dataset.track)
        : indices.includes(current) ? current : indices[0];
    if (current === index) player.togglePlay();
    else {
        player.selectTrack(index);
        player.playTrack();
    }
    syncPlaylistPlaying();
});

function syncPlaylistPlaying() {
    if (!window.Player) return;
    const { currentIndex, isPlaying } = window.Player.state;
    appUi.trackList.querySelectorAll('[data-track]').forEach(row => {
        const current = Number(row.dataset.track) === currentIndex;
        row.classList.toggle('is-current', current);
        row.setAttribute('aria-pressed', String(current && isPlaying));
        row.querySelector('svg').innerHTML = current && isPlaying ? PAUSE_ICON : PLAY_ICON;
    });
    const button = appUi.trackList.querySelector('[data-play-album]');
    if (button) {
        const list = libraryPlaylists().find(item => item.route === button.closest('[data-playlist]').dataset.playlist);
        const active = isPlaying && list?.indices.includes(currentIndex);
        button.querySelector('svg').innerHTML = active ? PAUSE_ICON : PLAY_ICON;
        button.querySelector('span').textContent = active ? t('playlist.pause', 'Pause') : t('playlist.playList', 'Play playlist');
    }
}

/* ---------- credits ---------- */
const SOCIAL_ICONS = {
    github: '<path d="M12 .5C5.73.5.5 5.73.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56v-2.01c-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.08 0 4.41-2.69 5.38-5.25 5.67.41.35.78 1.05.78 2.12v3.14c0 .31.21.68.8.56A10.52 10.52 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5z"/>',
    telegram: '<path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z"/>',
    youtube: '<path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.2 3.6z"/>',
    discord: '<path d="M19 8H5a3 3 0 0 0-3 3v5a3 3 0 0 0 3 3h1l2 3h8l2-3h1a3 3 0 0 0 3-3v-5a3 3 0 0 0-3-3zM7.5 15A1.5 1.5 0 1 1 9 13.5 1.5 1.5 0 0 1 7.5 15zm9 0A1.5 1.5 0 1 1 18 13.5 1.5 1.5 0 0 1 16.5 15z"/>',
    twitter: '<path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-4.9-6.4L6.4 22H3.3l7.3-8.3L2.8 2h6.4l4.4 5.8L18.9 2zm-1.1 18h1.7L8.3 3.8H6.5L17.8 20z"/>',
    instagram: '<path d="M12 2.2c3.2 0 3.6 0 4.9.1 1.2.1 1.8.3 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1 .4 2.2.1 1.3.1 1.7.1 4.9s0 3.6-.1 4.9c-.1 1.2-.3 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1 .4-2.2.4-1.3.1-1.7.1-4.9.1s-3.6 0-4.9-.1c-1.2-.1-1.8-.3-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.9c.1-1.2.3-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1-.4 2.2-.4C8.4 2.2 8.8 2.2 12 2.2zM12 5.8a6.2 6.2 0 1 0 0 12.4 6.2 6.2 0 0 0 0-12.4zm0 10.2a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.4-11.7a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8z"/>',
    tiktok: '<path d="M16.6 5.8c.9.6 2 1 3.2 1v2.7c-1.3 0-2.6-.4-3.7-1.1v5.8c0 2.9-2.4 5.3-5.3 5.3s-5.3-2.4-5.3-5.3 2.4-5.3 5.3-5.3c.3 0 .5 0 .8.1v2.7c-.3-.1-.5-.2-.8-.2-1.5 0-2.7 1.2-2.7 2.7s1.2 2.7 2.7 2.7 2.7-1.2 2.7-2.7V2h2.6c0 1.4.5 2.7 1.5 3.8z"/>',
    facebook: '<path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.6V5c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4V11H7.7v3h2.6v8h3.2z"/>',
    twitch: '<path d="M4 3h16v11l-4 4h-4l-3 3H6v-3H4V3zm3 3v8h3v2h2l2-2h3V6H7z"/>',
    linkedin: '<path d="M4 4h4v16H4zM10 8h4v2.1c.6-1.2 2-2.1 3.7-2.1 3 0 4.3 1.8 4.3 5V20h-4v-6.2c0-1.6-.6-2.6-1.9-2.6-1.4 0-2.1 1-2.1 2.6V20h-4V8z"/>',
    vk: '<path d="M20 4H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3v3l4-3h7a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/>',
    website: '<path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm6.93 6h-2.95c-.32-1.25-.78-2.45-1.38-3.56 1.84.63 3.37 1.91 4.33 3.56zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2 0 .68.06 1.34.14 2H4.26zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56-1.84-.63-3.37-1.9-4.33-3.56zm2.95-8H5.08c.96-1.66 2.49-2.93 4.33-3.56C8.81 5.55 8.35 6.75 8.03 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2 0-.68.07-1.35.16-2h4.68c.09.65.16 1.32.16 2 0 .68-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95c-.96 1.65-2.49 2.93-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2 0-.68-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z"/>',
    email: '<path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z"/>',
    donation: '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>',
    external: '<path d="M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"/>'
};

const SOCIAL_ALIASES = {
    x: 'twitter',
    tw: 'twitch',
    fb: 'facebook',
    li: 'linkedin',
    in: 'linkedin',
    tg: 'telegram',
    yt: 'youtube',
    ig: 'instagram',
    site: 'website',
    web: 'website',
    mail: 'email',
    donate: 'donation',
    donatealerts: 'donation'
};

function safeMediaUrl(value) {
    const url = String(value || '').trim();
    if (!url || /^javascript:/i.test(url)) return '';
    return url;
}

function getSocialIcon(icon) {
    const key = SOCIAL_ALIASES[icon] || icon || 'external';
    return SOCIAL_ICONS[key] || '';
}

function socialIconMarkup(icon) {
    const path = getSocialIcon(icon);
    return path ? `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>` : '';
}

function socialLinksMarkup(socials) {
    return normalizeSocials(socials).map(social => `
        <a class="credit-social" href="${escapeHtml(social.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(social.label)}" aria-label="${escapeHtml(social.label)}">
            ${socialIconMarkup(social.icon)}
            <span>${escapeHtml(social.label)}</span>
        </a>
    `).join('');
}

function normalizeSocials(socials) {
    if (!Array.isArray(socials)) return [];
    return socials.map(social => {
        if (!social || typeof social !== 'object') return null;
        let url = String(social.url || social.link || social.href || '').trim();
        if (!url || /^javascript:/i.test(url)) return null;

        const rawLabel = social.label != null ? social.label : (social.name != null ? social.name : social.network);
        const labelSource = typeof rawLabel === 'string' ? rawLabel.trim() : '';
        const rawNetwork = social.icon || social.type || social.network || labelSource || '';
        const network = typeof rawNetwork === 'string' ? rawNetwork.toLowerCase().trim() : '';

        if (!/^(https?:|mailto:)/i.test(url)) {
            if ((network === 'telegram' || network === 'tg') && /^@?[\w.]+$/.test(url)) {
                url = 'https://t.me/' + url.replace(/^@/, '');
            } else {
                url = 'https://' + url.replace(/^\/+/, '');
            }
        }
        return {
            label: labelSource || network || 'Link',
            url,
            icon: network
        };
    }).filter(Boolean);
}

function sortCredits(items) {
    return items
        .map((item, index) => ({ item, index }))
        .sort((a, b) => {
            const aId = Number(a.item.id);
            const bId = Number(b.item.id);
            const aHasId = a.item.id !== null && a.item.id !== undefined && a.item.id !== '' && Number.isFinite(aId);
            const bHasId = b.item.id !== null && b.item.id !== undefined && b.item.id !== '' && Number.isFinite(bId);

            if (aHasId && bHasId && aId !== bId) return aId - bId;
            if (aHasId !== bHasId) return aHasId ? -1 : 1;
            return a.index - b.index;
        })
        .map(entry => entry.item);
}

async function loadCredits() {
    if (appState.creditsLoaded || appState.creditsLoading) return;
    appState.creditsLoading = true;

    try {
        const response = await fetch(CREDITS_FILE, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`credits.json (${response.status})`);
        const data = await response.json();
        const items = Array.isArray(data) ? data.filter(item => item && typeof item === 'object') : [];
        appState.credits = sortCredits(items);
        appState.creditsLoaded = true;
        renderCredits();
    } catch (error) {
        console.warn('[credits]', error);
        if (appUi.creditsGrid) {
            appUi.creditsGrid.innerHTML = `<div class="empty-state">${escapeHtml(t('credits.empty', 'Credits are coming soon.'))}</div>`;
        }
    } finally {
        appState.creditsLoading = false;
    }
}

function getCreditData(credit) {
    const name = typeof credit.name === 'string' && credit.name.trim() ? credit.name.trim() : '—';
    const role = typeof credit.role === 'string' ? credit.role.trim() : '';
    const bio = typeof credit.bio === 'string' ? credit.bio.trim() : '';
    const fullBio = typeof credit.fullBio === 'string' && credit.fullBio.trim() ? credit.fullBio.trim() : bio;
    return {
        name,
        role,
        bio,
        fullBio,
        portrait: safeMediaUrl(credit.portrait) || safeMediaUrl(credit.avatar),
        profileAvatar: safeMediaUrl(credit.avatar),
        banner: safeMediaUrl(credit.banner),
        initial: name.trim().charAt(0).toUpperCase() || '?',
        socials: credit.socials
    };
}

function creditScene(data) {
    return `
        <div class="credit-scene" aria-hidden="true">
            ${data.banner ? `<img class="credit-scenery" src="${escapeHtml(data.banner)}" alt="" decoding="async">` : ''}
            <div class="credit-figure">
                <span class="credit-initial">${escapeHtml(data.initial)}</span>
                ${data.portrait ? `<img src="${escapeHtml(data.portrait)}" alt="" decoding="async">` : ''}
            </div>
        </div>`;
}

function hideBrokenCreditArt(container) {
    container.querySelectorAll('.credit-scene img, .credit-modal-banner img, .credit-modal-avatar img').forEach(img => {
        if (img.complete && !img.naturalWidth) img.hidden = true;
        else img.addEventListener('error', () => { img.hidden = true; }, { once: true });
    });
}

function renderCredits() {
    const container = appUi.creditsGrid;
    if (!container) return;

    if (!appState.credits.length) {
        container.innerHTML = `<div class="empty-state">${escapeHtml(t('credits.empty', 'The people behind our projects will appear here soon.'))}</div>`;
        return;
    }

    container.innerHTML = appState.credits.map((credit, index) => {
        const data = getCreditData(credit);
        const socials = socialLinksMarkup(data.socials);
        const profileLabel = t('credits.openProfile', 'Open profile');
        return `
            <article class="credit-feature" aria-labelledby="credit-name-${index}">
                ${creditScene(data)}
                <div class="credit-copy">
                    <h2 class="credit-name" id="credit-name-${index}">${escapeHtml(data.name)}</h2>
                    ${data.role ? `<p class="credit-role">${escapeHtml(data.role)}</p>` : ''}
                    ${data.bio ? `<p class="credit-bio">${escapeHtml(data.bio)}</p>` : ''}
                    <div class="credit-actions">
                        <button class="credit-profile" type="button" data-profile="${index}" aria-haspopup="dialog" aria-label="${escapeHtml(`${profileLabel}: ${data.name}`)}">${escapeHtml(profileLabel)}</button>
                        ${socials}
                    </div>
                </div>
            </article>`;
    }).join('');

    hideBrokenCreditArt(container);
    container.querySelectorAll('[data-profile]').forEach(button => {
        button.addEventListener('click', () => openCreditProfile(appState.credits[Number(button.dataset.profile)], button));
    });
}

function openCreditProfile(credit, trigger) {
    const data = getCreditData(credit);
    const socials = socialLinksMarkup(data.socials);
    const dialog = document.createElement('dialog');
    dialog.className = 'credit-modal';
    dialog.setAttribute('aria-labelledby', 'creditProfileName');
    dialog.innerHTML = `
        <div class="credit-modal-panel">
            <button class="credit-modal-close" type="button" autofocus aria-label="${escapeHtml(t('credits.close', 'Close'))}">×</button>
            <div class="credit-modal-banner" aria-hidden="true">
                ${data.banner ? `<img src="${escapeHtml(data.banner)}" alt="" decoding="async">` : ''}
            </div>
            <div class="credit-modal-content">
                <div class="credit-modal-avatar" aria-hidden="true">
                    <span>${escapeHtml(data.initial)}</span>
                    ${data.profileAvatar ? `<img src="${escapeHtml(data.profileAvatar)}" alt="" decoding="async">` : ''}
                </div>
                <h2 class="credit-modal-name" id="creditProfileName">${escapeHtml(data.name)}</h2>
                ${data.role ? `<p class="credit-modal-role">${escapeHtml(data.role)}</p>` : ''}
                ${data.fullBio ? `<section class="credit-modal-section">
                    <h3>${escapeHtml(t('credits.about', 'About me'))}</h3>
                    <p class="credit-bio">${escapeHtml(data.fullBio)}</p>
                </section>` : ''}
                ${socials ? `<section class="credit-modal-section">
                    <h3>${escapeHtml(t('credits.links', 'Links'))}</h3>
                    <div class="credit-actions">${socials}</div>
                </section>` : ''}
            </div>
        </div>`;
    document.body.append(dialog);
    hideBrokenCreditArt(dialog);
    const close = () => window.DialogMotion.close(dialog);
    dialog.querySelector('.credit-modal-close').addEventListener('click', close);
    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        close();
    });
    dialog.addEventListener('click', event => {
        if (event.target === dialog) close();
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    window.DialogMotion.open(dialog, trigger);
}

/* ---------- donate art ---------- */
function findDonateImage(project) {
    const base = project.assetPath || `./data/projects/${project.id}/images`;
    const paths = [`${base}/donate.webp`, `${base}/donate.png`];

    return new Promise(resolve => {
        const tryPath = (index) => {
            if (index >= paths.length) { resolve(null); return; }
            const testImage = new Image();
            testImage.onload = () => resolve(paths[index]);
            testImage.onerror = () => tryPath(index + 1);
            testImage.src = paths[index];
        };
        tryPath(0);
    });
}

async function pickDonateArt() {
    const img = document.getElementById('donateArt');
    if (!img || img.src) return;

    const projects = appState.projects;
    if (!projects.length) return;

    const start = Math.floor(Math.random() * projects.length);
    for (let offset = 0; offset < projects.length; offset++) {
        const project = projects[(start + offset) % projects.length];
        const path = await findDonateImage(project);
        if (!path) continue;

        img.decoding = 'async';
        img.src = path;
        img.alt = 'CoreTeam.LLC';
        img.hidden = false;
        img.classList.add('is-loaded');
        return;
    }
}

/* ---------- routing ---------- */
let donateArtRequested = false;

function routeFromHash({ focusMusic = false } = {}) {
    const hash = location.hash;

    if (hash.startsWith('#project/')) {
        let id = hash.slice('#project/'.length);
        try { id = decodeURIComponent(id); } catch (e) { /* keep raw */ }
        if (appState.projects.length) openProject(id);
        else showView('projects');
        return;
    }

    if (hash === '#projects') {
        showView('projects');
    } else if (isMusicRoute(hash)) {
        showView('playlist');
        renderPlaylistPage({ focus: focusMusic });
    } else if (hash === '#donate') {
        showView('donate');
        if (!donateArtRequested && appState.projects.length) {
            donateArtRequested = true;
            pickDonateArt();
        }
    } else if (hash === '#credits') {
        showView('credits');
        loadCredits();
    } else {
        showView('home');
    }
}

/* ---------- player events ---------- */
window.addEventListener('player:statechange', syncPlaylistPlaying);

window.addEventListener('player:duration', (event) => {
    const { index, duration } = event.detail || {};
    const track = appState.tracks[index];
    if (track && duration) {
        track.duration = duration;
        updateDurationInPlaylist(track);
    }
});

document.addEventListener('i18n:applied', () => {
    if (window.Player) window.Player.refreshLabels();
    if (appState.projects.length) renderProjectGrids();

    const hash = location.hash;
    if (hash.startsWith('#project/') && window.__currentProjectId) {
        openProject(window.__currentProjectId);
    } else if (isMusicRoute(hash)) {
        renderPlaylistPage();
    } else if (hash === '#credits') {
        if (appState.creditsLoaded) renderCredits();
        else loadCredits();
    }
});

/* ---------- start ---------- */
document.addEventListener('DOMContentLoaded', () => {
    const i18nReady = (async () => {
        try {
            if (window.I18n) {
                await window.I18n.init();
                window.I18n.bindEvents();
            }
        } catch (error) {
            console.warn('[i18n]', error);
        }
    })();

    try {
        if (window.Player) window.Player.init();
    } catch (error) {
        console.warn('[player] init:', error);
    }

    const dataReady = Promise.all([
        loadProjects(),
        loadTracks()
    ]);

    Promise.all([i18nReady, dataReady]).then(() => {
        routeFromHash();
    });
});

const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let activeRouteTransition;
window.addEventListener('hashchange', event => {
    const previous = new URL(event.oldURL).hash;
    const next = location.hash;
    const update = () => routeFromHash({ focusMusic: isMusicRoute(location.hash) });
    const opening = isMusicRoute(previous) && !playlistRoute(previous) && Boolean(playlistRoute(next));
    const closing = isMusicRoute(next) && !playlistRoute(next) && Boolean(playlistRoute(previous));
    activeRouteTransition?.skipTransition();

    if (motionPreference.matches || !document.startViewTransition || document.querySelector('[aria-modal="true"], dialog[open]')) {
        update();
        if (!motionPreference.matches && !document.startViewTransition) {
            document.querySelector('.view.active')?.animate([
                { opacity: .6, transform: 'translateY(8px)' },
                { opacity: 1, transform: 'translateY(0)' }
            ], { duration: 210, easing: 'ease-out' });
        }
        return;
    }

    document.documentElement.dataset.routeMotion = opening ? 'open' : closing ? 'back' : 'page';
    const transition = document.startViewTransition(update);
    activeRouteTransition = transition;
    const cleanup = () => {
        if (activeRouteTransition !== transition) return;
        activeRouteTransition = null;
        delete document.documentElement.dataset.routeMotion;
    };
    transition.finished.then(cleanup, cleanup);
});

/* ---------- appearance ---------- */
(function initTheme() {
    const root = document.documentElement;
    const button = document.getElementById('themeToggle');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    const storageKey = 'ct-theme';
    const systemTheme = () => window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    const setTheme = (theme, persist) => {
        const value = theme === 'light' || theme === 'dark' ? theme : systemTheme();
        root.dataset.theme = value;
        if (persist) { try { localStorage.setItem(storageKey, value); } catch (error) {} }
        if (button) {
            button.setAttribute('aria-pressed', String(value === 'light'));
            button.setAttribute('data-active-theme', value);
            const key = value === 'light' ? 'theme.dark' : 'theme.light';
            button.setAttribute('data-i18n-title', key);
            button.setAttribute('data-i18n-aria-label', key);
            button.title = t(key, value === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
            button.setAttribute('aria-label', button.title);
        }
        if (metaTheme) metaTheme.setAttribute('content', value === 'light' ? '#faf7f2' : '#18172a');
    };
    let saved = null;
    try { saved = localStorage.getItem(storageKey); } catch (error) {}
    setTheme(saved || systemTheme(), false);
    if (button) button.addEventListener('click', () => setTheme(root.dataset.theme === 'light' ? 'dark' : 'light', true));
})();
