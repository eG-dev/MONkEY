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
  // The panel opens wide when the window allows it but always leaves part of the reviewed view visible.
  const sizes = { min: 320, initial: 1000, step: 32, viewReserve: 360 };
  const dragThreshold = 24;
  const noteId = /^[A-Za-z][\w-]{0,59}$/;
  const stages = ['rough', 'interactive', 'complete'];
  const scopeLine = /^(\[[^\]\n]+\])+$/;
  const icons = {
    review: 'sliders-horizontal',
    dock: 'panel-right',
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
  function sanitize(config) {
    if (!config || typeof config !== 'object') return null;
    const controls = (Array.isArray(config.controls) ? config.controls : []).slice(0, 20).flatMap(control => {
      if (!control || !types.includes(control.type) || typeof control.name !== 'string' || !/^[a-z][\w-]{0,40}$/i.test(control.name)) return [];
      const options = control.type !== 'select' ? [] : (Array.isArray(control.options) ? control.options : []).slice(0, 20)
        .filter(option => option && typeof option.value === 'string')
        .map(option => ({ value: limit(option.value, 60), label: limit(option.label, 80) || limit(option.value, 80), description: limit(option.description, 600), section: limit(option.section, 60) }));
      if (control.type === 'select' && !options.length) return [];
      const value = control.type === 'checkbox' ? control.value === true
        : control.type === 'select' ? (options.some(option => option.value === control.value) ? control.value : options[0].value) : null;
      return [{ name: control.name, type: control.type, label: limit(control.label, 80) || control.name, group: groups.includes(control.group) ? control.group : 'States', section: limit(control.section, 60), options, value, disabled: control.disabled === true }];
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
  // An overlay fills the whole element without being hidden behind its own content; it follows the element while scrolling.
  function clearHighlight() {
    clearTimeout(highlightTimer);
    cancelAnimationFrame(highlightFrame);
    highlightOverlay?.remove();
    highlightOverlay = null;
  }
  function highlight(id) {
    const target = noteTarget(id);
    if (!target || !visible(target)) return;
    clearHighlight();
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
  let resizer;
  // null = automatic: markers are shown for every prototype that is not complete, until the reviewer chooses.
  let markersRequested = null;
  const markersFor = config => markersRequested ?? config.review.stage !== 'complete';
  let selectedTab = 'notes';
  let side = 'end';
  let panelWidth = sizes.initial;
  let corner = { block: 'end', inline: 'end' };
  let frames = () => [];
  let activeFrame = () => null;
  let refreshSelf = null;

  function maxWidth() { return Math.max(sizes.min, innerWidth - sizes.viewReserve); }

  // panelWidth is the reviewer's preferred width; a narrow window clamps only the applied width.
  function appliedWidth() { return Math.min(Math.max(panelWidth, sizes.min), maxWidth(), innerWidth); }

  // The panel docks to the document's inline end by default, away from the shell navigation rail.
  function applyLayout() {
    const right = (side === 'end') !== documentRtl();
    const width = appliedWidth();
    body.dataset.dock = right ? 'right' : 'left';
    body.style.width = `${width}px`;
    resizer.setAttribute('aria-valuemin', String(sizes.min));
    resizer.setAttribute('aria-valuemax', String(maxWidth()));
    resizer.setAttribute('aria-valuenow', String(width));
    const dock = element.querySelector('.prototype-review-dock');
    const label = `Dock the panel on the ${right ? 'left' : 'right'}`;
    dock.setAttribute('aria-label', label);
    dock.title = label;
  }

  function setOpen(open) {
    body.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      refresh();
      applyLayout();
      element.querySelector(`#prototype-review-tab-${selectedTab}`).focus();
    }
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
      setOpen(body.hidden);
    });
    toggle.addEventListener('keydown', event => {
      const moves = { ArrowLeft: [true, null], ArrowRight: [false, null], ArrowUp: [null, true], ArrowDown: [null, false] };
      if (!moves[event.key] || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      moveTo(...moves[event.key]);
    });
  }

  function enableResizing() {
    let pointer = null;
    resizer.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      pointer = event.pointerId;
      resizer.setPointerCapture(event.pointerId);
      body.classList.add('is-resizing');
    });
    resizer.addEventListener('pointermove', event => {
      if (event.pointerId !== pointer) return;
      panelWidth = body.dataset.dock === 'right' ? innerWidth - event.clientX : event.clientX;
      panelWidth = appliedWidth();
      applyLayout();
    });
    const finish = event => {
      if (event.pointerId !== pointer) return;
      pointer = null;
      body.classList.remove('is-resizing');
    };
    resizer.addEventListener('pointerup', finish);
    resizer.addEventListener('pointercancel', finish);
    resizer.addEventListener('lostpointercapture', finish);
    resizer.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const grow = body.dataset.dock === 'right' ? 'ArrowLeft' : 'ArrowRight';
      if (event.key === 'Home') panelWidth = sizes.min;
      else if (event.key === 'End') panelWidth = maxWidth();
      else panelWidth = appliedWidth() + (event.key === grow ? 1 : -1) * sizes.step;
      panelWidth = appliedWidth();
      applyLayout();
    });
    window.addEventListener('resize', () => { if (!body.hidden) applyLayout(); });
  }

  function toggleHidden() {
    if (!element) return;
    element.hidden = !element.hidden;
    if (element.hidden) setOpen(false);
  }

  function build() {
    if (element) return;
    element = document.createElement('div');
    element.className = 'prototype-review';
    element.innerHTML = `<button type="button" class="prototype-review-toggle" aria-expanded="false" aria-controls="prototype-review-body" aria-label="Prototype review" aria-describedby="prototype-review-badge" title="Prototype review: drag or use arrow keys to move it to another corner; Alt+Shift+R hides it">${icon('review')}<span class="prototype-review-badge" id="prototype-review-badge" hidden></span></button>`
      + '<section class="prototype-review-body" id="prototype-review-body" lang="en" dir="ltr" aria-labelledby="prototype-review-title" hidden>'
      + '<div class="prototype-review-resize" role="separator" tabindex="0" aria-orientation="vertical" aria-controls="prototype-review-body" aria-label="Resize review panel" title="Drag or use arrow keys to resize"></div>'
      + '<header class="prototype-review-header"><div class="prototype-review-heading"><h2 id="prototype-review-title">Prototype review</h2><p class="prototype-review-view"></p><p class="prototype-review-status" hidden></p></div>'
      + `<button type="button" class="prototype-review-dock">${icon('dock')}</button><button type="button" class="prototype-review-close" aria-label="Close prototype review" title="Close (Escape)">${icon('close')}</button></header>`
      + `<div class="prototype-review-tabs" role="tablist" aria-label="Prototype review sections">${tabs.map(tab => `<button type="button" role="tab" id="prototype-review-tab-${tab.id}" aria-controls="prototype-review-panel-${tab.id}" aria-selected="${tab.id === selectedTab}" tabindex="${tab.id === selectedTab ? 0 : -1}" data-prototype-review-tab="${tab.id}">${tab.label}</button>`).join('')}</div>`
      + `<div class="prototype-review-content">${tabs.map(tab => `<div class="prototype-review-panel" role="tabpanel" id="prototype-review-panel-${tab.id}" aria-labelledby="prototype-review-tab-${tab.id}" tabindex="0"${tab.id === selectedTab ? '' : ' hidden'}></div>`).join('')}</div></section>`;
    renderIcons(element);
    toggle = element.querySelector('.prototype-review-toggle');
    badge = element.querySelector('.prototype-review-badge');
    body = element.querySelector('.prototype-review-body');
    content = element.querySelector('.prototype-review-content');
    resizer = element.querySelector('.prototype-review-resize');
    enableDragging();
    enableResizing();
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
    element.querySelector('.prototype-review-dock').addEventListener('click', () => { side = side === 'end' ? 'start' : 'end'; applyLayout(); });
    element.querySelector('.prototype-review-close').addEventListener('click', () => { setOpen(false); toggle.focus(); });
    body.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      toggle.focus();
    });
    content.addEventListener('change', event => {
      if (event.target.id === 'prototype-review-markers') { setMarkers(event.target.checked); return; }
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

  function noteText(text) {
    const paragraph = create('p', 'prototype-review-note-text');
    text.split('\n').forEach((line, index) => {
      if (index) paragraph.append('\n');
      // Markdown bold (**...**) is shown bold; scope lines are bold with or without it.
      const plain = line.trim().replace(/^\*\*(.+)\*\*$/, '$1');
      if (scopeLine.test(plain)) { paragraph.append(create('strong', '', plain)); return; }
      line.split(/\*\*(.+?)\*\*/).forEach((part, partIndex) => paragraph.append(partIndex % 2 ? create('strong', '', part) : part));
    });
    return paragraph;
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
      if (note.text) item.append(noteText(note.text));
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
      if (tab.id === 'about') children.push(create('p', 'prototype-review-help', 'Review tooling, not part of the design. Select a note to highlight its element. Markers are on automatically while a prototype is not complete; hover a marker to read its note and click it to highlight the element. Drag the panel edge or focus it and use the arrow keys to resize; the dock button switches sides. Drag the round button or use its arrow keys to move it to another corner; Alt+Shift+R hides or shows it.'));
      if (!children.length) children.push(create('p', 'prototype-review-empty', empty[tab.id]));
      panel.replaceChildren(...children);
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
        if (message?.type === 'prototype-review:markers' && typeof message.show === 'boolean') { showMarkers(message.show); return; }
        if (message?.type !== 'prototype-review:change' || typeof message.name !== 'string') return;
        const control = sanitize(current).controls.find(item => item.name === message.name);
        if (control && !control.disabled && valid(control, message.value)) change(control.name, message.value);
      });
      document.addEventListener('keydown', event => {
        if (!isShortcut(event)) return;
        event.preventDefault();
        window.parent.postMessage({ type: 'prototype-review:toggle' }, targetOrigin);
      });
      refreshSelf = () => { send(); scheduleMarkers(); };
      send();
      return { update(next) { current = next; refreshSelf(); } };
    }
    build();
    selfConfig = current;
    sources.set('self', { config: sanitize(withNotes(current)), change, highlight, markers: showMarkers });
    render();
    return { update(next) { current = selfConfig = next; render(); } };
  }

  // The shell hosts the panel for its embedded views; registrations arrive only from the listed frames.
  function host(options) {
    frames = options.frames;
    activeFrame = options.active;
    build();
    window.addEventListener('message', event => {
      const frame = frames().find(item => item.contentWindow === event.source);
      if (!frame || event.origin !== frameOrigin) return;
      const message = event.data;
      if (message?.type === 'prototype-review:toggle') { toggleHidden(); return; }
      if (message?.type !== 'prototype-review:register') return;
      const config = sanitize(message.config);
      if (!config) return;
      const post = data => frame.contentWindow.postMessage(data, targetOrigin);
      sources.set(frame.id, {
        config,
        change: (name, value) => post({ type: 'prototype-review:change', name, value }),
        highlight: id => post({ type: 'prototype-review:highlight', id }),
        markers: show => post({ type: 'prototype-review:markers', show })
      });
      // A (re)registered frame is a new source, so render() sends it the current marker choice.
      render();
    });
  }

  function refresh() { if (refreshSelf) refreshSelf(); else render(); }

  return { register, host, refresh, designNotes: setDesignNotes };
})();
