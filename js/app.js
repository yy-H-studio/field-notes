/* ── State ────────────────────────────────────────────────── */

let map;
let markers        = {};
let activeId       = null;
let lightboxPhotos = [];
let lightboxIndex  = 0;

let lastPanelFocus    = null;
let lastPanelFocusId  = null;
let lastLightboxFocus = null;

/* ── Init ─────────────────────────────────────────────────── */

document.addEventListener('DOMContentLoaded', () => {
  initMap();
  buildNav();
  buildMarkers();
  bindMarkerKeyboard();
  bindPanelClose();
  bindLightbox();
  bindAbout();
});

/* ── Map ──────────────────────────────────────────────────── */

function initMap() {
  map = L.map('map', {
    center: [22.35, 121.15],
    zoom: 9,
    zoomControl: true,
    attributionControl: true,
    scrollWheelZoom: true,
  });

  // OpenStreetMap standard tiles — free, no API key needed.
  // (CARTO basemaps started requiring an API key in 2026.)
  // The CSS filter on .leaflet-tile-pane turns them black-and-white.
  const tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  }).addTo(map);

  tileLayer.once('load', () => {
    document.getElementById('map').classList.add('tiles-loaded');
  });

  map.zoomControl.setPosition('bottomright');
}

/* ── Navigation ───────────────────────────────────────────── */

function buildNav() {
  const nav = document.getElementById('location-nav');
  GALLERY_DATA.locations.forEach(loc => {
    const btn = document.createElement('button');
    btn.className = 'nav-item';
    btn.textContent = loc.name.toUpperCase();
    btn.dataset.id = loc.id;
    btn.addEventListener('click', () => openPanel(loc.id));
    nav.appendChild(btn);
  });

  const titleText = document.getElementById('title-text');
  if (GALLERY_DATA.meta && GALLERY_DATA.meta.title) {
    titleText.textContent = GALLERY_DATA.meta.title.toUpperCase();
    document.title = GALLERY_DATA.meta.title;
  }
}

/* ── Markers ──────────────────────────────────────────────── */

