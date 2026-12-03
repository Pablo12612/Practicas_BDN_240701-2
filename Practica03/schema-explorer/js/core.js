/* ==========================================================================
   AeroSchema · núcleo compartido
   ========================================================================== */
(function () {
  'use strict';

  const DB = window.DB;
  if (!DB) {
    document.body.insertAdjacentHTML('afterbegin', '<p style="padding:24px;font:16px sans-serif">No se encontró data.js. Ejecuta los scripts de análisis para generarlo.</p>');
    throw new Error('AeroSchema: falta window.DB');
  }

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  const refs = {
    dictView: $('#dictionary-view'),
    diagramView: $('#diagram-view'),
    tabDict: $('#tab-dictionary'),
    tabDiagram: $('#tab-diagram'),
    viewSwitch: $('.view-switch'),
    dictSearch: $('#dict-search'),
    entitySearch: $('#entity-search'),
    helpModal: $('#help-modal'),
    helpBtn: $('#help-btn'),
    helpClose: $('#help-close'),
    insightGrid: $('#insight-grid'),
    toastStack: $('#toast-stack'),
    srLive: $('#sr-live'),
    diagramCounts: $('.diagram-counts')
  };

  const tableByName = new Map(DB.tables.map((table) => [table.name, table]));
  const domainById = new Map(DB.domains.map((domain) => [domain.id, domain]));
  const relById = new Map(DB.relationships.map((rel) => [rel.id, rel]));

  const relsByTable = new Map(DB.tables.map((table) => [table.name, []]));
  DB.relationships.forEach((rel) => {
    if (!relsByTable.has(rel.from)) relsByTable.set(rel.from, []);
    if (!relsByTable.has(rel.to)) relsByTable.set(rel.to, []);
    relsByTable.get(rel.from).push(rel);
    if (rel.to !== rel.from) relsByTable.get(rel.to).push(rel);
  });

  const coreTables = ['tb_users', 'tb_products', 'tbd_products_users_providers', 'tb_buyer_orders', 'tbc_categories'];
  const diagramDefaultExpanded = new Set(coreTables);

  const state = {
    view: 'dictionary',
    dict: {
      query: '',
      domain: null,
      open: new Set(DB.tables.filter((table) => table.defaultExpanded).map((table) => table.name)),
      built: false,
      activeTable: null
    },
    diagram: {
      built: false,
      laidOut: false,
      initialCameraDone: false,
      expanded: new Set(diagramDefaultExpanded),
      positions: new Map(),
      x: 0,
      y: 0,
      scale: 1,
      selectedTable: null,
      hoverTable: null,
      hoverRel: null,
      lockedRel: null,
      popoverRel: null,
      popAnchor: null,
      edgeAnchors: new Map(),
      miniMap: null,
      drag: null,
      pan: null,
      searchActive: -1,
      relationIds: []
    }
  };

  function fmt(number) {
    return Number(number || 0).toLocaleString('es-MX');
  }

  function normalize(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function highlight(text, query) {
    const safe = esc(text);
    if (!query) return safe;
    const source = String(text == null ? '' : text);
    const lower = source.toLocaleLowerCase('es');
    const needle = String(query).toLocaleLowerCase('es');
    if (!needle || !lower.includes(needle)) return safe;
    let output = '';
    let cursor = 0;
    let index = lower.indexOf(needle);
    while (index !== -1) {
      output += esc(source.slice(cursor, index));
      output += '<mark>' + esc(source.slice(index, index + needle.length)) + '</mark>';
      cursor = index + needle.length;
      index = lower.indexOf(needle, cursor);
    }
    output += esc(source.slice(cursor));
    return output;
  }

  const kindClassMap = {
    text: 'kind-text',
    phone: 'kind-text',
    email: 'kind-text',
    url: 'kind-text',
    currency: 'kind-money',
    number: 'kind-number',
    money: 'kind-money',
    date: 'kind-date',
    boolean: 'kind-boolean',
    enum: 'kind-enum',
    binary: 'kind-binary',
    geo: 'kind-geo',
    secret: 'kind-secret'
  };

  function kindClass(kind) {
    return kindClassMap[kind] || 'kind-text';
  }

  function domainClass(domain) {
    return 'domain-' + (domain || 'sistema');
  }

  function countLabel(number) {
    return fmt(number) + (Number(number) === 1 ? ' fila' : ' filas');
  }

  function setText(id, value) {
    const node = document.getElementById(id);
    if (node) node.textContent = value;
  }

  function live(message) {
    if (!refs.srLive) return;
    refs.srLive.textContent = '';
    window.setTimeout(() => { refs.srLive.textContent = message; }, 30);
  }

  function nextFrame(callback) {
    let done = false;
    const run = () => {
      if (done) return;
      done = true;
      callback();
    };
    window.requestAnimationFrame(run);
    window.setTimeout(run, 90);
  }

  function toast(message, icon) {
    if (!refs.toastStack) return;
    const node = document.createElement('div');
    node.className = 'toast';
    node.innerHTML = '<span class="toast-icon">' + esc(icon || '✓') + '</span><span>' + esc(message) + '</span>';
    refs.toastStack.appendChild(node);
    while (refs.toastStack.children.length > 3) {
      refs.toastStack.firstElementChild.remove();
    }
    window.setTimeout(() => {
      node.classList.add('is-leaving');
      window.setTimeout(() => node.remove(), 280);
    }, 3400);
  }

  function initMeta() {
    const meta = DB.meta;
    setText('dock-records', fmt(meta.totalRows) + ' registros');
    setText('hero-populated', fmt(meta.populatedTables));
    setText('hero-relations', fmt(meta.relationshipCount));
    setText('orb-number', fmt(meta.tableCount));
    setText('orbit-records', fmt(meta.totalRows));
    setText('orbit-relations', fmt(meta.relationshipCount));
    setText('orbit-columns', fmt(meta.columnCount));
    setText('stat-tables', fmt(meta.tableCount));
    setText('stat-rows', fmt(meta.totalRows));
    setText('stat-relations', fmt(meta.relationshipCount));
    setText('stat-columns', fmt(meta.columnCount));

    if (refs.diagramCounts) {
      refs.diagramCounts.innerHTML = '<span><strong>' + fmt(meta.tableCount) + '</strong> tablas</span><span><strong>' + fmt(meta.relationshipCount) + '</strong> conexiones</span>';
    }
  }

  function renderInsights() {
    if (!refs.insightGrid) return;
    refs.insightGrid.innerHTML = DB.insights.map((insight) => {
      const tone = insight.tone === 'warn' ? ' warn' : '';
      return '<article class="insight-card' + tone + '">' +
        '<span class="insight-icon" aria-hidden="true">' + esc(insight.icon) + '</span>' +
        '<div><h3>' + esc(insight.title) + '</h3><p>' + esc(insight.text) + '</p></div>' +
        '</article>';
    }).join('');
  }

  function updateHash(view, target) {
    const hash = '#' + view + (target ? '/' + encodeURIComponent(target) : '');
    if (window.location.hash === hash) return;
    try {
      window.history.replaceState(null, '', hash);
    } catch (error) {
      window.location.hash = hash;
    }
  }

  function showView(view, options) {
    const opts = options || {};
    const next = view === 'diagram' ? 'diagram' : 'dictionary';
    const isDiagram = next === 'diagram';
    state.view = next;

    if (refs.dictView) refs.dictView.hidden = isDiagram;
    if (refs.diagramView) refs.diagramView.hidden = !isDiagram;
    document.body.classList.toggle('view-diagram', isDiagram);

    if (refs.tabDict) {
      refs.tabDict.classList.toggle('is-active', !isDiagram);
      refs.tabDict.setAttribute('aria-selected', String(!isDiagram));
    }
    if (refs.tabDiagram) {
      refs.tabDiagram.classList.toggle('is-active', isDiagram);
      refs.tabDiagram.setAttribute('aria-selected', String(isDiagram));
    }

    document.title = (isDiagram ? 'Diagrama EER' : 'Diccionario de datos') + ' · AeroSchema';

    const target = opts.table || opts.relation || null;
    updateHash(next, target);

    if (isDiagram) {
      if (window.Aero.diagram) window.Aero.diagram.activate(opts);
    } else if (window.Aero.dictionary) {
      window.Aero.dictionary.activate(opts);
    }
  }

  function openDictionary(table, options) {
    const opts = Object.assign({}, options || {}, { table: table });
    showView('dictionary', opts);
  }

  function focusDiagram(target, options) {
    const opts = Object.assign({}, options || {});
    if (relById.has(target)) {
      opts.relation = target;
      delete opts.table;
    } else {
      opts.table = target;
    }
    showView('diagram', opts);
  }

  function parseRoute() {
    let raw = '';
    try {
      raw = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    } catch (error) {
      raw = window.location.hash.replace(/^#/, '');
    }
    const slash = raw.indexOf('/');
    const view = (slash === -1 ? raw : raw.slice(0, slash)) || 'dictionary';
    const target = slash === -1 ? '' : raw.slice(slash + 1);
    return { view: view === 'diagram' ? 'diagram' : 'dictionary', target: target };
  }

  function route(options) {
    const routeInfo = parseRoute();
    if (routeInfo.view === 'diagram') {
      const opts = {};
      if (routeInfo.target) {
        if (relById.has(routeInfo.target)) opts.relation = routeInfo.target;
        else opts.table = routeInfo.target;
      }
      if (options && options.initial) opts.initial = true;
      showView('diagram', opts);
    } else {
      const opts = {};
      if (routeInfo.target) opts.table = routeInfo.target;
      showView('dictionary', opts);
    }
  }

  /* ------------------------------- Help modal ------------------------------ */

  let helpReturnFocus = null;
  let bodyOverflowBefore = '';

  function openHelp() {
    if (!refs.helpModal || !refs.helpModal.hidden) return;
    helpReturnFocus = document.activeElement;
    bodyOverflowBefore = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    refs.helpModal.hidden = false;
    const focusTarget = refs.helpClose || refs.helpModal.querySelector('button');
    if (focusTarget) window.setTimeout(() => focusTarget.focus(), 30);
    live('Ayuda y atajos abiertos.');
  }

  function closeHelp() {
    if (!refs.helpModal || refs.helpModal.hidden) return;
    refs.helpModal.hidden = true;
    document.body.style.overflow = bodyOverflowBefore;
    if (helpReturnFocus && document.contains(helpReturnFocus)) {
      helpReturnFocus.focus();
    }
    helpReturnFocus = null;
  }

  function trapHelpFocus(event) {
    if (!refs.helpModal || refs.helpModal.hidden || event.key !== 'Tab') return;
    const focusables = $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', refs.helpModal)
      .filter((node) => !node.disabled && node.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ------------------------------- Bindings -------------------------------- */

  function bindCore() {
    $$('[data-view]').forEach((button) => {
      button.addEventListener('click', () => showView(button.dataset.view));
    });

    $$('[data-view-link]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        showView(link.dataset.viewLink);
      });
    });

    if (refs.viewSwitch) {
      refs.viewSwitch.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        if (!event.target.closest('.switch-btn')) return;
        event.preventDefault();
        const next = state.view === 'dictionary' ? 'diagram' : 'dictionary';
        showView(next);
        const tab = next === 'diagram' ? refs.tabDiagram : refs.tabDict;
        if (tab) window.setTimeout(() => tab.focus(), 20);
      });
    }

    if (refs.helpBtn) refs.helpBtn.addEventListener('click', openHelp);
    if (refs.helpClose) refs.helpClose.addEventListener('click', closeHelp);
    if (refs.helpModal) {
      refs.helpModal.addEventListener('click', (event) => {
        if (event.target === refs.helpModal) closeHelp();
      });
      refs.helpModal.addEventListener('keydown', trapHelpFocus);
    }

    document.addEventListener('keydown', (event) => {
      const tag = (event.target.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || event.target.isContentEditable;

      if (event.key === 'Escape') {
        if (refs.helpModal && !refs.helpModal.hidden) {
          closeHelp();
          return;
        }
        let handled = false;
        if (window.Aero.diagram) handled = window.Aero.diagram.escape();
        if (!handled && window.Aero.dictionary) handled = window.Aero.dictionary.escape();
        if (!handled && state.view === 'diagram' && window.Aero.diagram) {
          window.Aero.diagram.clearSelection();
        }
        return;
      }

      if (typing || event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === '/') {
        event.preventDefault();
        const target = state.view === 'diagram' ? refs.entitySearch : refs.dictSearch;
        if (target) {
          target.focus();
          target.select();
        }
        return;
      }

      if (event.key === '?') {
        event.preventDefault();
        openHelp();
        return;
      }

      if (event.key === '1') {
        showView('dictionary');
      } else if (event.key === '2') {
        showView('diagram');
      }
    });

    window.addEventListener('hashchange', () => route(false));
  }

  function init() {
    initMeta();
    renderInsights();
    bindCore();
  }

  window.Aero = {
    DB: DB,
    $: $,
    $$: $$,
    refs: refs,
    state: state,
    tableByName: tableByName,
    domainById: domainById,
    relById: relById,
    relsByTable: relsByTable,
    coreTables: coreTables,
    fmt: fmt,
    normalize: normalize,
    esc: esc,
    highlight: highlight,
    kindClass: kindClass,
    domainClass: domainClass,
    countLabel: countLabel,
    setText: setText,
    live: live,
    nextFrame: nextFrame,
    toast: toast,
    showView: showView,
    openDictionary: openDictionary,
    focusDiagram: focusDiagram,
    updateHash: updateHash,
    route: route,
    init: init,
    openHelp: openHelp,
    closeHelp: closeHelp,
    dictionary: null,
    diagram: null
  };
})();
