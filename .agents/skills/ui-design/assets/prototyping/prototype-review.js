'use strict';

window.PrototypeReview = (() => {
  const embedded = new URLSearchParams(location.search).get('embedded') === '1' && window.parent !== window;
  const frameOrigin = location.protocol === 'file:' ? 'null' : location.origin;
  const targetOrigin = frameOrigin === 'null' ? '*' : frameOrigin;
  const types = ['select', 'checkbox', 'button'];
  const groups = ['Settings', 'States'];
  const tabs = [
    { id: 'notes', label: 'Notes' },
    { id: 'scenarios', label: 'Scenarios', group: 'States' },
    { id: 'view', label: 'View', group: 'Settings' },
    { id: 'about', label: 'About' }
  ];
  const sizes = { min: 320, step: 32, floatWidth: 960, floatHeight: 720, minHeight: 240, margin: 24, collapseDelay: 400 };
  const storageKey = 'prototype-review-layout';
  const dragThreshold = 24;
  const noteId = /^[A-Za-z][\w-]{0,59}$/;
  const stages = ['rough', 'interactive', 'complete'];
  const scopeLine = /^(\[[^\]\n]+\])+$/;
  const conditionKinds = ['role', 'state', 'device', 'viewport', 'theme', 'language', 'direction'];
  const icons = {
    review: 'sliders-horizontal',
    maximize: 'maximize',
    restore: 'minimize',
    move: 'move',
    close: 'x',
    alert: 'triangle-alert'
  };
  const icon = name => `<i class="prototype-review-icon" data-lucide="${icons[name]}" aria-hidden="true"></i>`;
  const renderIcons = root => {
    if (!window.lucide?.createIcons) throw new Error('Load the local Lucide script before the prototype review runtime.');
    window.lucide.createIcons({ root });
  };
  const limit = (value, length) => typeof value === 'string' ? value.slice(0, length) : '';
  const isShortcut = event => event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey && event.code === 'KeyR';
  const valid = (control, value) => control.type === 'select' ? control.options.some(option => option.value === value) : control.type === 'checkbox' ? typeof value === 'boolean' : value === true;
  const documentRtl = () => getComputedStyle(document.documentElement).direction === 'rtl';

  // Each prototype records its stage in its own meta element; there is no separate register.
  function readReview() {
    const meta = name => document.querySelector(`meta[name="design-review-${name}"]`)?.content.trim() ?? '';
    return { stage: meta('stage') };
  }

  const stageLabel = stage => stage ? `${stage[0].toUpperCase()}${stage.slice(1)}` : 'Stage unknown';
  // A complete prototype counts as approved; earlier stages are work in progress.
  function describe(review) {
    if (review.stage === 'complete') return 'Complete stage \u00b7 ready for implementation';
    return `${stageLabel(review.stage)} stage \u00b7 not complete`;
  }

  function link(entry) {
    try {
      const url = new URL(entry.href, location.href);
      if (url.protocol !== location.protocol || url.host !== location.host) return null;
      return { label: limit(entry.label, 80) || url.pathname.split('/').pop(), href: url.href };
    } catch { return null; }
  }

  // Frames are untrusted inputs to the host: keep only known control shapes and plain text.
  const conditionList = value => (Array.isArray(value) ? value : []).slice(0, 8).map(item => limit(item, 80)).filter(Boolean);
  function sanitize(config) {
    if (!config || typeof config !== 'object') return null;
    const controls = (Array.isArray(config.controls) ? config.controls : []).slice(0, 20).flatMap(control => {
      if (!control || !types.includes(control.type) || typeof control.name !== 'string' || !/^[a-z][\w-]{0,40}$/i.test(control.name)) return [];
      const options = control.type !== 'select' ? [] : (Array.isArray(control.options) ? control.options : []).slice(0, 20)
        .filter(option => option && typeof option.value === 'string')
        .map(option => ({ value: limit(option.value, 60), label: limit(option.label, 80) || limit(option.value, 80), description: limit(option.description, 600), section: limit(option.section, 60), conditions: conditionList(option.conditions) }));
      if (control.type === 'select' && !options.length) return [];
      const value = control.type === 'checkbox' ? control.value === true
        : control.type === 'select' ? (options.some(option => option.value === control.value) ? control.value : options[0].value) : null;
      return [{ name: control.name, type: control.type, label: limit(control.label, 80) || control.name, group: groups.includes(control.group) ? control.group : 'States', section: limit(control.section, 60), options, value, disabled: control.disabled === true, conditions: control.type === 'checkbox' ? conditionList(control.conditions) : [] }];
    });
    return {
      title: limit(config.title, 100) || 'View',
      review: {
        stage: stages.includes(config.review?.stage) ? config.review.stage : ''
      },
      controls,
      designNotes: (Array.isArray(config.designNotes) ? config.designNotes : []).slice(0, 40)
        .filter(note => note && typeof note.id === 'string' && noteId.test(note.id))
        .map(note => ({ id: note.id, label: limit(note.label, 80) || note.id, text: limit(note.text, 1200), present: note.present !== false, visible: note.visible !== false })),
      notes: (Array.isArray(config.notes) ? config.notes : []).slice(0, 10).map(note => limit(note, 600)).filter(Boolean),
      links: (Array.isArray(config.links) ? config.links : []).slice(0, 10).map(entry => entry && link(entry)).filter(Boolean)
    };
  }

  // Design notes live in a sidecar design-notes.js, so their texts can be edited without touching the markup.
  // Each note starts with "## #<element-id> <Label>"; the file order sets the numbering.
  let designNotes = [];
  const noteHeading = /^##\s+#([A-Za-z][\w-]{0,59})(?=\s|$)\s*(?:[\u00b7:|\u2013\u2014-]\s*)?(.*)$/;
  function parseNotes(source) {
    const notes = [];
    let current = null;
    for (const line of source.replace(/\r\n?/g, '\n').split('\n')) {
      const heading = line.match(noteHeading);
      if (heading) { current = { id: heading[1], label: heading[2].trim() || heading[1], lines: [] }; notes.push(current); }
      else if (/^#{1,2}\s/.test(line)) current = null;
      else current?.lines.push(line);
    }
    return notes.map(({ id, label, lines }) => ({ id, label, text: lines.join('\n').trim() }));
  }
  function setDesignNotes(strings, ...values) {
    // Used as a tagged template so backslashes stay literal; a plain string works too.
    designNotes = parseNotes(Array.isArray(strings?.raw) ? String.raw(strings, ...values) : String(strings ?? ''));
    refresh();
  }
  const visible = target => target.isConnected && !target.closest('[hidden]') && target.getClientRects().length > 0 && getComputedStyle(target).visibility === 'visible';
  const noteTarget = id => { const target = document.getElementById(id); return target && !target.closest('.prototype-review') ? target : null; };
  const collectNotes = () => designNotes.map(note => { const target = noteTarget(note.id); return { ...note, present: !!target, visible: !!target && visible(target) }; });
  const withNotes = config => ({ ...config, review: readReview(), designNotes: collectNotes() });

  let highlightOverlay = null;
  let highlightTimer = 0;
  let highlightFrame = 0;
  // While the review panel steps aside for a highlight, the highlight stays until it is dismissed.
  let highlightHeld = false;
  let highlightChanged = () => {};
  // An overlay fills the whole element without being hidden behind its own content; it follows the element while scrolling.
  function clearHighlight(notify = true, restoreFocus = false) {
    const active = !!highlightOverlay;
    clearTimeout(highlightTimer);
    cancelAnimationFrame(highlightFrame);
    highlightOverlay?.remove();
    highlightOverlay = null;
    highlightHeld = false;
    if (active && notify) highlightChanged(false, restoreFocus);
  }
  function holdHighlight() {
    if (!highlightOverlay) return;
    highlightHeld = true;
    clearTimeout(highlightTimer);
  }
  // A held highlight ends with any click outside the review tooling or with Escape.
  function watchHighlightDismissal() {
    document.addEventListener('pointerdown', event => {
      if (highlightHeld && !event.target.closest?.('.prototype-review, .prototype-review-marker')) clearHighlight();
    }, true);
    document.addEventListener('keydown', event => {
      if (!highlightHeld || event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      clearHighlight(true, true);
    }, true);
  }
  function highlight(id) {
    const target = noteTarget(id);
    if (!target || !visible(target)) return;
    clearHighlight(false);
    target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const overlay = highlightOverlay = document.createElement('div');
    overlay.className = 'prototype-review-highlight';
    overlay.setAttribute('aria-hidden', 'true');
    document.body.append(overlay);
    const follow = () => {
      if (!visible(target)) { clearHighlight(); return; }
      const bounds = target.getBoundingClientRect();
      Object.assign(overlay.style, { left: `${bounds.left}px`, top: `${bounds.top}px`, width: `${bounds.width}px`, height: `${bounds.height}px` });
      highlightFrame = requestAnimationFrame(follow);
    };
    follow();
    highlightTimer = setTimeout(clearHighlight, 2400);
    highlightChanged(true);
  }

  // While the panel steps aside, a transparent shield takes the click that brings it back, so the element under the pointer is not activated.
  // Markers and the review tooling stay above it; the host cuts its embedded frames out because each frame shows its own shield.
  let shield = null;
  let shieldWanted = false;
  let shieldPressed = false;
  let shieldHoles = () => [];
  const swallow = event => { event.preventDefault(); event.stopPropagation(); };
  function fitShield() {
    if (!shield || shield.hidden) return;
    const holes = shieldHoles().filter(rect => rect.width > 0 && rect.height > 0);
    shield.style.clipPath = holes.length
      ? `path(evenodd, 'M0 0H${innerWidth}V${innerHeight}H0Z ${holes.map(rect => `M${rect.left} ${rect.top}H${rect.right}V${rect.bottom}H${rect.left}Z`).join(' ')}')`
      : '';
  }
  function releaseShield() {
    shieldPressed = false;
    if (shield && !shieldWanted) shield.hidden = true;
  }
  // Wheel events over the fixed shield would only reach the viewport, so they scroll the container underneath instead.
  function scrollUnder(event) {
    shield.style.pointerEvents = 'none';
    let node = document.elementFromPoint(event.clientX, event.clientY);
    shield.style.pointerEvents = '';
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    for (; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      const scrollsY = /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight;
      const scrollsX = /(auto|scroll)/.test(style.overflowX) && node.scrollWidth > node.clientWidth;
      if (scrollsY || scrollsX) break;
    }
    event.preventDefault();
    (node && node !== document.documentElement ? node : document.scrollingElement)?.scrollBy(event.deltaX * scale, event.deltaY * scale);
  }
  function setShield(show) {
    shieldWanted = show;
    if (!show) { if (!shieldPressed && shield) shield.hidden = true; return; }
    if (!shield) {
      shield = document.createElement('div');
      shield.className = 'prototype-review-shield';
      shield.setAttribute('aria-hidden', 'true');
      shield.title = 'Click to bring the prototype review back';
      // Window capture runs before the document capture listeners that resume the panel and hide the shield.
      // The returning panel may lie under the pointer, so the rest of the press is caught on the window, not on the shield.
      addEventListener('pointerdown', event => { if (event.target === shield) shieldPressed = true; }, true);
      for (const type of ['mouseup', 'click', 'dblclick', 'contextmenu']) addEventListener(type, event => { if (shieldPressed) swallow(event); }, true);
      for (const type of ['pointerup', 'pointercancel']) addEventListener(type, event => { if (shieldPressed) { swallow(event); setTimeout(releaseShield); } }, true);
      for (const type of ['pointerdown', 'mousedown']) shield.addEventListener(type, swallow);
      shield.addEventListener('wheel', scrollUnder, { passive: false });
      addEventListener('resize', fitShield);
      addEventListener('scroll', fitShield, true);
      document.body.append(shield);
    }
    shield.hidden = false;
    fitShield();
  }

  let markersShown = false;
  let markerLayer = null;
  let markerFrame = 0;
  let observer = null;
  // Hovering a marker shows its note in place; the panel list stays the keyboard-accessible route.
  let tip = null;
  function hideTip() { tip?.remove(); tip = null; }
  function showTip(marker, note, index) {
    hideTip();
    tip = create('div', 'prototype-review-tip');
    tip.setAttribute('aria-hidden', 'true');
    tip.append(create('strong', 'prototype-review-tip-title', `${index + 1} \u00b7 ${note.label}`));
    if (note.text) tip.append(noteText(note.text));
    document.body.append(tip);
    const anchor = marker.getBoundingClientRect();
    const size = tip.getBoundingClientRect();
    const gap = 8;
    const left = documentRtl() ? anchor.right - size.width : anchor.left;
    const below = anchor.bottom + gap + size.height <= innerHeight - gap;
    tip.style.left = `${Math.max(gap, Math.min(left, innerWidth - size.width - gap))}px`;
    tip.style.top = `${Math.max(gap, below ? anchor.bottom + gap : anchor.top - gap - size.height)}px`;
  }

  function placeMarkers() {
    markerFrame = 0;
    hideTip();
    markerLayer?.remove();
    markerLayer = null;
    document.querySelectorAll('.prototype-review-noted').forEach(target => target.classList.remove('prototype-review-noted'));
    if (!markersShown) return;
    markerLayer = document.createElement('div');
    markerLayer.className = 'prototype-review-markers';
    markerLayer.setAttribute('aria-hidden', 'true');
    const rtl = documentRtl();
    // Markers are centred on the element's corner; keep them inside the document so edge elements are not cut off.
    const inset = 16;
    const maxLeft = Math.max(inset, document.documentElement.scrollWidth - inset);
    designNotes.forEach((note, index) => {
      const target = noteTarget(note.id);
      if (!target || !visible(target)) return;
      target.classList.add('prototype-review-noted');
      const bounds = target.getBoundingClientRect();
      const marker = document.createElement('span');
      marker.className = 'prototype-review-marker';
      marker.textContent = String(index + 1);
      marker.addEventListener('pointerenter', () => showTip(marker, note, index));
      marker.addEventListener('pointerleave', hideTip);
      marker.addEventListener('click', () => { hideTip(); highlight(note.id); });
      marker.style.left = `${Math.min(maxLeft, Math.max(inset, (rtl ? bounds.right : bounds.left) + scrollX))}px`;
      marker.style.top = `${Math.max(inset, bounds.top + scrollY)}px`;
      markerLayer.append(marker);
    });
    document.body.append(markerLayer);
  }
  const scheduleMarkers = () => { if (markersShown && !markerFrame) markerFrame = requestAnimationFrame(placeMarkers); };
  const overlayClasses = ['prototype-review-markers', 'prototype-review-tip', 'prototype-review-highlight'];
  function ownMutation(record) {
    if (record.target.closest?.('.prototype-review, .prototype-review-markers, .prototype-review-tip, .prototype-review-highlight')) return true;
    if (record.type === 'childList') return [...record.addedNodes, ...record.removedNodes].every(node => overlayClasses.some(name => node.classList?.contains(name)));
    if (record.attributeName !== 'class') return false;
    // Marker outlines change target classes; ignore those changes to avoid re-rendering forever.
    const classes = value => value.split(/\s+/).filter(name => name && name !== 'prototype-review-noted').sort().join(' ');
    return classes(record.oldValue ?? '') === classes(record.target.getAttribute('class') ?? '');
  }
  function showMarkers(show) {
    markersShown = show;
    if (show && !observer) {
      observer = new MutationObserver(records => { if (!records.every(ownMutation)) scheduleMarkers(); });
      observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeOldValue: true });
      window.addEventListener('resize', scheduleMarkers);
    }
    if (show) scheduleMarkers();
    else placeMarkers();
  }

  const sources = new Map();
  let selfConfig = null;
  let element;
  let toggle;
  let badge;
  let body;
  let content;
  let grip;
  let mover;
  // null = automatic: markers are shown for every prototype that is not complete, until the reviewer chooses.
  let markersRequested = null;
  const markersFor = config => markersRequested ?? config.review.stage !== 'complete';
  let selectedTab = 'notes';
  let layout = 'float';
  // The reviewer's preferred dialog geometry; null until moved or resized. A smaller window clamps only the applied geometry.
  let floatRect = null;
  let corner = { block: 'end', inline: 'end' };
  let frames = () => [];
  let activeFrame = () => null;
  let refreshSelf = null;

  function loadLayout() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
      if (!saved || typeof saved !== 'object') return;
      if (['float', 'maximized'].includes(saved.layout)) layout = saved.layout;
      const rect = saved.floatRect;
      if (rect && ['x', 'y', 'width', 'height'].every(key => Number.isFinite(rect[key]))) floatRect = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    } catch { /* Storage may be unavailable; keep the defaults. */ }
  }
  function saveLayout() {
    try { localStorage.setItem(storageKey, JSON.stringify({ layout, floatRect })); } catch { /* Not persisted. */ }
  }

  const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));
  // Saved geometry takes precedence; otherwise center the dialog within the window.
  function appliedFloat() {
    const margin = sizes.margin;
    const preferred = floatRect ?? (() => {
      const width = Math.min(sizes.floatWidth, innerWidth - 2 * margin);
      const height = Math.min(sizes.floatHeight, innerHeight - 2 * margin);
      return { x: (innerWidth - width) / 2, y: (innerHeight - height) / 2, width, height };
    })();
    const width = Math.min(clamp(preferred.width, sizes.min, innerWidth - 2 * margin), innerWidth);
    const height = Math.min(clamp(preferred.height, sizes.minHeight, innerHeight - 2 * margin), innerHeight);
    return { x: clamp(preferred.x, 0, innerWidth - width), y: clamp(preferred.y, 0, innerHeight - height), width, height };
  }

  function setIcon(button, name) {
    if (button.dataset.icon === name) return;
    button.dataset.icon = name;
    button.innerHTML = icon(name);
    renderIcons(button);
  }

  function applyLayout() {
    const floating = layout === 'float';
    body.dataset.layout = layout;
    grip.hidden = mover.hidden = !floating;
    element.querySelector('.prototype-review-heading').title = floating ? 'Drag to move the dialog' : '';
    const layoutButton = element.querySelector('.prototype-review-layout');
    const layoutLabel = floating ? 'Maximize review dialog' : 'Restore review dialog';
    setIcon(layoutButton, floating ? 'maximize' : 'restore');
    layoutButton.setAttribute('aria-label', layoutLabel);
    layoutButton.title = layoutLabel;
    if (floating) {
      const rect = appliedFloat();
      Object.assign(body.style, { inset: 'auto', left: `${rect.x}px`, right: 'auto', top: `${rect.y}px`, bottom: 'auto', width: `${rect.width}px`, height: `${rect.height}px` });
      return;
    }
    Object.assign(body.style, { inset: '0px', left: '0px', right: '0px', top: '0px', bottom: '0px', width: 'auto', height: 'auto' });
  }

  // Auto-collapse: when the pointer leaves the review tooling, the open panel shrinks to its header; hovering it expands it again.
  let collapsed = false;
  let collapseTimer = 0;
  let interacting = false;
  let pointerInside = false;
  function setCollapsed(value) {
    clearTimeout(collapseTimer);
    collapseTimer = 0;
    collapsed = value;
    body?.classList.toggle('is-collapsed', value);
  }
  function mayCollapse() {
    // Keyboard focus inside the panel keeps it expanded so the focused control does not disappear.
    const keyboardFocus = body.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    return layout === 'float' && !body.hidden && !element.hidden && !pointerInside && !interacting && !keyboardFocus;
  }
  function scheduleCollapse() {
    if (collapsed || collapseTimer || !mayCollapse()) return;
    collapseTimer = setTimeout(() => { collapseTimer = 0; if (mayCollapse()) setCollapsed(true); }, sizes.collapseDelay);
  }
  // Pointer capture during a drag or resize suppresses leave events, so check where the pointer ended up.
  function pointerReleased(event) {
    if (event.pointerType === 'touch') return;
    pointerInside = element.contains(document.elementFromPoint(event.clientX, event.clientY));
    scheduleCollapse();
  }

  function setOpen(open, focus = 'tab') {
    body.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    setCollapsed(false);
    if (!open) return;
    refresh();
    applyLayout();
    const tab = element.querySelector(`#prototype-review-tab-${selectedTab}`);
    const target = focus === 'tab' ? tab
      : focus ? [...content.querySelectorAll('[data-prototype-review-focus]')].find(node => node.dataset.prototypeReviewFocus === focus) ?? tab : null;
    target?.focus();
  }

  // The open panel steps aside while a note's element is highlighted and returns when the highlight ends.
  let suspended = null;
  function onHighlight(key, active, restoreFocus = false) {
    if (active) {
      if (!suspended && (body.hidden || element.hidden)) return;
      if (!suspended) {
        suspended = { focus: element.contains(document.activeElement) ? document.activeElement.dataset.prototypeReviewFocus ?? null : null };
        body.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        setCollapsed(false);
        shieldAll(true);
      }
      suspended.key = key;
      sources.get(key)?.hold();
    } else if (suspended?.key === key) resume(restoreFocus);
  }
  function resume(restoreFocus) {
    if (!suspended) return;
    const { focus } = suspended;
    suspended = null;
    shieldAll(false);
    for (const source of sources.values()) source.clear();
    setOpen(true, restoreFocus ? focus ?? 'tab' : null);
  }
  function shieldAll(show) {
    setShield(show);
    for (const source of sources.values()) source.shield?.(show);
  }

  function selectTab(id, focus = false) {
    const changed = selectedTab !== id;
    selectedTab = id;
    for (const tab of tabs) {
      const button = element.querySelector(`#prototype-review-tab-${tab.id}`);
      const active = tab.id === id;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      element.querySelector(`#prototype-review-panel-${tab.id}`).hidden = !active;
      if (active && focus) button.focus();
    }
    if (changed) content.scrollTop = 0;
    if (changed && id === 'notes') refresh();
  }

  function place() {
    element.dataset.prototypeReviewBlock = corner.block;
    element.dataset.prototypeReviewInline = corner.inline;
  }

  // Corners are stored logically; physical left/right depends on the reading direction.
  function moveTo(left, top) {
    const rtl = getComputedStyle(element).direction === 'rtl';
    if (left !== null) corner.inline = left === rtl ? 'end' : 'start';
    if (top !== null) corner.block = top ? 'start' : 'end';
    place();
  }

  function enableDragging() {
    let start = null;
    let dragged = false;
    toggle.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      start = { x: event.clientX, y: event.clientY };
      dragged = false;
      toggle.setPointerCapture(event.pointerId);
    });
    toggle.addEventListener('pointermove', event => {
      if (!start) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (!dragged && Math.hypot(dx, dy) < dragThreshold) return;
      dragged = true;
      toggle.style.translate = `${dx}px ${dy}px`;
    });
    const finish = event => {
      if (!start) return;
      start = null;
      toggle.style.translate = '';
      if (dragged) moveTo(event.clientX < innerWidth / 2, event.clientY < innerHeight / 2);
    };
    toggle.addEventListener('pointerup', finish);
    toggle.addEventListener('pointercancel', finish);
    toggle.addEventListener('click', event => {
      if (dragged) { dragged = false; event.stopImmediatePropagation(); return; }
      if (suspended) { resume(true); return; }
      setOpen(body.hidden);
    });
    toggle.addEventListener('keydown', event => {
      const moves = { ArrowLeft: [true, null], ArrowRight: [false, null], ArrowUp: [null, true], ArrowDown: [null, false] };
      if (!moves[event.key] || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      moveTo(...moves[event.key]);
    });
  }

  // Pointer drag with capture, shared by the dialog's move handles and its resize grip.
  function dragHandle(handle, update, className) {
    let start = null;
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0 || layout !== 'float' || event.target.closest('button:not(.prototype-review-move)')) return;
      event.preventDefault();
      start = { x: event.clientX, y: event.clientY, rect: appliedFloat(), pointer: event.pointerId };
      interacting = true;
      setCollapsed(false);
      handle.setPointerCapture(event.pointerId);
      body.classList.add(className);
    });
    handle.addEventListener('pointermove', event => {
      if (event.pointerId !== start?.pointer) return;
      floatRect = update(start.rect, event.clientX - start.x, event.clientY - start.y);
      applyLayout();
    });
    const finish = event => {
      if (event.pointerId !== start?.pointer) return;
      start = null;
      interacting = false;
      body.classList.remove(className);
      floatRect = appliedFloat();
      saveLayout();
      pointerReleased(event);
    };
    handle.addEventListener('pointerup', finish);
    handle.addEventListener('pointercancel', finish);
    handle.addEventListener('lostpointercapture', finish);
  }
  function nudge(event, update) {
    const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (layout !== 'float' || !steps[event.key] || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const [dx, dy] = steps[event.key];
    floatRect = update(appliedFloat(), dx * sizes.step, dy * sizes.step);
    applyLayout();
    floatRect = appliedFloat();
    saveLayout();
  }

  function enableFloating() {
    const move = (rect, dx, dy) => ({ ...rect, x: rect.x + dx, y: rect.y + dy });
    const resize = (rect, dx, dy) => ({ ...rect, width: rect.width + dx, height: rect.height + dy });
    dragHandle(element.querySelector('.prototype-review-heading'), move, 'is-moving');
    dragHandle(mover, move, 'is-moving');
    dragHandle(grip, resize, 'is-resizing');
    mover.addEventListener('keydown', event => nudge(event, move));
    grip.addEventListener('keydown', event => nudge(event, resize));
  }

  function toggleHidden() {
    if (!element) return;
    element.hidden = !element.hidden;
    if (element.hidden) {
      if (suspended) { suspended = null; shieldAll(false); for (const source of sources.values()) source.clear(); }
      setOpen(false);
    }
  }

  function build() {
    if (element) return;
    element = document.createElement('div');
    element.className = 'prototype-review';
    element.innerHTML = `<button type="button" class="prototype-review-toggle" aria-expanded="false" aria-controls="prototype-review-body" aria-label="Prototype review" aria-describedby="prototype-review-badge" title="Prototype review: drag or use arrow keys to move it to another corner; Alt+Shift+R hides it">${icon('review')}<span class="prototype-review-badge" id="prototype-review-badge" hidden></span></button>`
      + '<section class="prototype-review-body" id="prototype-review-body" lang="en" dir="ltr" aria-labelledby="prototype-review-title" hidden>'
      + '<header class="prototype-review-header"><div class="prototype-review-heading" title="Drag to move the dialog"><h2 id="prototype-review-title">Prototype review</h2><p class="prototype-review-view"></p><p class="prototype-review-status" hidden></p></div>'
      + `<button type="button" class="prototype-review-move" aria-label="Move review dialog" title="Drag or use arrow keys to move the dialog">${icon('move')}</button><button type="button" class="prototype-review-layout"></button><button type="button" class="prototype-review-close" aria-label="Close prototype review" title="Close (Escape)">${icon('close')}</button></header>`
      + `<div class="prototype-review-tabs" role="tablist" aria-label="Prototype review sections">${tabs.map(tab => `<button type="button" role="tab" id="prototype-review-tab-${tab.id}" aria-controls="prototype-review-panel-${tab.id}" aria-selected="${tab.id === selectedTab}" tabindex="${tab.id === selectedTab ? 0 : -1}" data-prototype-review-tab="${tab.id}">${tab.label}</button>`).join('')}</div>`
      + `<div class="prototype-review-content">${tabs.map(tab => `<div class="prototype-review-panel" role="tabpanel" id="prototype-review-panel-${tab.id}" aria-labelledby="prototype-review-tab-${tab.id}" tabindex="0"${tab.id === selectedTab ? '' : ' hidden'}></div>`).join('')}</div>`
      + `<div class="prototype-review-grip" role="button" tabindex="0" aria-label="Resize review dialog" title="Drag or use arrow keys to resize"></div></section>`;
    renderIcons(element);
    toggle = element.querySelector('.prototype-review-toggle');
    badge = element.querySelector('.prototype-review-badge');
    body = element.querySelector('.prototype-review-body');
    content = element.querySelector('.prototype-review-content');
    grip = element.querySelector('.prototype-review-grip');
    mover = element.querySelector('.prototype-review-move');
    loadLayout();
    enableDragging();
    enableFloating();
    window.addEventListener('resize', () => { if (!body.hidden) applyLayout(); });
    const tablist = element.querySelector('.prototype-review-tabs');
    tablist.addEventListener('click', event => {
      const tab = event.target.closest('[data-prototype-review-tab]');
      if (tab) selectTab(tab.dataset.prototypeReviewTab);
    });
    tablist.addEventListener('keydown', event => {
      const tab = event.target.closest('[data-prototype-review-tab]');
      if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const index = tabs.findIndex(item => item.id === tab.dataset.prototypeReviewTab);
      const offset = event.key === 'ArrowRight' ? 1 : -1;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + offset + tabs.length) % tabs.length;
      selectTab(tabs[next].id, true);
    });
    element.querySelector('.prototype-review-layout').addEventListener('click', () => {
      if (layout === 'float' && !floatRect) floatRect = appliedFloat();
      layout = layout === 'float' ? 'maximized' : 'float';
      setCollapsed(false);
      applyLayout();
      saveLayout();
    });
    element.querySelector('.prototype-review-close').addEventListener('click', () => { setOpen(false); toggle.focus(); });
    body.addEventListener('keydown', event => {
      setCollapsed(false);
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      toggle.focus();
    });
    body.addEventListener('focusin', () => setCollapsed(false));
    body.addEventListener('focusout', event => { if (!body.contains(event.relatedTarget)) setTimeout(scheduleCollapse); });
    // Enter and leave cover the launcher, the panel and its resize edge; moving onto an embedded frame also leaves them.
    element.addEventListener('pointerenter', event => { if (event.pointerType === 'touch') return; pointerInside = true; setCollapsed(false); });
    element.addEventListener('pointerleave', event => { if (event.pointerType === 'touch') return; pointerInside = false; scheduleCollapse(); });
    // While the panel has stepped aside, a click outside the review tooling or Escape ends the highlight and brings it back.
    document.addEventListener('pointerdown', event => {
      if (suspended && !event.target.closest?.('.prototype-review, .prototype-review-marker')) resume(false);
    }, true);
    document.addEventListener('keydown', event => {
      if (!suspended || event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      resume(true);
    }, true);
    content.addEventListener('change', event => {
      if (event.target.id === 'prototype-review-markers') { setMarkers(event.target.checked); return; }
      if (event.target.dataset.prototypeReviewScope) { applyScope(event.target); return; }
      const control = event.target.closest('[data-prototype-review-control]');
      if (control && control.tagName !== 'BUTTON') emit(control, control.type === 'checkbox' ? control.checked : control.value);
    });
    content.addEventListener('click', event => {
      const note = event.target.closest('[data-prototype-review-note]');
      if (note) { sources.get(note.dataset.prototypeReviewSource)?.highlight(note.dataset.prototypeReviewNote); return; }
      const control = event.target.closest('button[data-prototype-review-control]');
      if (control) emit(control, true);
    });
    document.addEventListener('keydown', event => {
      if (!isShortcut(event)) return;
      event.preventDefault();
      toggleHidden();
    });
    document.body.append(element);
    place();
    applyLayout();
  }

  function setMarkers(show) {
    markersRequested = show;
    render();
  }
  function syncMarkers() {
    for (const source of sources.values()) {
      const show = markersFor(source.config);
      if (source.markersShown !== show) { source.markersShown = show; source.markers(show); }
    }
  }

  function emit(control, value) {
    const source = sources.get(control.dataset.prototypeReviewSource);
    const definition = source?.config.controls.find(item => item.name === control.dataset.prototypeReviewControl);
    if (definition && !definition.disabled && valid(definition, value)) source.change(definition.name, value);
  }

  function create(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function bind(input, key, control, value = '') {
    input.dataset.prototypeReviewSource = key;
    input.dataset.prototypeReviewControl = control.name;
    input.dataset.prototypeReviewFocus = `${key}:${control.name}:${value}`;
    input.disabled = control.disabled;
    return input;
  }

  // Descriptive scenario lists become radio lists that explain only the selected option.
  function radioList(key, control) {
    const fieldset = create('fieldset', 'prototype-review-group');
    fieldset.append(create('legend', '', control.label));
    let list;
    let section = null;
    for (const option of control.options) {
      if (!list || option.section !== section) {
        section = option.section;
        if (section) fieldset.append(create('p', 'prototype-review-subsection', section));
        list = create('div', 'prototype-review-options');
        fieldset.append(list);
      }
      const label = create('label', 'prototype-review-option');
      const input = bind(document.createElement('input'), key, control, option.value);
      input.type = 'radio';
      input.name = `prototype-review-${key}-${control.name}`;
      input.value = option.value;
      input.checked = option.value === control.value;
      label.append(input, create('span', '', option.label));
      if (input.checked && option.description) {
        const description = create('span', 'prototype-review-option-description', option.description);
        description.id = `prototype-review-description-${key}-${control.name}`;
        input.setAttribute('aria-describedby', description.id);
        label.append(description);
      }
      list.append(label);
    }
    return fieldset;
  }

  function segmented(key, control) {
    const fieldset = create('fieldset', 'prototype-review-group prototype-review-setting');
    fieldset.append(create('legend', '', control.label));
    const group = create('div', 'prototype-review-segmented');
    for (const option of control.options) {
      const label = document.createElement('label');
      const input = bind(document.createElement('input'), key, control, option.value);
      input.type = 'radio';
      input.name = `prototype-review-${key}-${control.name}`;
      input.value = option.value;
      input.checked = option.value === control.value;
      label.append(input, create('span', '', option.label));
      if (option.description) label.title = option.description;
      group.append(label);
    }
    fieldset.append(group);
    const description = control.options.find(option => option.value === control.value)?.description;
    if (description) fieldset.append(create('p', 'prototype-review-description', description));
    return fieldset;
  }

  function renderControl(key, control) {
    if (control.type === 'checkbox') {
      const label = create('label', 'prototype-review-check');
      const input = bind(document.createElement('input'), key, control);
      input.type = 'checkbox';
      input.checked = control.value;
      label.append(input, create('span', '', control.label));
      return label;
    }
    const described = control.options.some(option => option.description || option.section);
    if (control.group === 'States' && described) return radioList(key, control);
    if (control.group === 'Settings' && control.options.length <= 4) return segmented(key, control);
    const label = create('label', 'prototype-review-field');
    const input = bind(document.createElement('select'), key, control);
    for (const option of control.options) input.add(new Option(option.label, option.value));
    input.value = control.value;
    label.append(create('span', '', control.label), input);
    return label;
  }

  function renderControls(key, config, group) {
    const controls = config.controls.filter(control => control.group === group);
    if (!controls.length) return null;
    const wrapper = create('div', 'prototype-review-controls');
    let section = null;
    for (const control of controls.filter(item => item.type !== 'button')) {
      if (control.section && control.section !== section) wrapper.append(create('p', 'prototype-review-subsection', control.section));
      section = control.section || section;
      wrapper.append(renderControl(key, control));
    }
    const buttons = controls.filter(control => control.type === 'button');
    if (buttons.length) {
      const actions = create('div', 'prototype-review-actions');
      for (const control of buttons) {
        const button = bind(create('button', '', control.label), key, control);
        button.type = 'button';
        actions.append(button);
      }
      wrapper.append(actions);
    }
    return wrapper;
  }

  // Scope lines such as [role: manager][state: retired] start a block that holds the details below them.
  const normalize = value => value.trim().toLowerCase().replace(/\s+/g, ' ');
  function parseCondition(raw) {
    const colon = raw.indexOf(':');
    const key = colon < 0 ? '' : normalize(raw.slice(0, colon));
    const plural = !conditionKinds.includes(key) && key.endsWith('s') && conditionKinds.includes(key.slice(0, -1));
    const value = (colon < 0 ? raw : raw.slice(colon + 1)).trim();
    // A plural attribute such as "roles: manager, member" applies to either listed value.
    const values = plural ? value.split(',').map(item => item.trim()).filter(Boolean) : [value];
    return { raw: raw.trim(), kind: plural ? key.slice(0, -1) : key, values };
  }
  function noteSections(text) {
    const sections = [{ conditions: [], lines: [] }];
    for (const line of text.split('\n')) {
      const plain = line.trim().replace(/^\*\*(.+)\*\*$/, '$1');
      if (scopeLine.test(plain)) sections.push({ conditions: [...plain.matchAll(/\[([^\]\n]+)\]/g)].map(match => parseCondition(match[1])), lines: [] });
      else sections[sections.length - 1].lines.push(line);
    }
    return sections.map(section => ({ conditions: section.conditions, text: section.lines.join('\n').trim() })).filter(section => section.conditions.length || section.text);
  }

  // A scenario covers a condition when one of its options (or a checkbox) declares it, or when a control named
  // like the attribute has an option whose value matches, with spaces written as hyphens.
  function conditionMatch(condition, config) {
    const wanted = condition.values.map(normalize);
    const declared = item => { const other = parseCondition(item); return other.kind === condition.kind && other.values.some(value => wanted.includes(normalize(value))); };
    for (const control of config.controls) {
      if (control.type === 'checkbox' && control.conditions.some(declared)) return { control, values: [true] };
      if (control.type !== 'select') continue;
      const named = normalize(control.name) === condition.kind;
      const values = control.options.filter(option => option.conditions.some(declared) || (named && wanted.some(value => value.replace(/ /g, '-') === normalize(option.value)))).map(option => option.value);
      if (values.length) return { control, values };
    }
    return null;
  }

  // A scope is shown in the prototype only when enabled scenario controls cover all of its conditions together;
  // conditions on the same select must share one option. Otherwise the scope stays plain text.
  function scopeTarget(conditions, config) {
    const byControl = new Map();
    for (const condition of conditions) {
      const match = conditionMatch(condition, config);
      if (!match || match.control.disabled) return null;
      const known = byControl.get(match.control.name);
      byControl.set(match.control.name, known ? { control: match.control, values: known.values.filter(value => match.values.includes(value)) } : match);
    }
    const changes = [...byControl.values()];
    if (changes.some(change => !change.values.length)) return null;
    return {
      met: changes.every(({ control, values }) => values.includes(control.value)),
      changes: changes.map(({ control, values }) => [control.name, values.includes(control.value) ? control.value : values[0]])
    };
  }

  function noteParagraph(text) {
    const paragraph = document.createElement('p');
    // Markdown bold (**...**) is shown bold.
    text.split(/\*\*(.+?)\*\*/).forEach((part, index) => paragraph.append(index % 2 ? create('strong', '', part) : part));
    return paragraph;
  }

  // With a context, scopes the prototype can show get a checkbox that switches to that scenario.
  function noteText(text, context = null) {
    const element = create('div', 'prototype-review-note-text');
    noteSections(text).forEach((section, sectionIndex) => {
      if (!section.conditions.length) { element.append(noteParagraph(section.text)); return; }
      const block = create('div', 'prototype-review-note-scope');
      const head = create('div', 'prototype-review-scope-head');
      const scope = section.conditions.map(condition => condition.raw).join(' and ');
      head.append(create('strong', 'prototype-review-scope-label', scope));
      const target = context ? scopeTarget(section.conditions, context.config) : null;
      if (target) {
        const label = create('label', 'prototype-review-check prototype-review-scope-toggle');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = target.met;
        input.setAttribute('aria-label', `Show in prototype: ${scope}`);
        input.dataset.prototypeReviewSource = context.key;
        input.dataset.prototypeReviewScope = JSON.stringify(target.changes);
        input.dataset.prototypeReviewFocus = `scope:${context.key}:${context.noteId}:${sectionIndex}`;
        label.append(input, create('span', '', 'Show in prototype'));
        head.append(label);
      }
      block.append(head);
      if (section.text) block.append(noteParagraph(section.text));
      element.append(block);
    });
    return element;
  }

  // Ticking switches to the scope's scenario; unticking returns those controls to the default (first option or off).
  function applyScope(input) {
    const source = sources.get(input.dataset.prototypeReviewSource);
    if (!source) return;
    let changes;
    try { changes = JSON.parse(input.dataset.prototypeReviewScope); } catch { return; }
    for (const [name, value] of changes) {
      const control = source.config.controls.find(item => item.name === name);
      if (!control || control.disabled) continue;
      const next = input.checked ? value : control.type === 'checkbox' ? false : control.options[0].value;
      if (control.value !== next && valid(control, next)) source.change(control.name, next);
    }
  }

  function renderNotes(key, config) {
    if (!config.designNotes.length) return null;
    const list = create('ol', 'prototype-review-notes');
    config.designNotes.forEach((note, index) => {
      const item = document.createElement('li');
      const target = create('button', 'prototype-review-note-target');
      target.type = 'button';
      target.dataset.prototypeReviewSource = key;
      target.dataset.prototypeReviewNote = note.id;
      target.dataset.prototypeReviewFocus = `note:${key}:${note.id}`;
      target.disabled = !note.visible;
      target.title = note.visible ? 'Show this element' : note.present ? 'Not shown in the current state'
        : `No element with id "${note.id}" in the current state; check the id in design-notes.js if this persists`;
      target.append(create('span', 'prototype-review-note-number', String(index + 1)), create('span', 'prototype-review-note-label', note.label));
      if (!note.visible) target.append(create('span', 'prototype-review-note-hidden', note.present ? 'Not shown' : 'Not in page'));
      item.append(target);
      if (note.text) item.append(noteText(note.text, { key, config, noteId: note.id }));
      list.append(item);
    });
    return list;
  }

  function renderAbout(config) {
    const about = create('div', 'prototype-review-about');
    about.append(create('p', 'prototype-review-state', describe(config.review)));
    for (const note of config.notes) about.append(create('p', '', note));
    if (config.links.length) {
      const list = document.createElement('ul');
      for (const entry of config.links) {
        const item = document.createElement('li');
        const anchor = create('a', '', entry.label);
        anchor.href = entry.href;
        anchor.target = '_blank';
        anchor.rel = 'noopener';
        item.append(anchor);
        list.append(item);
      }
      about.append(list);
    }
    return about;
  }

  const builders = {
    notes: (key, config) => renderNotes(key, config),
    scenarios: (key, config) => renderControls(key, config, 'States'),
    view: (key, config) => renderControls(key, config, 'Settings'),
    about: (key, config) => renderAbout(config)
  };
  const empty = {
    notes: 'No design notes for this view. Add them to design-notes.js next to the prototype, one "## #element-id Label" section per note.',
    scenarios: 'No scenarios for this view.',
    view: 'No view settings for this view.',
    about: 'No information available for this view.'
  };

  // The badge keeps an unfinished stage visible even while the panel is closed.
  function renderBadge(unfinished) {
    badge.hidden = !unfinished.length;
    if (!unfinished.length) return;
    const lowest = stages.find(stage => unfinished.some(config => config.review.stage === stage));
    badge.innerHTML = icon('alert');
    renderIcons(badge);
    badge.append(create('span', '', `${stageLabel(lowest)} stage`));
    toggle.title = `${unfinished.map(config => `${config.title}: ${describe(config.review)}`).join('\n')}\n\nDrag or use arrow keys to move it to another corner; Alt+Shift+R hides it`;
  }

  function render() {
    if (!content) return;
    if (selfConfig) sources.get('self').config = sanitize(withNotes(selfConfig));
    syncMarkers();
    scheduleMarkers();
    const focusKey = content.contains(document.activeElement) ? document.activeElement.dataset.prototypeReviewFocus : null;
    const active = activeFrame();
    const keys = ['self', active?.id].filter(key => key && sources.has(key));
    const primary = sources.get(keys[keys.length - 1])?.config;
    element.querySelector('.prototype-review-view').textContent = primary?.title ?? '';
    const status = element.querySelector('.prototype-review-status');
    status.textContent = primary ? describe(primary.review) : '';
    status.dataset.stage = primary?.review.stage ?? '';
    status.hidden = !primary;
    renderBadge(keys.map(key => sources.get(key).config).filter(config => config.review.stage !== 'complete'));
    for (const tab of tabs) {
      const panel = element.querySelector(`#prototype-review-panel-${tab.id}`);
      const parts = keys.map(key => [key, builders[tab.id](key, sources.get(key).config)]).filter(([, part]) => part);
      const children = parts.map(([key, part]) => {
        if (parts.length === 1) return part;
        const section = create('section', 'prototype-review-source');
        section.setAttribute('aria-label', sources.get(key).config.title);
        section.append(create('h3', '', sources.get(key).config.title), part);
        return section;
      });
      if (tab.id === 'notes' && parts.length) {
        const label = create('label', 'prototype-review-check prototype-review-markers-toggle');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.id = 'prototype-review-markers';
        input.checked = keys.some(key => markersFor(sources.get(key).config));
        input.dataset.prototypeReviewFocus = 'markers';
        label.append(input, create('span', '', 'Show numbered markers on the page'));
        children.unshift(label);
      }
      if (tab.id === 'about') children.push(create('p', 'prototype-review-help', 'Review tooling, not part of the design. Select a note to highlight its element. Markers are on automatically while a prototype is not complete; hover a marker to read its note and click it to highlight the element. While an element is highlighted, the open dialog steps aside; a shield takes the next click so it only brings the dialog back, or press Escape. The dialog opens centered unless a floating position was saved: drag its title or the move button, or use the arrow keys on the move button and the corner grip. Maximize fills the browser viewport; restore returns to the floating size and position. Floating dialogs collapse to their header when the pointer leaves and expand on hover; maximized dialogs stay expanded. Drag the round button or use its arrow keys to move it to another corner; Alt+Shift+R hides or shows it.'));
      if (!children.length) children.push(create('p', 'prototype-review-empty', empty[tab.id]));
      panel.replaceChildren(...children);
      if (panel.querySelector('[data-lucide]')) renderIcons(panel);
    }
    if (focusKey) [...content.querySelectorAll('[data-prototype-review-focus]')].find(node => node.dataset.prototypeReviewFocus === focusKey)?.focus();
    if (!body.hidden) applyLayout();
  }

  function register(config) {
    let current = config;
    const change = (name, value) => current.onChange?.(name, value);
    if (embedded) {
      const send = () => window.parent.postMessage({ type: 'prototype-review:register', config: sanitize(withNotes(current)) }, targetOrigin);
      window.addEventListener('message', event => {
        if (event.source !== window.parent || event.origin !== frameOrigin) return;
        const message = event.data;
        if (message?.type === 'prototype-review:highlight' && typeof message.id === 'string') { highlight(message.id); return; }
        if (message?.type === 'prototype-review:hold') { holdHighlight(); return; }
        if (message?.type === 'prototype-review:clear') { clearHighlight(false); return; }
        if (message?.type === 'prototype-review:markers' && typeof message.show === 'boolean') { showMarkers(message.show); return; }
        if (message?.type === 'prototype-review:shield' && typeof message.show === 'boolean') { setShield(message.show); return; }
        if (message?.type !== 'prototype-review:change' || typeof message.name !== 'string') return;
        const control = sanitize(current).controls.find(item => item.name === message.name);
        if (control && !control.disabled && valid(control, message.value)) change(control.name, message.value);
      });
      document.addEventListener('keydown', event => {
        if (!isShortcut(event)) return;
        event.preventDefault();
        window.parent.postMessage({ type: 'prototype-review:toggle' }, targetOrigin);
      });
      // The host needs highlight changes to hide and restore its panel. Clicks and Escape inside the frame also end a highlight the host holds for its own notes.
      document.addEventListener('pointerdown', event => {
        if (!event.target.closest?.('.prototype-review-marker')) window.parent.postMessage({ type: 'prototype-review:dismiss', restoreFocus: false }, targetOrigin);
      }, true);
      window.addEventListener('keydown', event => {
        if (event.key === 'Escape') window.parent.postMessage({ type: 'prototype-review:dismiss', restoreFocus: true }, targetOrigin);
      });
      highlightChanged = (active, restoreFocus) => window.parent.postMessage({ type: 'prototype-review:highlighted', active, restoreFocus }, targetOrigin);
      watchHighlightDismissal();
      refreshSelf = () => { send(); scheduleMarkers(); };
      send();
      return { update(next) { current = next; refreshSelf(); } };
    }
    build();
    selfConfig = current;
    sources.set('self', { config: sanitize(withNotes(current)), change, highlight, markers: showMarkers, hold: holdHighlight, clear: () => clearHighlight(false) });
    highlightChanged = (active, restoreFocus) => onHighlight('self', active, restoreFocus);
    watchHighlightDismissal();
    render();
    return { update(next) { current = selfConfig = next; render(); } };
  }

  // The shell hosts the panel for its embedded views; registrations arrive only from the listed frames.
  function host(options) {
    frames = options.frames;
    activeFrame = options.active;
    shieldHoles = () => frames().filter(frame => frame.isConnected && frame.getClientRects().length).map(frame => frame.getBoundingClientRect());
    build();
    window.addEventListener('message', event => {
      const frame = frames().find(item => item.contentWindow === event.source);
      if (!frame || event.origin !== frameOrigin) return;
      const message = event.data;
      if (message?.type === 'prototype-review:toggle') { toggleHidden(); return; }
      if (message?.type === 'prototype-review:highlighted') {
        if (sources.has(frame.id)) onHighlight(frame.id, message.active === true, message.restoreFocus === true);
        return;
      }
      if (message?.type === 'prototype-review:dismiss') {
        if (suspended) resume(message.restoreFocus === true);
        return;
      }
      if (message?.type !== 'prototype-review:register') return;
      const config = sanitize(message.config);
      if (!config) return;
      const post = data => frame.contentWindow.postMessage(data, targetOrigin);
      sources.set(frame.id, {
        config,
        change: (name, value) => post({ type: 'prototype-review:change', name, value }),
        highlight: id => post({ type: 'prototype-review:highlight', id }),
        markers: show => post({ type: 'prototype-review:markers', show }),
        hold: () => post({ type: 'prototype-review:hold' }),
        clear: () => post({ type: 'prototype-review:clear' }),
        shield: show => post({ type: 'prototype-review:shield', show })
      });
      if (suspended) post({ type: 'prototype-review:shield', show: true });
      // A (re)registered frame is a new source, so render() sends it the current marker choice.
      render();
    });
  }

  function refresh() { if (refreshSelf) refreshSelf(); else render(); }

  return { register, host, refresh, designNotes: setDesignNotes };
})();
