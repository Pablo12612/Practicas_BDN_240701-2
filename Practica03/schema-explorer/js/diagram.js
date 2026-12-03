/* ==========================================================================
   AeroSchema · diagrama EER interactivo
   ========================================================================== */
(function () {
  'use strict';

  const A = window.Aero;
  const state = A.state;
  const D = state.diagram;

  const refs = {
    canvas: A.$('#diagram-canvas'),
    world: A.$('#world'),
    edgesLayer: A.$('#edges-layer'),
    laneLabels: A.$('#lane-labels'),
    edges: A.$('#edges'),
    nodeLayer: A.$('#node-layer'),
    entitySearch: A.$('#entity-search'),
    entitySearchWrap: A.$('#entity-search-wrap'),
    entityResults: A.$('#entity-results'),
    drawerToggle: A.$('#drawer-toggle'),
    drawer: A.$('#tables-drawer'),
    drawerClose: A.$('#drawer-close'),
    drawerList: A.$('#drawer-list'),
    zoomIn: A.$('#zoom-in'),
    zoomOut: A.$('#zoom-out'),
    zoomLevel: A.$('#zoom-level'),
    fitView: A.$('#fit-view'),
    autoLayout: A.$('#auto-layout'),
    expandAll: A.$('#expand-all'),
    collapseAll: A.$('#collapse-all'),
    legend: A.$('#canvas-legend'),
    legendToggle: A.$('#legend-toggle'),
    minimap: A.$('#minimap'),
    minimapHint: A.$('#minimap-hint'),
    hint: A.$('#canvas-hint'),
    popover: A.$('#relation-popover'),
    popoverClose: A.$('#popover-close'),
    popoverTitle: A.$('#popover-title'),
    popoverDescription: A.$('#popover-description'),
    popoverMeta: A.$('#popover-meta'),
    popoverDictionary: A.$('#popover-dictionary'),
    status: A.$('#diagram-status-text')
  };

  const NODE_WIDTH = 316;
  const LANES = [
    { id: 'personas', order: ['tb_users', 'tb_people', 'tb_user_addresses', 'tbd_address_components'] },
    { id: 'catalogo', order: ['tb_products', 'tbc_categories', 'tbd_products_users_providers', 'tbd_products_categories', 'tbd_product_images', 'tbd_product_reviews', 'tbd_users_wishlist_products', 'tbc_product_brands'] },
    { id: 'compras', order: ['tb_buyer_orders', 'tb_carts', 'tbd_order_items', 'tbd_carts_items', 'tbc_order_statuses'] },
    { id: 'pagos', order: ['tb_order_payments', 'tbd_payment_transactions', 'tbd_user_payment_methods', 'tbc_payment_methods_types'] },
    { id: 'logistica', order: ['tb_order_shipments', 'tbd_shipment_tracking', 'tbc_shipping_carriers'] },
    { id: 'sistema', order: ['tb_logs'] }
  ];
  const LANE_BY_TABLE = new Map();
  LANES.forEach((lane) => lane.order.forEach((name) => LANE_BY_TABLE.set(name, lane.id)));

  const nodeByTable = new Map();
  const edgeElements = new Map();
  const fieldRows = new Map();
  const collapseButtons = new Map();
  let layoutStarted = false;
  let edgeFrame = 0;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MIN_SCALE = 0.2;
  const MAX_SCALE = 1.8;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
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

  function svgEl(tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach((key) => node.setAttribute(key, attrs[key]));
    }
    return node;
  }

  function setStatus(message) {
    if (refs.status) refs.status.textContent = message;
  }

  function nodeFor(table) {
    return nodeByTable.get(table);
  }

  function tableForNode(node) {
    const entity = node && node.closest ? node.closest('.entity') : null;
    return entity ? entity.dataset.table : null;
  }

  function hideHint() {
    if (refs.hint) refs.hint.classList.add('is-hidden');
  }

  /* ------------------------------ Node markup ------------------------------ */

  function diagramFlags(column) {
    const flags = [];
    if (column.isPk) flags.push('<span class="tag tag-pk" title="Llave primaria">PK</span>');
    if (column.isFk) {
      const target = column.fkTarget ? ' → ' + column.fkTarget.table + '.' + column.fkTarget.column : '';
      flags.push('<span class="tag tag-fk" title="' + A.esc('Llave foránea' + target) + '">FK</span>');
    }
    if (column.isUnique) flags.push('<span class="tag tag-uq" title="Única">UQ</span>');
    if (column.autoIncrement) flags.push('<span class="tag tag-ai" title="Auto-incremental">AI</span>');
    if (column.default != null && column.default !== '') {
      flags.push('<span class="tag tag-def" title="' + A.esc('Por defecto: ' + column.default) + '">DEF</span>');
    }
    if (column.required) flags.push('<span class="tag tag-nn" title="Obligatorio">NN</span>');
    else flags.push('<span class="tag tag-null" title="Admite NULL">NULL</span>');
    if (column.checks && column.checks.length) {
      flags.push('<span class="tag tag-def" title="' + A.esc(column.checks.join(' · ')) + '">CHK</span>');
    }
    return flags.join('');
  }

  function fieldMarkup(column) {
    const classes = ['field-row'];
    if (column.isPk) classes.push('is-pk');
    if (column.isFk) classes.push('is-fk');
    const title = [
      column.name,
      column.type,
      column.meaning,
      column.fkTarget ? 'FK → ' + column.fkTarget.table + '.' + column.fkTarget.column : '',
      column.default != null ? 'Default: ' + column.default : ''
    ].filter(Boolean).join(' · ');

    return '<div class="' + classes.join(' ') + '" data-col="' + A.esc(column.name) + '"' +
      (column.fkTarget ? ' data-fk-table="' + A.esc(column.fkTarget.table) + '" data-fk-col="' + A.esc(column.fkTarget.column) + '"' : '') +
      ' title="' + A.esc(title) + '">' +
      '<span class="field-tags">' + diagramFlags(column) + '</span>' +
      '<span class="field-name">' + A.esc(column.name) + '</span>' +
      '<span class="field-type">' + A.esc(column.type) + '</span>' +
      '<span class="fk-arrow" aria-hidden="true">↗</span>' +
      '</div>';
  }

  function nodeMarkup(table) {
    const expanded = D.expanded.has(table.name);
    const domain = A.domainById.get(table.domain) || {};
    const pillClass = table.empty ? ' is-zero' : '';
    const tag = table.isJunction ? 'N:M' : table.empty ? 'Vacía' : (table.tags && table.tags[0]) || '';
    const peek = '<div class="entity-peek">' +
      '<code>' + A.esc((table.primaryKey || []).join(', ') || 'sin PK') + '</code>' +
      '<span class="peek-dot" aria-hidden="true"></span>' +
      '<span><strong>' + table.columnCount + '</strong> campos</span>' +
      '<span class="peek-relations">' + table.relationCount + ' rel.</span>' +
      '</div>';

    const body = '<div class="entity-body"><div class="entity-fields">' +
      table.columns.map(fieldMarkup).join('') +
      '</div></div>';

    return '<article class="entity glass ' + A.domainClass(table.domain) + (expanded ? '' : ' is-collapsed') + '" data-table="' + A.esc(table.name) + '">' +
      '<div class="entity-head">' +
      '<span class="entity-icon" aria-hidden="true">' + A.esc(table.icon) + '</span>' +
      '<span class="entity-title">' +
      '<span class="entity-name" title="' + A.esc(table.name) + '">' + A.esc(table.name) + '</span>' +
      '<span class="entity-domain">' + A.esc(domain.short || table.domain) + (tag ? ' <span class="entity-tag">' + A.esc(tag) + '</span>' : '') + '</span>' +
      '</span>' +
      '<span class="entity-record' + pillClass + '" title="' + A.esc(A.countLabel(table.rowCount)) + '">' +
      '<span>' + A.fmt(table.rowCount) + '</span><small>filas</small></span>' +
      '<span class="entity-actions">' +
      '<button class="entity-btn" type="button" data-act="dict" aria-label="' + A.esc('Abrir ficha de ' + table.name + ' en el diccionario') + '" title="Ver ficha en el diccionario">' +
      '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 4.5h4.5A1.5 1.5 0 0 1 10 6v10a2 2 0 0 0-2-2H4V4.5Zm12 0h-4.5A1.5 1.5 0 0 0 10 6v10a2 2 0 0 1 2-2h4V4.5Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>' +
      '</button>' +
      '<button class="entity-btn collapse-btn" type="button" data-act="collapse" aria-expanded="' + String(expanded) + '" aria-label="' + A.esc((expanded ? 'Ocultar' : 'Mostrar') + ' campos de ' + table.name) + '" title="Mostrar u ocultar campos">' +
      '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 12 5-4 5 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      '</button>' +
      '</span>' +
      '</div>' +
      peek +
      body +
      '<div class="entity-foot">' +
      '<span>' + table.columnCount + ' campos · ' + table.relationCount + ' relaciones</span>' +
      '<button type="button" data-act="dict">Ficha completa <span aria-hidden="true">→</span></button>' +
      '</div>' +
      '</article>';
  }

  function renderNodes() {
    if (!refs.nodeLayer) return;
    refs.nodeLayer.innerHTML = LANES.map((lane) => lane.order.map((name) => {
      const table = A.tableByName.get(name);
      return table ? nodeMarkup(table) : '';
    }).join('')).join('');

    A.$$('.entity', refs.nodeLayer).forEach((node) => {
      const name = node.dataset.table;
      nodeByTable.set(name, node);
      const rows = new Map();
      A.$$('.field-row', node).forEach((row) => rows.set(row.dataset.col, row));
      fieldRows.set(name, rows);
      const button = A.$('.collapse-btn', node);
      if (button) collapseButtons.set(name, button);
    });

    D.built = true;
  }

  function renderDrawer() {
    if (!refs.drawerList) return;
    refs.drawerList.innerHTML = A.DB.domains.map((domain) => {
      const tables = A.DB.tables.filter((table) => table.domain === domain.id);
      if (!tables.length) return '';
      return '<div class="drawer-group ' + A.domainClass(domain.id) + '">' +
        '<div class="drawer-group-label"><span aria-hidden="true">' + A.esc(domain.icon) + '</span>' + A.esc(domain.short) + '</div>' +
        tables.map((table) =>
          '<button class="drawer-link" type="button" data-table="' + A.esc(table.name) + '" title="' + A.esc(table.friendly) + '">' +
          '<span class="index-dot" aria-hidden="true"></span>' + A.esc(table.name) +
          '<span class="drawer-count">' + A.fmt(table.rowCount) + '</span></button>'
        ).join('') + '</div>';
    }).join('');
  }

  function init() {
    renderNodes();
    renderDrawer();
    bind();
  }


  /* -------------------------------- Layout --------------------------------- */

  function laneIndex(laneId) {
    return Math.max(0, LANES.findIndex((lane) => lane.id === laneId));
  }

  function nodeHeight(name) {
    const node = nodeByTable.get(name);
    return node ? (node.offsetHeight || 88) : 88;
  }

  function nodeWidth(name) {
    const node = nodeByTable.get(name);
    return node ? (node.offsetWidth || NODE_WIDTH) : NODE_WIDTH;
  }

  function setNodePosition(name, x, y) {
    const node = nodeByTable.get(name);
    if (!node) return;
    const position = { x: Math.round(x), y: Math.round(y) };
    D.positions.set(name, position);
    node.style.left = position.x + 'px';
    node.style.top = position.y + 'px';
  }

  function autoLayoutPositions(animate) {
    const startX = 90;
    const startY = 84;
    const gapX = 92;
    const gapY = 34;

    LANES.forEach((lane, lanePosition) => {
      const x = startX + lanePosition * (NODE_WIDTH + gapX);
      let y = startY;
      lane.order.forEach((name) => {
        if (!A.tableByName.has(name)) return;
        const node = nodeByTable.get(name);
        if (animate) {
          node.style.transition = 'left .35s ease, top .35s ease';
          window.setTimeout(() => { node.style.transition = ''; }, 400);
        }
        setNodePosition(name, x, y);
        y += nodeHeight(name) + gapY;
      });
    });

    updateWorldSize();
    drawLaneLabels();
    D.laidOut = true;
    drawEdges();
    drawMinimap();
  }

  function reflowLane(laneId, startY) {
    const lane = LANES.find((item) => item.id === laneId);
    if (!lane) return;
    const present = lane.order.filter((name) => D.positions.has(name));
    present.sort((a, b) => D.positions.get(a).y - D.positions.get(b).y);
    let y = typeof startY === 'number' ? startY : 84;
    present.forEach((name) => {
      const position = D.positions.get(name);
      setNodePosition(name, position.x, y);
      y += nodeHeight(name) + 34;
    });
  }

  function reflowAllLanes() {
    LANES.forEach((lane) => reflowLane(lane.id));
    updateWorldSize();
    drawEdges();
    drawMinimap();
  }

  function updateWorldSize() {
    if (!refs.edgesLayer) return;
    let maxX = 0;
    let maxY = 0;
    D.positions.forEach((position, name) => {
      maxX = Math.max(maxX, position.x + nodeWidth(name));
      maxY = Math.max(maxY, position.y + nodeHeight(name));
    });
    const width = Math.max(2800, maxX + 420);
    const height = Math.max(2200, maxY + 420);
    refs.edgesLayer.style.width = width + 'px';
    refs.edgesLayer.style.height = height + 'px';
  }

  function drawLaneLabels() {
    if (!refs.laneLabels) return;
    refs.laneLabels.textContent = '';
    LANES.forEach((lane, index) => {
      const domain = A.domainById.get(lane.id) || { short: lane.id, color: '#0284c7' };
      const x = 90 + index * (NODE_WIDTH + 92);
      const count = lane.order.filter((name) => A.tableByName.has(name)).length;
      const text = svgEl('text', {
        x: x,
        y: 58,
        class: 'lane-label',
        fill: domain.color,
        'fill-opacity': '0.6'
      });
      text.textContent = domain.short + ' · ' + count;
      refs.laneLabels.appendChild(text);

      const line = svgEl('line', {
        x1: x,
        y1: 66,
        x2: x + NODE_WIDTH,
        y2: 66,
        stroke: domain.color,
        'stroke-opacity': '0.18',
        'stroke-width': '1'
      });
      refs.laneLabels.appendChild(line);
    });
  }

  /* -------------------------------- Camera --------------------------------- */

  function applyCamera() {
    if (!refs.world) return;
    refs.world.style.transform = 'translate3d(' + D.x + 'px,' + D.y + 'px,0) scale(' + D.scale + ')';
    refs.canvas.classList.toggle('is-far', D.scale < 0.9);
    if (refs.zoomLevel) refs.zoomLevel.textContent = Math.round(D.scale * 100) + '%';
    drawMinimap();
    positionPopover();
  }

  function setCamera(x, y, scale, silent) {
    D.x = x;
    D.y = y;
    D.scale = clamp(scale, MIN_SCALE, MAX_SCALE);
    if (!silent) applyCamera();
  }

  function canvasSize() {
    return {
      width: refs.canvas ? refs.canvas.clientWidth : 1000,
      height: refs.canvas ? refs.canvas.clientHeight : 700
    };
  }

  function nodeRect(name) {
    const position = D.positions.get(name);
    if (!position) return null;
    return {
      x: position.x,
      y: position.y,
      w: nodeWidth(name),
      h: nodeHeight(name)
    };
  }

  function boundsFor(names) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    names.forEach((name) => {
      const rect = nodeRect(name);
      if (!rect) return;
      minX = Math.min(minX, rect.x);
      minY = Math.min(minY, rect.y);
      maxX = Math.max(maxX, rect.x + rect.w);
      maxY = Math.max(maxY, rect.y + rect.h);
    });
    if (minX === Infinity) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  function focusNames(names, options) {
    const opts = options || {};
    const bounds = boundsFor(names);
    if (!bounds) return;
    const size = canvasSize();
    const padding = opts.padding == null ? 130 : opts.padding;
    const maxScale = opts.maxScale == null ? 1 : opts.maxScale;
    const availableWidth = Math.max(220, size.width - padding * 2);
    const availableHeight = Math.max(180, size.height - padding * 2);
    const scale = clamp(Math.min(availableWidth / bounds.w, availableHeight / bounds.h, maxScale), MIN_SCALE, MAX_SCALE);
    const centerX = bounds.x + bounds.w / 2;
    const centerY = bounds.y + bounds.h / 2;
    setCamera(size.width / 2 - centerX * scale, size.height / 2 - centerY * scale, scale);
    D.initialCameraDone = true;
  }

  function focusCore() {
    const preferred = ['tb_users', 'tb_products'];
    const names = preferred.filter((name) => D.positions.has(name));
    if (names.length) {
      focusNames(names, { maxScale: 0.9, padding: 72 });
      setStatus('Vista inicial · tablas principales');
    } else {
      fitView();
    }
  }

  function fitView() {
    const names = Array.from(D.positions.keys());
    if (!names.length) return;
    focusNames(names, { maxScale: 1.05, padding: 96 });
    setStatus('Vista completa · ' + names.length + ' entidades');
    hideHint();
  }

  function zoomAt(factor, clientX, clientY) {
    if (!refs.canvas) return;
    const rect = refs.canvas.getBoundingClientRect();
    const pointX = clientX == null ? rect.width / 2 : clientX - rect.left;
    const pointY = clientY == null ? rect.height / 2 : clientY - rect.top;
    const previous = D.scale;
    const next = clamp(D.scale * factor, MIN_SCALE, MAX_SCALE);
    if (next === previous) return;
    D.x = pointX - (pointX - D.x) * (next / previous);
    D.y = pointY - (pointY - D.y) * (next / previous);
    D.scale = next;
    applyCamera();
    hideHint();
  }

  /* --------------------------------- Edges --------------------------------- */

  function rectPoint(rect, targetX, targetY) {
    const centerX = rect.x + rect.w / 2;
    const centerY = rect.y + rect.h / 2;
    const dx = targetX - centerX;
    const dy = targetY - centerY;
    if (dx === 0 && dy === 0) return { x: centerX, y: centerY, dirX: 1, dirY: 0 };
    const scaleX = dx === 0 ? Infinity : (rect.w / 2) / Math.abs(dx);
    const scaleY = dy === 0 ? Infinity : (rect.h / 2) / Math.abs(dy);
    const scale = Math.min(scaleX, scaleY);
    return {
      x: centerX + dx * scale,
      y: centerY + dy * scale,
      dirX: dx === 0 ? 0 : Math.sign(dx),
      dirY: dy === 0 ? 0 : Math.sign(dy)
    };
  }

  function curveBetween(fromName, toName) {
    const fromRect = nodeRect(fromName);
    const toRect = nodeRect(toName);
    if (!fromRect || !toRect) return null;
    const fromCenter = { x: fromRect.x + fromRect.w / 2, y: fromRect.y + fromRect.h / 2 };
    const toCenter = { x: toRect.x + toRect.w / 2, y: toRect.y + toRect.h / 2 };
    const start = rectPoint(fromRect, toCenter.x, toCenter.y);
    const end = rectPoint(toRect, fromCenter.x, fromCenter.y);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    let c1x;
    let c1y;
    let c2x;
    let c2y;

    if (Math.abs(dx) >= Math.abs(dy)) {
      c1x = start.x + dx * 0.48;
      c1y = start.y;
      c2x = end.x - dx * 0.48;
      c2y = end.y;
    } else {
      c1x = start.x;
      c1y = start.y + dy * 0.48;
      c2x = end.x;
      c2y = end.y - dy * 0.48;
    }

    const d = 'M ' + start.x + ' ' + start.y + ' C ' + c1x + ' ' + c1y + ', ' + c2x + ' ' + c2y + ', ' + end.x + ' ' + end.y;
    const midX = (start.x + 3 * c1x + 3 * c2x + end.x) / 8;
    const midY = (start.y + 3 * c1y + 3 * c2y + end.y) / 8;
    return {
      d: d,
      start: start,
      end: end,
      mid: { x: midX, y: midY },
      labelX: midX,
      labelY: midY - 7
    };
  }

  function selfCurve(table) {
    const rect = nodeRect(table);
    if (!rect) return null;
    const x = rect.x + rect.w;
    const y1 = rect.y + Math.min(rect.h * 0.34, 100);
    const y2 = rect.y + Math.max(y1 + 26, Math.min(rect.h * 0.7, rect.h - 18));
    const out = 58;
    const d = 'M ' + x + ' ' + y1 + ' C ' + (x + out) + ' ' + (y1 - 8) + ', ' + (x + out) + ' ' + (y2 + 8) + ', ' + x + ' ' + y2;
    return {
      d: d,
      start: { x: x, y: y1, dirX: 1, dirY: 0 },
      end: { x: x, y: y2, dirX: 1, dirY: 0 },
      mid: { x: x + out * 0.75, y: (y1 + y2) / 2 },
      labelX: x + out + 4,
      labelY: (y1 + y2) / 2 - 4
    };
  }

  function capMarkup(point, targetX, targetY, type) {
    const dx = targetX - point.x;
    const dy = targetY - point.y;
    const length = Math.hypot(dx, dy) || 1;
    const dirX = dx / length;
    const dirY = dy / length;
    const perpX = -dirY;
    const perpY = dirX;
    const base = { x: point.x + dirX * 13, y: point.y + dirY * 13 };
    const wing = 7;

    if (type === 'many') {
      const a = { x: point.x + perpX * wing, y: point.y + perpY * wing };
      const b = { x: point.x - perpX * wing, y: point.y - perpY * wing };
      return '<path d="M ' + base.x + ' ' + base.y + ' L ' + a.x + ' ' + a.y + ' M ' + base.x + ' ' + base.y + ' L ' + point.x + ' ' + point.y + ' M ' + base.x + ' ' + base.y + ' L ' + b.x + ' ' + b.y + '" />';
    }

    const c = { x: point.x + dirX * 10, y: point.y + dirY * 10 };
    return '<path d="M ' + (c.x + perpX * 6) + ' ' + (c.y + perpY * 6) + ' L ' + (c.x - perpX * 6) + ' ' + (c.y - perpY * 6) + '" />';
  }

  function drawEdges() {
    if (!refs.edges || !D.laidOut) return;
    edgeElements.clear();
    D.edgeAnchors.clear();
    const fragment = document.createDocumentFragment();

    A.DB.relationships.forEach((rel) => {
      const geometry = rel.from === rel.to ? selfCurve(rel.from) : curveBetween(rel.from, rel.to);
      if (!geometry) return;

      const inferred = rel.inferred ? ' is-inferred' : '';
      const group = svgEl('g', {
        class: 'edge' + inferred,
        'data-rel': rel.id
      });

      const line = svgEl('path', { class: 'edge-line', d: geometry.d });
      const hit = svgEl('path', { class: 'edge-hit', d: geometry.d });
      const caps = svgEl('g', { class: 'edge-caps' });
      const fromType = (rel.cardinality.indexOf('N') !== -1 || rel.cardinality.indexOf('M') !== -1) ? 'many' : 'one';
      const toType = rel.cardinality === 'N:M' ? 'many' : 'one';

      caps.innerHTML =
        capMarkup(geometry.start, geometry.start.x + geometry.start.dirX, geometry.start.y + geometry.start.dirY, fromType) +
        capMarkup(geometry.end, geometry.end.x + geometry.end.dirX, geometry.end.y + geometry.end.dirY, toType);

      const label = svgEl('text', {
        class: 'edge-label',
        x: geometry.labelX,
        y: geometry.labelY,
        'text-anchor': 'middle'
      });
      label.textContent = rel.cardinality + ' · ' + rel.fromColumns.join('+') + ' → ' + rel.toColumns.join('+') + (rel.inferred ? ' ?' : '');

      group.appendChild(line);
      group.appendChild(caps);
      group.appendChild(label);
      group.appendChild(hit);
      fragment.appendChild(group);

      edgeElements.set(rel.id, group);
      D.edgeAnchors.set(rel.id, geometry.mid);
    });

    refs.edges.textContent = '';
    refs.edges.appendChild(fragment);
    D.relationIds = A.DB.relationships.map((rel) => rel.id);
    updateHighlight();
  }

  function scheduleEdges() {
    if (edgeFrame) return;
    edgeFrame = window.requestAnimationFrame(() => {
      edgeFrame = 0;
      updateWorldSize();
      drawEdges();
      drawMinimap();
    });
  }

  /* ------------------------------- Highlight ------------------------------- */

  function updateHighlight() {
    const focusRel = D.hoverRel || D.lockedRel;
    const focusTable = !focusRel ? (D.hoverTable || D.selectedTable) : null;
    const highlightedRelations = new Set();
    const highlightedTables = new Set();

    if (focusRel && A.relById.has(focusRel)) {
      highlightedRelations.add(focusRel);
      const rel = A.relById.get(focusRel);
      highlightedTables.add(rel.from);
      highlightedTables.add(rel.to);
    } else if (focusTable) {
      (A.relsByTable.get(focusTable) || []).forEach((rel) => {
        highlightedRelations.add(rel.id);
        highlightedTables.add(rel.from);
        highlightedTables.add(rel.to);
      });
      highlightedTables.add(focusTable);
    }

    const hasFocus = highlightedRelations.size > 0 || Boolean(focusTable);

    edgeElements.forEach((node, id) => {
      const active = highlightedRelations.has(id);
      node.classList.toggle('is-active', active);
      node.classList.toggle('is-dim', hasFocus && !active);
      node.classList.toggle('is-locked', id === D.lockedRel);
    });

    nodeByTable.forEach((node, name) => {
      const linked = highlightedTables.has(name);
      node.classList.toggle('is-linked', hasFocus && linked);
      node.classList.toggle('is-dim', hasFocus && !linked);
      node.classList.toggle('is-selected', name === D.selectedTable);
    });
  }

  function setSelectedTable(name) {
    D.selectedTable = name || null;
    D.lockedRel = null;
    closePopover(false);
    updateHighlight();
  }

  function clearSelection() {
    D.selectedTable = null;
    D.hoverTable = null;
    D.hoverRel = null;
    D.lockedRel = null;
    closePopover(false);
    updateHighlight();
  }

  function auraNode(name) {
    const node = nodeFor(name);
    if (!node) return;
    node.classList.remove('is-aura');
    void node.offsetWidth;
    node.classList.add('is-aura');
    window.setTimeout(() => node.classList.remove('is-aura'), 2400);
  }

  /* -------------------------------- Popover -------------------------------- */

  function positionPopover() {
    if (!refs.popover || refs.popover.hidden || !D.popAnchor || !refs.canvas) return;
    const size = canvasSize();
    const width = refs.popover.offsetWidth || 330;
    const height = refs.popover.offsetHeight || 220;
    const anchorX = D.x + D.popAnchor.x * D.scale;
    const anchorY = D.y + D.popAnchor.y * D.scale;
    let left = anchorX + 20;
    let top = anchorY - height / 2;
    if (left + width > size.width - 12) left = anchorX - width - 20;
    left = clamp(left, 12, Math.max(12, size.width - width - 12));
    top = clamp(top, 76, Math.max(76, size.height - height - 12));
    refs.popover.style.left = left + 'px';
    refs.popover.style.top = top + 'px';
  }

  function openPopover(rel) {
    if (!refs.popover || !rel) return;
    D.popoverRel = rel.id;
    D.popAnchor = D.edgeAnchors.get(rel.id) || null;

    refs.popoverTitle.textContent = rel.fromColumns.join(', ') + ' → ' + rel.toColumns.join(', ');
    refs.popoverDescription.textContent = rel.label;
    const chips = [
      '<span>' + A.esc(rel.cardinality) + '</span>',
      '<span' + (rel.inferred ? ' class="inferred"' : '') + '>' + (rel.inferred ? 'Relación inferida' : 'FK declarada') + '</span>',
      '<span>' + A.esc(rel.from) + '</span>',
      '<span>' + A.esc(rel.to) + '</span>'
    ];
    if (rel.onUpdate) chips.push('<span>ON UPDATE ' + A.esc(rel.onUpdate) + '</span>');
    if (rel.onDelete) chips.push('<span>ON DELETE ' + A.esc(rel.onDelete) + '</span>');
    refs.popoverMeta.innerHTML = chips.join('');
    refs.popoverDictionary.textContent = 'Ver ficha de ' + rel.from;
    refs.popoverDictionary.dataset.table = rel.from;
    refs.popoverDictionary.dataset.relation = rel.id;
    refs.popover.hidden = false;
    positionPopover();
    setStatus('Relación · ' + rel.fromColumns.join(', ') + ' → ' + rel.toColumns.join(', '));
  }

  function closePopover(clearLock) {
    if (!refs.popover) return;
    const wasOpen = !refs.popover.hidden;
    refs.popover.hidden = true;
    D.popoverRel = null;
    D.popAnchor = null;
    if (clearLock !== false) {
      D.lockedRel = null;
      updateHighlight();
    }
    if (wasOpen) setStatus('Relación cerrada');
  }


  /* --------------------------- Focus & expansion --------------------------- */

  function setNodeCollapsed(name, collapsed, reflow) {
    const node = nodeFor(name);
    const button = collapseButtons.get(name);
    if (!node) return;
    const wasCollapsed = node.classList.contains('is-collapsed');
    if (wasCollapsed === collapsed) return;
    const position = D.positions.get(name);
    const oldHeight = nodeHeight(name);

    node.classList.toggle('is-collapsed', collapsed);
    if (button) button.setAttribute('aria-expanded', String(!collapsed));
    if (collapsed) D.expanded.delete(name);
    else D.expanded.add(name);

    if (reflow !== false && D.laidOut && position) {
      const newHeight = nodeHeight(name);
      const delta = newHeight - oldHeight;
      if (delta !== 0) {
        const laneId = LANE_BY_TABLE.get(name);
        const lane = LANES.find((item) => item.id === laneId);
        if (lane) {
          lane.order.forEach((other) => {
            if (other === name) return;
            const otherPosition = D.positions.get(other);
            if (!otherPosition || otherPosition.y <= position.y) return;
            setNodePosition(other, otherPosition.x, otherPosition.y + delta);
          });
        }
      }
    }

    if (D.laidOut) {
      updateWorldSize();
      scheduleEdges();
    }
  }

  function focusTable(name, options) {
    const opts = options || {};
    const table = A.tableByName.get(name);
    if (!table) return;
    ensureLayout();

    setNodeCollapsed(name, false, true);
    nextFrame(() => {
      focusNames([name], { maxScale: opts.maxScale || 0.96, padding: opts.padding || 168 });
      setSelectedTable(name);
      auraNode(name);
      if (opts.field) focusField(name, opts.field);
      A.updateHash('diagram', name);
      setStatus('Enfocado · ' + name);
      hideHint();
      A.live('Entidad ' + name + ' enfocada en el diagrama.');
    });
  }

  function focusField(name, columnName) {
    const rows = fieldRows.get(name);
    const node = nodeFor(name);
    if (!rows || !node || !columnName) return;
    const row = rows.get(columnName);
    if (!row) return;
    const body = A.$('.entity-body', node);
    if (body) {
      const bodyRect = body.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      body.scrollTop += rowRect.top - bodyRect.top - body.clientHeight / 2 + rowRect.height / 2;
    }
    row.classList.remove('is-flash');
    void row.offsetWidth;
    row.classList.add('is-flash');
    window.setTimeout(() => row.classList.remove('is-flash'), 1700);
  }

  function focusRelation(id, options) {
    const opts = options || {};
    const rel = A.relById.get(id);
    if (!rel) return;
    ensureLayout();
    setNodeCollapsed(rel.from, false, true);
    if (rel.to !== rel.from) setNodeCollapsed(rel.to, false, true);

    nextFrame(() => {
      D.selectedTable = null;
      D.hoverTable = null;
      D.hoverRel = null;
      D.lockedRel = rel.id;
      updateHighlight();
      const anchor = D.edgeAnchors.get(rel.id);
      if (anchor) {
        const size = canvasSize();
        const scale = clamp(opts.scale || 0.9, MIN_SCALE, MAX_SCALE);
        D.scale = scale;
        D.x = size.width / 2 - anchor.x * scale;
        D.y = size.height / 2 - anchor.y * scale;
        applyCamera();
      } else {
        focusNames([rel.from, rel.to], { maxScale: 0.86, padding: 160 });
      }
      auraNode(rel.from);
      auraNode(rel.to);
      openPopover(rel);
      A.updateHash('diagram', rel.id);
      hideHint();
      A.live('Relación ' + rel.from + ' a ' + rel.to + ' enfocada.');
    });
  }

  function ensureLayout() {
    if (D.laidOut || !D.built) return;
    if (D.expanded.size === 0) {
      A.coreTables.forEach((name) => D.expanded.add(name));
      D.expanded.forEach((name) => {
        const node = nodeFor(name);
        if (node) node.classList.remove('is-collapsed');
      });
    }
    autoLayoutPositions(false);
    layoutStarted = true;
  }

  function activate(options) {
    const opts = options || {};
    nextFrame(() => {
      nextFrame(() => {
        ensureLayout();
        if (opts.relation) {
          focusRelation(opts.relation);
        } else if (opts.table) {
          focusTable(opts.table, { field: opts.field });
        } else if (!D.initialCameraDone || opts.initial) {
          focusCore();
        } else {
          applyCamera();
          drawMinimap();
        }
      });
    });
  }

  /* -------------------------------- Minimap -------------------------------- */

  function drawMinimap() {
    if (!refs.minimap || !D.positions.size) return;
    const canvas = refs.minimap;
    const context = canvas.getContext('2d');
    if (!context) return;
    const width = canvas.width;
    const height = canvas.height;
    context.clearRect(0, 0, width, height);

    const names = Array.from(D.positions.keys());
    const bounds = boundsFor(names);
    if (!bounds) return;
    const padding = 12;
    const scale = Math.min((width - padding * 2) / bounds.w, (height - padding * 2) / bounds.h);
    const offsetX = (width - bounds.w * scale) / 2 - bounds.x * scale;
    const offsetY = (height - bounds.h * scale) / 2 - bounds.y * scale;
    D.miniMap = { scale: scale, offsetX: offsetX, offsetY: offsetY, bounds: bounds };

    context.save();
    context.lineWidth = 0.7;
    A.DB.relationships.forEach((rel) => {
      const from = D.positions.get(rel.from);
      const to = D.positions.get(rel.to);
      if (!from || !to) return;
      const fromRect = nodeRect(rel.from);
      const toRect = nodeRect(rel.to);
      if (!fromRect || !toRect) return;
      context.strokeStyle = rel.from === rel.to ? 'rgba(2,132,199,.16)' : 'rgba(2,132,199,.22)';
      context.beginPath();
      context.moveTo(offsetX + (from.x + fromRect.w / 2) * scale, offsetY + (from.y + fromRect.h / 2) * scale);
      context.lineTo(offsetX + (to.x + toRect.w / 2) * scale, offsetY + (to.y + toRect.h / 2) * scale);
      context.stroke();
    });
    context.restore();

    names.forEach((name) => {
      const rect = nodeRect(name);
      if (!rect) return;
      const domain = A.domainById.get(A.tableByName.get(name).domain);
      context.fillStyle = domain ? domain.color + '99' : 'rgba(2,132,199,.6)';
      context.strokeStyle = 'rgba(255,255,255,.9)';
      context.lineWidth = 0.7;
      const x = offsetX + rect.x * scale;
      const y = offsetY + rect.y * scale;
      const w = Math.max(2, rect.w * scale);
      const h = Math.max(1.5, rect.h * scale);
      context.fillRect(x, y, w, h);
      context.strokeRect(x, y, w, h);
    });

    const size = canvasSize();
    const viewX = ((-D.x / D.scale) - bounds.x) * scale + offsetX;
    const viewY = ((-D.y / D.scale) - bounds.y) * scale + offsetY;
    const viewW = (size.width / D.scale) * scale;
    const viewH = (size.height / D.scale) * scale;
    context.fillStyle = 'rgba(56,189,248,.1)';
    context.strokeStyle = 'rgba(2,132,199,.85)';
    context.lineWidth = 1.3;
    context.fillRect(viewX, viewY, viewW, viewH);
    context.strokeRect(viewX, viewY, viewW, viewH);

    if (refs.minimapHint) {
      refs.minimapHint.textContent = Math.round(D.scale * 100) + '% · clic para navegar';
    }
  }

  function navigateMinimap(event) {
    const canvas = refs.minimap;
    if (!canvas || !D.miniMap) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    const map = D.miniMap;
    const worldX = (x - map.offsetX) / map.scale + map.bounds.x;
    const worldY = (y - map.offsetY) / map.scale + map.bounds.y;
    const size = canvasSize();
    D.x = size.width / 2 - worldX * D.scale;
    D.y = size.height / 2 - worldY * D.scale;
    applyCamera();
    hideHint();
  }

  /* ----------------------------- Diagram search ---------------------------- */

  function searchHaystack(table) {
    return A.normalize([table.name, table.friendly, table.description, table.domainLabel, (table.tags || []).join(' ')].join(' '));
  }

  function columnHaystack(column) {
    return A.normalize([column.name, column.type, column.kindLabel, column.meaning, column.sample, (column.enumValues || []).join(' ')].join(' '));
  }

  function normalizeQuery(value) {
    return A.normalize(value);
  }

  function renderSearchResults(query) {
    if (!refs.entityResults) return;
    const q = normalizeQuery(query);
    if (!q) {
      closeSearchResults();
      return;
    }

    const tableResults = [];
    const fieldResults = [];

    A.DB.tables.forEach((table) => {
      const tableMatch = searchHaystack(table).includes(q);
      if (tableMatch) tableResults.push(table);
      table.columns.forEach((column) => {
        if (columnHaystack(column).includes(q)) fieldResults.push({ table: table, column: column });
      });
    });

    tableResults.sort((a, b) => {
      const aStart = A.normalize(a.name).startsWith(q) ? 0 : 1;
      const bStart = A.normalize(b.name).startsWith(q) ? 0 : 1;
      return aStart - bStart || b.rowCount - a.rowCount;
    });
    fieldResults.sort((a, b) => {
      const aStart = A.normalize(a.column.name).startsWith(q) ? 0 : 1;
      const bStart = A.normalize(b.column.name).startsWith(q) ? 0 : 1;
      return aStart - bStart || a.column.name.localeCompare(b.column.name);
    });

    let html = '';
    if (tableResults.length) {
      html += '<div class="result-group-label">Tablas</div>';
      html += tableResults.slice(0, 6).map((table) => {
        const domain = A.domainById.get(table.domain) || {};
        return '<button class="search-result" type="button" role="option" data-table="' + A.esc(table.name) + '">' +
          '<span class="result-icon ' + A.domainClass(table.domain) + '" aria-hidden="true">' + A.esc(table.icon) + '</span>' +
          '<span class="result-copy"><span class="result-title">' + A.highlight(table.name, query) + '</span><span class="result-sub">' + A.highlight(table.friendly, query) + '</span></span>' +
          '<span class="result-key">' + A.esc(domain.short || table.domain) + '</span>' +
          '</button>';
      }).join('');
    }
    if (fieldResults.length) {
      html += '<div class="result-group-label">Campos</div>';
      html += fieldResults.slice(0, 18).map((item) => {
        const key = item.column.isPk ? 'PK' : item.column.isFk ? 'FK' : '';
        return '<button class="search-result" type="button" role="option" data-table="' + A.esc(item.table.name) + '" data-col="' + A.esc(item.column.name) + '">' +
          '<span class="result-icon ' + A.domainClass(item.table.domain) + '" aria-hidden="true">' + A.esc(item.column.kindEmoji || '·') + '</span>' +
          '<span class="result-copy"><span class="result-title">' + A.highlight(item.column.name, query) + '</span><span class="result-sub">' + A.esc(item.table.name) + ' · ' + A.highlight(item.column.type, query) + '</span></span>' +
          (key ? '<span class="result-key">' + key + '</span>' : '') +
          '</button>';
      }).join('');
    }

    if (!html) {
      html = '<div class="result-empty"><strong>Sin coincidencias</strong>Prueba con otra tabla, un campo o un concepto como “pago”, “envío” o “usuario”.</div>';
    }

    refs.entityResults.innerHTML = html;
    refs.entityResults.hidden = false;
    D.searchActive = -1;
  }

  function closeSearchResults() {
    if (!refs.entityResults) return;
    refs.entityResults.hidden = true;
    refs.entityResults.innerHTML = '';
    D.searchActive = -1;
  }

  function moveSearchActive(delta) {
    const items = A.$$('.search-result', refs.entityResults);
    if (!items.length) return;
    D.searchActive = (D.searchActive + delta + items.length) % items.length;
    items.forEach((item, index) => item.classList.toggle('is-active', index === D.searchActive));
    items[D.searchActive].scrollIntoView({ block: 'nearest' });
  }

  function chooseSearchResult(button) {
    if (!button) return;
    const table = button.dataset.table;
    const column = button.dataset.col;
    closeSearchResults();
    if (refs.entitySearch) {
      refs.entitySearch.value = column ? table + '.' + column : table;
    }
    focusTable(table, { field: column });
  }


  /* ------------------------------ Interactions ----------------------------- */

  function pointerInWorld(event) {
    const size = canvasSize();
    const rect = refs.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - D.x) / D.scale,
      y: (event.clientY - rect.top - D.y) / D.scale,
      clientX: event.clientX,
      clientY: event.clientY,
      size: size
    };
  }

  function startNodeDrag(event, node) {
    if (event.button !== 0) return;
    if (event.target.closest('button, a, input')) return;
    const name = node.dataset.table;
    const position = D.positions.get(name);
    if (!position) return;

    event.preventDefault();
    ensureLayout();

    D.drag = {
      name: name,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: position.x,
      originY: position.y,
      moved: false
    };

    node.classList.add('is-dragging');
    if (refs.canvas) refs.canvas.classList.add('is-grabbing');
    hideHint();
    setStatus('Moviendo · ' + name);
    try { node.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
  }

  function moveNodeDrag(event) {
    const drag = D.drag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = (event.clientX - drag.startX) / D.scale;
    const dy = (event.clientY - drag.startY) / D.scale;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 3) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    event.preventDefault();
    setNodePosition(drag.name, drag.originX + dx, drag.originY + dy);
    scheduleEdges();
  }

  function endNodeDrag(event) {
    const drag = D.drag;
    if (!drag) return;
    if (event && event.pointerId !== drag.pointerId) return;
    const node = nodeFor(drag.name);
    if (node) {
      node.classList.remove('is-dragging');
      try { node.releasePointerCapture(drag.pointerId); } catch (error) { /* ignore */ }
    }
    if (refs.canvas) refs.canvas.classList.remove('is-grabbing');
    if (drag.moved) {
      D.lastDragAt = Date.now();
      setStatus('Posición guardada · ' + drag.name);
      drawMinimap();
    }
    D.drag = null;
  }

  function startPan(event) {
    if (event.button !== 0) return;
    if (event.target.closest('.entity, .zoom-controls, .diagram-topbar, .tables-drawer, .canvas-legend, .minimap, .canvas-hint, .relation-popover, .diagram-status, button, input, a')) return;

    event.preventDefault();
    D.pan = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: D.x,
      originY: D.y,
      moved: false
    };
    if (refs.canvas) refs.canvas.classList.add('is-grabbing');
    hideHint();
  }

  function movePan(event) {
    const pan = D.pan;
    if (!pan || event.pointerId !== pan.pointerId) return;
    const dx = event.clientX - pan.startX;
    const dy = event.clientY - pan.startY;
    if (!pan.moved && Math.hypot(dx, dy) > 2) pan.moved = true;
    if (!pan.moved) return;
    event.preventDefault();
    D.x = pan.originX + dx;
    D.y = pan.originY + dy;
    applyCamera();
  }

  function endPan(event) {
    const pan = D.pan;
    if (!pan) return;
    if (event && event.pointerId !== pan.pointerId) return;
    if (refs.canvas) refs.canvas.classList.remove('is-grabbing');
    if (pan.moved) setStatus('Lienzo desplazado');
    D.pan = null;
  }

  function hoverEntity(name) {
    if (D.drag || D.pan) return;
    D.hoverTable = name;
    D.hoverRel = null;
    updateHighlight();
  }

  function leaveEntity(name) {
    if (D.hoverTable === name) {
      D.hoverTable = null;
      updateHighlight();
    }
  }

  function selectEntity(name) {
    if (Date.now() - (D.lastDragAt || 0) < 260) return;
    setSelectedTable(name);
    A.updateHash('diagram', name);
    setStatus('Entidad seleccionada · ' + name + ' · ' + (A.relsByTable.get(name) || []).length + ' relaciones');
  }

  function handleEdgeHover(event) {
    const group = event.target.closest('.edge');
    if (!group || D.drag || D.pan) return;
    D.hoverRel = group.dataset.rel;
    D.hoverTable = null;
    updateHighlight();
    const rel = A.relById.get(D.hoverRel);
    if (rel) setStatus('Relación · ' + rel.from + ' → ' + rel.to);
  }

  function handleEdgeLeave(event) {
    const group = event.target.closest('.edge');
    if (!group) return;
    if (D.hoverRel === group.dataset.rel) {
      D.hoverRel = null;
      updateHighlight();
    }
  }

  function handleEdgeClick(event) {
    const group = event.target.closest('.edge');
    if (!group) return;
    event.stopPropagation();
    const rel = A.relById.get(group.dataset.rel);
    if (!rel) return;
    D.lockedRel = rel.id;
    D.selectedTable = null;
    D.hoverTable = null;
    D.hoverRel = null;
    updateHighlight();
    openPopover(rel);
    auraNode(rel.from);
    auraNode(rel.to);
  }

  function focusEntityFromSearch(table, column) {
    focusTable(table, { field: column });
  }

  /* --------------------------------- Bindings ------------------------------- */

  function bind() {
    if (refs.nodeLayer) {
      refs.nodeLayer.addEventListener('pointerdown', (event) => {
        const node = event.target.closest('.entity');
        if (!node) return;
        const collapseBtn = event.target.closest('.collapse-btn');
        if (collapseBtn) return;
        const dictBtn = event.target.closest('[data-act="dict"]');
        if (dictBtn) return;
        startNodeDrag(event, node);
      });

      refs.nodeLayer.addEventListener('click', (event) => {
        const node = event.target.closest('.entity');
        if (!node) return;
        const table = node.dataset.table;

        const collapseBtn = event.target.closest('.collapse-btn');
        if (collapseBtn) {
          event.stopPropagation();
          const collapsed = !node.classList.contains('is-collapsed');
          setNodeCollapsed(table, collapsed, true);
          setStatus((collapsed ? 'Contraída' : 'Expandida') + ' · ' + table);
          return;
        }

        const dictBtn = event.target.closest('[data-act="dict"]');
        if (dictBtn) {
          event.stopPropagation();
          const field = event.target.closest('.field-row');
          A.openDictionary(table, field ? { field: field.dataset.col } : undefined);
          return;
        }

        if (Date.now() - (D.lastDragAt || 0) < 260) return;
        const fieldRow = event.target.closest('.field-row');
        if (fieldRow) {
          focusField(table, fieldRow.dataset.col);
          if (fieldRow.dataset.fkTable) {
            hoverEntity(fieldRow.dataset.fkTable);
            setStatus('FK · ' + table + '.' + fieldRow.dataset.col + ' → ' + fieldRow.dataset.fkTable + '.' + fieldRow.dataset.fkCol);
            return;
          }
        }
        selectEntity(table);
      });

      refs.nodeLayer.addEventListener('pointerover', (event) => {
        const node = event.target.closest('.entity');
        if (!node) return;
        if (node.contains(event.relatedTarget)) return;
        hoverEntity(node.dataset.table);
      });

      refs.nodeLayer.addEventListener('pointerout', (event) => {
        const node = event.target.closest('.entity');
        if (!node) return;
        if (node.contains(event.relatedTarget)) return;
        leaveEntity(node.dataset.table);
      });
    }

    if (refs.entitySearch) {
      refs.entitySearch.addEventListener('input', () => {
        renderSearchResults(refs.entitySearch.value);
      });
      refs.entitySearch.addEventListener('focus', () => {
        if (refs.entitySearch.value.trim()) renderSearchResults(refs.entitySearch.value);
      });
      refs.entitySearch.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          moveSearchActive(1);
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          moveSearchActive(-1);
        } else if (event.key === 'Enter') {
          const items = A.$$('.search-result', refs.entityResults);
          if (items.length) {
            event.preventDefault();
            chooseSearchResult(items[Math.max(0, D.searchActive)] || items[0]);
          }
        } else if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          closeSearchResults();
        }
      });
    }

    if (refs.entityResults) {
      refs.entityResults.addEventListener('click', (event) => {
        const button = event.target.closest('.search-result');
        if (button) {
          event.preventDefault();
          chooseSearchResult(button);
        }
      });
    }

    document.addEventListener('pointerdown', (event) => {
      if (!refs.entitySearchWrap || refs.entitySearchWrap.contains(event.target)) return;
      closeSearchResults();
    });

    if (refs.canvas) {
      refs.canvas.addEventListener('pointerdown', startPan);
      refs.canvas.addEventListener('pointerdown', (event) => {
        if (!refs.popover || refs.popover.hidden) return;
        if (refs.popover.contains(event.target)) return;
        if (event.target.closest('.edge')) return;
        closePopover(true);
      });
      refs.canvas.addEventListener('wheel', (event) => {
        event.preventDefault();
        const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
        zoomAt(factor, event.clientX, event.clientY);
      }, { passive: false });
    }

    document.addEventListener('pointermove', (event) => {
      if (D.drag) moveNodeDrag(event);
      else if (D.pan) movePan(event);
    });
    document.addEventListener('pointerup', (event) => {
      if (D.drag) endNodeDrag(event);
      if (D.pan) endPan(event);
    });
    document.addEventListener('pointercancel', () => {
      endNodeDrag();
      endPan();
    });

    if (refs.edges) {
      refs.edges.addEventListener('pointerover', handleEdgeHover);
      refs.edges.addEventListener('pointerout', handleEdgeLeave);
      refs.edges.addEventListener('click', handleEdgeClick);
    }

    if (refs.zoomIn) refs.zoomIn.addEventListener('click', () => zoomAt(1.18));
    if (refs.zoomOut) refs.zoomOut.addEventListener('click', () => zoomAt(1 / 1.18));
    if (refs.fitView) {
      refs.fitView.addEventListener('click', () => {
        ensureLayout();
        fitView();
      });
    }
    if (refs.autoLayout) {
      refs.autoLayout.addEventListener('click', () => {
        ensureLayout();
        autoLayoutPositions(true);
        window.setTimeout(() => fitView(), 380);
        setStatus('Auto-organizado por áreas de negocio');
        A.toast('Tablas ordenadas por área de negocio', '🧭');
      });
    }
    if (refs.expandAll) {
      refs.expandAll.addEventListener('click', () => {
        ensureLayout();
        A.tableByName.forEach((table) => setNodeCollapsed(table.name, false, false));
        reflowAllLanes();
        setStatus('Todos los campos visibles · ' + D.expanded.size + ' tablas expandidas');
        A.toast('Campos expandidos en todas las tablas', '➕');
      });
    }
    if (refs.collapseAll) {
      refs.collapseAll.addEventListener('click', () => {
        ensureLayout();
        A.tableByName.forEach((table) => setNodeCollapsed(table.name, true, false));
        reflowAllLanes();
        setStatus('Vista compacta · solo cabeceras');
        A.toast('Tablas contraídas', '➖');
      });
    }

    if (refs.legendToggle && refs.legend) {
      refs.legendToggle.addEventListener('click', () => {
        const collapsed = refs.legend.classList.toggle('is-collapsed');
        refs.legendToggle.textContent = collapsed ? '+' : '−';
        refs.legendToggle.setAttribute('aria-expanded', String(!collapsed));
      });
    }

    if (refs.drawerToggle && refs.drawer) {
      refs.drawerToggle.addEventListener('click', () => {
        const open = refs.drawer.hidden;
        refs.drawer.hidden = !open;
        refs.drawerToggle.setAttribute('aria-expanded', String(open));
        if (open) setStatus('Listado de entidades abierto');
      });
    }
    if (refs.drawerClose && refs.drawer) {
      refs.drawerClose.addEventListener('click', () => {
        refs.drawer.hidden = true;
        if (refs.drawerToggle) refs.drawerToggle.setAttribute('aria-expanded', 'false');
      });
    }
    if (refs.drawerList) {
      refs.drawerList.addEventListener('click', (event) => {
        const button = event.target.closest('.drawer-link');
        if (!button) return;
        if (refs.drawer) refs.drawer.hidden = true;
        if (refs.drawerToggle) refs.drawerToggle.setAttribute('aria-expanded', 'false');
        focusTable(button.dataset.table);
      });
    }

    if (refs.minimap) {
      refs.minimap.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        navigateMinimap(event);
      });
      refs.minimap.addEventListener('pointermove', (event) => {
        if (event.buttons === 1) navigateMinimap(event);
      });
    }

    if (refs.popoverClose) refs.popoverClose.addEventListener('click', () => closePopover(true));
    if (refs.popoverDictionary) {
      refs.popoverDictionary.addEventListener('click', () => {
        const table = refs.popoverDictionary.dataset.table;
        const relation = refs.popoverDictionary.dataset.relation;
        closePopover(true);
        if (table) A.openDictionary(table, relation ? { relation: relation } : undefined);
      });
    }

    window.addEventListener('resize', () => {
      if (!D.laidOut) return;
      applyCamera();
      drawMinimap();
      positionPopover();
    });
  }

  /* ---------------------------------- API ---------------------------------- */

  function escape() {
    if (refs.entityResults && !refs.entityResults.hidden) {
      closeSearchResults();
      if (refs.entitySearch) refs.entitySearch.blur();
      return true;
    }
    if (refs.drawer && !refs.drawer.hidden) {
      refs.drawer.hidden = true;
      if (refs.drawerToggle) refs.drawerToggle.setAttribute('aria-expanded', 'false');
      return true;
    }
    if (refs.popover && !refs.popover.hidden) {
      closePopover(true);
      return true;
    }
    if (D.selectedTable || D.lockedRel) {
      clearSelection();
      A.updateHash('diagram');
      return true;
    }
    return false;
  }

  A.diagram = {
    init: init,
    activate: activate,
    focusTable: focusTable,
    focusRelation: focusRelation,
    escape: escape,
    clearSelection: clearSelection,
    fitView: fitView,
    autoLayout: () => {
      ensureLayout();
      autoLayoutPositions(true);
    },
    refresh: () => {
      updateWorldSize();
      drawLaneLabels();
      drawEdges();
      drawMinimap();
      applyCamera();
    }
  };
})();