function buildMarkers() {
  GALLERY_DATA.locations.forEach(loc => {
    const icon = L.divIcon({
      className: '',
      html: `
        <div class="marker-wrap" data-id="${loc.id}" tabindex="0" role="button" aria-label="Open ${loc.name} panel">
          <div class="marker-glyph">
            <svg class="marker-cross" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <circle class="marker-cross-bg" cx="9" cy="9" r="8"></circle>
              <line x1="9" y1="1.5" x2="9" y2="16.5"></line>
              <line x1="1.5" y1="9" x2="16.5" y2="9"></line>
              <circle class="marker-cross-dot" cx="9" cy="9" r="2.3"></circle>
            </svg>
          </div>
          <div class="marker-label">${loc.name.toUpperCase()}</div>
        </div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 9],
    });

    const marker = L.marker(loc.coordinates, { icon, title: loc.name })
      .addTo(map)
      .on('click', () => openPanel(loc.id));

    markers[loc.id] = marker;
  });
}

function bindMarkerKeyboard() {
  const mapEl = document.getElementById('map');
  mapEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const wrap = e.target.closest('.marker-wrap');
    if (!wrap) return;
    e.preventDefault();
    const id = wrap.dataset.id;
    if (id) openPanel(id);
  });
}

function setActiveMarker(id) {
  document.querySelectorAll('.marker-wrap').forEach(el => {
    el.classList.remove('active');
  });
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.remove('active');
  });

  if (!id) return;

  const markerEl = document.querySelector(`.marker-wrap[data-id="${id}"]`);
  if (markerEl) markerEl.classList.add('active');

  const navEl = document.querySelector(`.nav-item[data-id="${id}"]`);
  if (navEl) navEl.classList.add('active');
}

/* ── Panel ────────────────────────────────────────────────── */

function openPanel(id) {
  const loc = GALLERY_DATA.locations.find(l => l.id === id);
  if (!loc) return;

  hideMapHint();
  capturePanelFocus();

  activeId = id;
  populatePanel(loc);

  const panel = document.getElementById('detail-panel');
  panel.removeAttribute('inert');
  panel.classList.add('open');
  panel.setAttribute('aria-hidden', 'false');
  panel.scrollTop = 0;

  document.getElementById('map').classList.add('panel-open');

  setActiveMarker(id);

  const baseTitle = (GALLERY_DATA.meta && GALLERY_DATA.meta.title) || 'Field Notes';
  document.title = `${baseTitle} — ${loc.name}`;

  const heading = document.getElementById('panel-name');
  if (heading) heading.focus({ preventScroll: true });

  flyToLocation(loc);
}

// Zoom to a location so it sits in the middle of the part of the map
// that is still visible beside the open panel.
function flyToLocation(loc) {
  const panel = document.getElementById('detail-panel');

  // Width of map left uncovered once the panel is open. On mobile the
  // panel covers the whole screen, so no adjustment is needed.
  const visibleW = window.innerWidth > 768
    ? window.innerWidth - panel.offsetWidth
    : map.getSize().x;

  // Leaflet may still think the map is full width (the map container
  // shrinks with a CSS transition), so pad by whatever it can't see.
  const padRight = Math.max(0, map.getSize().x - visibleW);

  const point = L.latLng(loc.coordinates[0], loc.coordinates[1]);

  // After the flight, tell Leaflet the map's real size. pan:false keeps
  // everything exactly where it is on screen.
  map.once('moveend', () => map.invalidateSize({ pan: false }));

  map.flyToBounds(L.latLngBounds(point, point), {
    paddingBottomRight: [padRight, 0],
    maxZoom: 11,
    duration: 1.2,
    easeLinearity: 0.4,
  });
}

// Run after the map container finishes resizing (CSS transition on #map).
function afterMapResize(fn) {
  setTimeout(() => {
    map.invalidateSize({ pan: false });
    if (typeof fn === 'function') fn();
  }, 420);
}

function closePanel(then) {
  activeId = null;
  const panel = document.getElementById('detail-panel');
  panel.classList.remove('open');
  panel.setAttribute('aria-hidden', 'true');
  panel.setAttribute('inert', '');
  document.getElementById('map').classList.remove('panel-open');
  setActiveMarker(null);
  restorePanelFocus();

  const baseTitle = (GALLERY_DATA.meta && GALLERY_DATA.meta.title) || 'Field Notes';
  document.title = baseTitle;

  // The map grows back to full width — let Leaflet know, then run `then`.
  afterMapResize(then);
}

function capturePanelFocus() {
  lastPanelFocus = document.activeElement;
  if (lastPanelFocus && lastPanelFocus.dataset && lastPanelFocus.dataset.id) {
    lastPanelFocusId = lastPanelFocus.dataset.id;
  } else {
    lastPanelFocusId = null;
  }
}

function restorePanelFocus() {
  if (lastPanelFocus && document.body.contains(lastPanelFocus)) {
    try { lastPanelFocus.focus(); return; } catch (_) { /* fallthrough */ }
  }
  if (lastPanelFocusId) {
    const fallback =
      document.querySelector(`.marker-wrap[data-id="${lastPanelFocusId}"]`) ||
      document.querySelector(`.nav-item[data-id="${lastPanelFocusId}"]`);
    if (fallback) { fallback.focus(); return; }
  }
}

function populatePanel(loc) {
  document.getElementById('panel-date').textContent = loc.date || '';
  document.getElementById('panel-coords').textContent =
    formatCoords(loc.coordinates);

  document.getElementById('panel-name').textContent = loc.name;
  document.getElementById('panel-local-name').textContent = loc.localName || '';
  document.getElementById('panel-subtitle').textContent = loc.subtitle || '';

  const tagsEl = document.getElementById('panel-tags');
  tagsEl.innerHTML = '';
  tagsEl.setAttribute('role', 'list');
  (loc.tags || []).forEach(tag => {
    const span = document.createElement('span');
    span.className = 'tag';
    span.setAttribute('role', 'listitem');
    span.textContent = tag;
    tagsEl.appendChild(span);
  });

  document.getElementById('panel-description').textContent = loc.description || '';

  const storyEl = document.getElementById('panel-story');
  storyEl.innerHTML = '';
  if (loc.story) {
    loc.story.split('\n\n').forEach(para => {
      if (para.trim()) {
        const p = document.createElement('p');
        p.textContent = para.trim();
        storyEl.appendChild(p);
      }
    });
  }

  renderPhotos(loc);
}

function bindPanelClose() {
  document.getElementById('panel-close').addEventListener('click', () => closePanel());
  document.getElementById('panel-return').addEventListener('click', resetView);

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (document.getElementById('lightbox').classList.contains('open')) {
        closeLightbox();
      } else if (document.getElementById('about').classList.contains('open')) {
        closeAbout();
      } else {
        closePanel();
      }
    }
  });
}

/* ── Reset ────────────────────────────────────────────────── */

// Close the panel, then zoom back out to the overview of all locations.
function resetView() {
  closePanel(() => {
    map.flyTo([22.35, 121.15], 9, { animate: true, duration: 1.0 });
  });
}

/* ── Photos ───────────────────────────────────────────────── */

function renderPhotos(loc) {
  const grid    = document.getElementById('panel-photos-grid');
  const noPhoto = document.getElementById('panel-no-photos');
  const label   = document.getElementById('panel-photos-label');
  const photos  = loc.photos || [];

  grid.innerHTML = '';

  if (photos.length === 0) {
    noPhoto.style.display = 'block';
    grid.style.display    = 'none';
    if (label) label.style.display = 'none';
    return;
  }

  noPhoto.style.display = 'none';
  grid.style.display    = 'grid';
  if (label) label.style.display = 'block';

  photos.forEach((photo, index) => {
    const item = document.createElement('div');
    item.className = 'photo-item';

    if (photos.length % 2 !== 0 && index === photos.length - 1) {
      item.classList.add('full-width');
    }

    const src = `locations/${loc.id}/${photo.filename}`;

    item.innerHTML = `
      <img src="${src}" alt="${photo.caption || ''}" loading="lazy">
      <div class="photo-overlay">
        <div class="photo-overlay-text">
          ${photo.caption ? photo.caption : ''}
          ${photo.date ? `<span class="photo-overlay-date">${photo.date}</span>` : ''}
        </div>
      </div>`;

    item.addEventListener('click', () => openLightbox(loc, index));
    grid.appendChild(item);
  });
}

/* ── Lightbox ─────────────────────────────────────────────── */

function openLightbox(loc, index) {
  if (!activeId) return;

  lastLightboxFocus = document.activeElement;

  lightboxPhotos = loc.photos || [];
  lightboxIndex  = index;

  const lb = document.getElementById('lightbox');
  lb.removeAttribute('inert');
  lb.classList.add('open');
  lb.setAttribute('aria-hidden', 'false');

  renderLightboxSlide();

  document.getElementById('lightbox-close').focus({ preventScroll: true });
}

function closeLightbox() {
  const lb = document.getElementById('lightbox');
  lb.classList.remove('open');
  lb.setAttribute('aria-hidden', 'true');
  lb.setAttribute('inert', '');

  if (lastLightboxFocus && document.body.contains(lastLightboxFocus)) {
    try { lastLightboxFocus.focus(); } catch (_) { /* no-op */ }
  }
}

function renderLightboxSlide() {
  const photo = lightboxPhotos[lightboxIndex];
  const loc   = GALLERY_DATA.locations.find(l => l.id === activeId);

  const img = document.getElementById('lightbox-img');
  img.src = `locations/${loc.id}/${photo.filename}`;
  img.alt = photo.caption || '';

  document.getElementById('lightbox-caption').textContent = photo.caption || '';
  document.getElementById('lightbox-date').textContent    = photo.date    || '';

  document.getElementById('lightbox-counter').textContent =
    `${lightboxIndex + 1} / ${lightboxPhotos.length}`;

  document.getElementById('lightbox-prev').style.visibility =
    lightboxIndex > 0 ? 'visible' : 'hidden';
  document.getElementById('lightbox-next').style.visibility =
    lightboxIndex < lightboxPhotos.length - 1 ? 'visible' : 'hidden';
}

function bindLightbox() {
  document.getElementById('lightbox-close').addEventListener('click', closeLightbox);
  document.getElementById('lightbox-backdrop').addEventListener('click', closeLightbox);

  document.getElementById('lightbox-prev').addEventListener('click', () => {
    if (lightboxIndex > 0) {
      lightboxIndex--;
      renderLightboxSlide();
    }
  });

  document.getElementById('lightbox-next').addEventListener('click', () => {
    if (lightboxIndex < lightboxPhotos.length - 1) {
      lightboxIndex++;
      renderLightboxSlide();
    }
  });

  document.addEventListener('keydown', e => {
    const lb = document.getElementById('lightbox');
    if (!lb.classList.contains('open')) return;

    if (e.key === 'ArrowLeft'  && lightboxIndex > 0) {
      lightboxIndex--; renderLightboxSlide();
      return;
    }
    if (e.key === 'ArrowRight' && lightboxIndex < lightboxPhotos.length - 1) {
      lightboxIndex++; renderLightboxSlide();
      return;
    }
    if (e.key === 'Tab') {
      trapFocus(lb, e);
    }
  });

  const lb = document.getElementById('lightbox');
  let touchStartX = 0;
  let touchStartY = 0;
  lb.addEventListener('touchstart', e => {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });
  lb.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0 && lightboxIndex < lightboxPhotos.length - 1) {
      lightboxIndex++; renderLightboxSlide();
    } else if (dx > 0 && lightboxIndex > 0) {
      lightboxIndex--; renderLightboxSlide();
    }
  });
}

function trapFocus(container, e) {
  const tabbables = container.querySelectorAll(
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
  );
  const visible = Array.from(tabbables).filter(el =>
    !el.disabled &&
    el.style.visibility !== 'hidden' &&
    el.offsetParent !== null
  );
  if (!visible.length) return;

  const first = visible[0];
  const last  = visible[visible.length - 1];

  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

/* ── About Modal ──────────────────────────────────────────── */

let lastAboutFocus = null;

function openAbout() {
  const about = document.getElementById('about');
  lastAboutFocus = document.activeElement;
  about.removeAttribute('inert');
  about.classList.add('open');
  about.setAttribute('aria-hidden', 'false');
  document.getElementById('about-close').focus();
}

function closeAbout() {
  const about = document.getElementById('about');
  about.classList.remove('open');
  about.setAttribute('aria-hidden', 'true');
  about.setAttribute('inert', '');
  if (lastAboutFocus && typeof lastAboutFocus.focus === 'function') {
    lastAboutFocus.focus();
  }
}

function bindAbout() {
  const trigger  = document.getElementById('about-trigger');
  const closeBtn = document.getElementById('about-close');
  const backdrop = document.getElementById('about-backdrop');
  const modal    = document.getElementById('about');

  if (trigger)  trigger.addEventListener('click', openAbout);
  if (closeBtn) closeBtn.addEventListener('click', closeAbout);
  if (backdrop) backdrop.addEventListener('click', closeAbout);

  if (modal) {
    modal.addEventListener('keydown', e => {
      if (e.key === 'Tab' && modal.classList.contains('open')) {
        trapFocus(modal, e);
      }
    });
  }
}

/* ── Helpers ──────────────────────────────────────────────── */

function formatCoords([lat, lng]) {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${latDir} ${Math.abs(lng).toFixed(2)}°${lngDir}`;
}

function hideMapHint() {
  const hint = document.getElementById('map-hint');
  if (hint && !hint.classList.contains('hidden')) {
    hint.classList.add('hidden');
  }
}

window.addEventListener('load', () => {
  setTimeout(hideMapHint, 9000);
});
