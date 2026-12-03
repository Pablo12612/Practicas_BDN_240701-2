/* ==========================================================================
   AeroSchema · vista de diccionario
   ========================================================================== */
(function () {
  'use strict';

  const A = window.Aero;
  const DB = A.DB;
  const tableByName = A.tableByName;
  const domainById = A.domainById;
  const relsByTable = A.relsByTable;
  const state = A.state;

  const refs = {
    indexGroups: A.$('#index-groups'),
    indexTotal: A.$('#index-total'),
    domainFilters: A.$('#domain-filters'),
    search: A.$('#dict-search'),
    clear: A.$('#dict-clear'),
    resultCount: A.$('#dict-result-count'),
    tableList: A.$('#table-list'),
    empty: A.$('#dict-empty'),
    emptyReset: A.$('#empty-reset'),
    tableCards: A.$('#table-list'),
    toolbar: A.$('#dictionary-toolbar')
  };

  const cards = new Map();
  const cardToggles = new Map();
  const columnRows = new Map();
  const relationItems = new Map();
  const indexLinks = new Map();
  const indexGroups = new Map();
  let activeTable = null;
  let searchTimer = null;
  let observer = null;

  function tableSearchText(table) {
    return A.normalize([
      table.name,
      table.friendly,
      table.description,
      table.domainLabel,
      table.domainShort,
      (table.tags || []).join(' '),
      table.notice || '',
      table.primaryKey ? table.primaryKey.join(' ') : ''
    ].join(' '));
  }

  function columnSearchText(column) {
    return A.normalize([
      column.name,
      column.type,
      column.baseType || '',
      column.kindLabel || '',
      column.meaning || '',
      column.default == null ? '' : column.default,
      column.sample == null ? '' : column.sample,
      (column.enumValues || []).join(' '),
      (column.checks || []).join(' '),
      column.fkTarget ? column.fkTarget.table + ' ' + column.fkTarget.column : ''
    ].join(' '));
  }

  function inDomain(table) {
    return !state.dict.domain || table.domain === state.dict.domain;
  }

  function matchesTable(table, query) {
    return !query || tableSearchText(table).includes(query);
  }

  function matchesColumn(column, query) {
    return !query || columnSearchText(column).includes(query);
  }

  /* ------------------------------- Rendering ------------------------------- */

  function renderDomainFilters() {
    if (!refs.domainFilters) return;
    const counts = new Map(DB.domains.map((domain) => [domain.id, 0]));
    DB.tables.forEach((table) => counts.set(table.domain, (counts.get(table.domain) || 0) + 1));

    const all = '<button class="filter-chip is-active" type="button" data-domain="" aria-pressed="true">' +
      '<span class="filter-dot" style="--domain:#0284c7" aria-hidden="true"></span>Todas' +
      '<span class="filter-count">' + DB.tables.length + '</span></button>';

    refs.domainFilters.innerHTML = all + DB.domains.map((domain) =>
      '<button class="filter-chip" type="button" data-domain="' + A.esc(domain.id) + '" aria-pressed="false">' +
      '<span class="filter-dot" style="--domain:' + A.esc(domain.color) + '" aria-hidden="true"></span>' +
      A.esc(domain.short) +
      '<span class="filter-count">' + (counts.get(domain.id) || 0) + '</span></button>'
    ).join('');

    refs.domainFilters.addEventListener('click', (event) => {
      const chip = event.target.closest('.filter-chip');
      if (!chip) return;
      state.dict.domain = chip.dataset.domain || null;
      applyFilters();
    });
  }

  function renderIndex() {
    if (!refs.indexGroups) return;
    refs.indexGroups.innerHTML = DB.domains.map((domain) => {
      const tables = DB.tables.filter((table) => table.domain === domain.id);
      if (!tables.length) return '';
      const groupId = 'index-group-' + domain.id;
      const links = tables.map((table) =>
        '<button class="index-link" type="button" data-table="' + A.esc(table.name) + '" title="' + A.esc(table.name + ' · ' + table.friendly) + '">' +
        '<span class="index-dot" aria-hidden="true"></span>' +
        '<span class="index-link-name">' + A.esc(table.name) + '</span>' +
        '<span class="index-link-count">' + A.fmt(table.rowCount) + '</span>' +
        '</button>'
      ).join('');

      return '<div class="index-group ' + A.domainClass(domain.id) + '" data-index-domain="' + A.esc(domain.id) + '">' +
        '<button class="index-group-head" type="button" aria-expanded="true" aria-controls="' + groupId + '">' +
        '<span class="index-group-icon" aria-hidden="true">' + A.esc(domain.icon) + '</span>' +
        '<span>' + A.esc(domain.short) + '</span>' +
        '<span class="index-group-count">' + tables.length + '</span>' +
        '</button>' +
        '<div class="index-links" id="' + groupId + '">' + links + '</div>' +
        '</div>';
    }).join('');

    A.$$('.index-link', refs.indexGroups).forEach((link) => {
      indexLinks.set(link.dataset.table, link);
    });

    A.$$('.index-group', refs.indexGroups).forEach((group) => {
      const domain = group.dataset.indexDomain;
      indexGroups.set(domain, group);
      const head = A.$('.index-group-head', group);
      const links = A.$('.index-links', group);
      head.addEventListener('click', () => {
        const isOpen = head.getAttribute('aria-expanded') === 'true';
        head.setAttribute('aria-expanded', String(!isOpen));
        links.hidden = isOpen;
      });
    });

    refs.indexGroups.addEventListener('click', (event) => {
      const link = event.target.closest('.index-link');
      if (!link) return;
      openTable(link.dataset.table);
    });
  }

  function flagsMarkup(column, table) {
    const flags = [];
    if (column.isPk) {
      flags.push('<span class="tag tag-pk" title="Llave primaria' + (column.compositePk ? ' compuesta' : '') + '">PK</span>');
    }
    if (column.isFk) {
      const target = column.fkTarget ? column.fkTarget.table + '.' + column.fkTarget.column : '';
      flags.push('<span class="tag tag-fk" title="' + A.esc('Llave foránea' + (target ? ' → ' + target : '')) + '">FK</span>');
    }
    if (column.isUnique) flags.push('<span class="tag tag-uq" title="Valor único">UQ</span>');
    if (column.autoIncrement) flags.push('<span class="tag tag-ai" title="Auto-incremental">AI</span>');
    if (column.default != null && column.default !== '') {
      flags.push('<span class="tag tag-def" title="' + A.esc('Valor por defecto: ' + column.default) + '">DEF</span>');
    }
    if (column.required) {
      flags.push('<span class="tag tag-nn" title="Obligatorio (NOT NULL)">NN</span>');
    } else {
      flags.push('<span class="tag tag-null" title="Admite NULL">NULL</span>');
    }
    if (column.checks && column.checks.length) {
      flags.push('<span class="tag tag-def" title="' + A.esc('Restricción: ' + column.checks.join(' · ')) + '">CHK</span>');
    }
    return '<div class="field-flags">' + flags.join('') + '</div>';
  }

  function fieldKeyTags(column) {
    const tags = [];
    if (column.isPk) tags.push('<span class="tag tag-pk">PK</span>');
    if (column.isFk) tags.push('<span class="tag tag-fk">FK</span>');
    if (column.isUnique) tags.push('<span class="tag tag-uq">UQ</span>');
    return tags.join('');
  }

  function columnMarkup(table, column, query) {
    const kind = A.kindClass(column.kind);
    const typeExtra = [];
    if (column.kindLabel) typeExtra.push(A.esc(column.kindLabel));
    if (column.enumValues && column.enumValues.length) {
      const values = column.enumValues.slice(0, 5).join(' · ');
      const more = column.enumValues.length > 5 ? ' +' + (column.enumValues.length - 5) : '';
      typeExtra.push(A.esc(values + more));
    }
    if (column.compositePk) typeExtra.push('Parte de PK compuesta');

    let sample = '';
    if (column.sample != null && column.sample !== '') {
      sample = '<span class="column-sample"><b>Ej.</b><code>' + A.esc(column.sample) + '</code></span>';
    }

    let checks = '';
    if (column.checks && column.checks.length) {
      checks = '<span class="column-check"><span aria-hidden="true">✓</span><code>' + A.esc(column.checks.join(' · ')) + '</code></span>';
    }

    const fkTarget = column.fkTarget ? A.esc(column.fkTarget.table + '.' + column.fkTarget.column) : '';
    const fullTitle = column.name + ' · ' + column.type + ' · ' + column.meaning;

    return '<div class="column-row" data-col="' + A.esc(column.name) + '" title="' + A.esc(fullTitle) + '">' +
      '<div class="column-field">' +
      '<div class="field-title-line">' +
      '<span class="field-name">' + A.highlight(column.name, query) + '</span>' +
      '<span class="field-key-tags">' + fieldKeyTags(column) + '</span>' +
      '<button class="field-diagram-btn" type="button" data-action="focus-field" data-table="' + A.esc(table.name) + '" data-col="' + A.esc(column.name) + '" aria-label="' + A.esc('Ver ' + column.name + ' en el diagrama') + '" title="Ver este campo en el diagrama">' +
      '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M7 13 13 7M8 7h5v5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><rect x="3" y="3" width="14" height="14" rx="3" stroke="currentColor" stroke-width="1.4" opacity=".45"/></svg>' +
      '</button>' +
      '</div>' +
      '<div class="field-flags-wrap">' + flagsMarkup(column, table) + '</div>' +
      '</div>' +
      '<div class="column-type">' +
      '<span class="type-pill ' + kind + '" title="' + A.esc(column.type) + '"><span class="type-emoji" aria-hidden="true">' + A.esc(column.kindEmoji || '·') + '</span>' + A.esc(column.type) + '</span>' +
      (typeExtra.length ? '<div class="type-extra">' + typeExtra.join(' · ') + '</div>' : '') +
      '</div>' +
      '<div class="column-meaning">' +
      '<p>' + A.highlight(column.meaning, query) + '</p>' +
      sample + checks +
      '</div>' +
      '</div>';
  }

  function relationMarkup(table) {
    const relations = (relsByTable.get(table.name) || []).slice().sort((a, b) => {
      const aOut = a.from === table.name ? 0 : 1;
      const bOut = b.from === table.name ? 0 : 1;
      return aOut - bOut || a.id.localeCompare(b.id);
    });

    if (!relations.length) {
      return '<div class="relations-block"><div class="relations-head"><h3>Relaciones</h3><span class="relations-count">0</span></div>' +
        '<div class="empty-note">Esta tabla no participa en relaciones declaradas del esquema.</div></div>';
    }

    const items = relations.map((rel) => {
      const incoming = rel.to === table.name && rel.from !== table.name;
      const self = rel.from === rel.to;
      const icon = self ? '↻' : incoming ? '←' : '→';
      const path = '<span class="rel-arrow">' + icon + '</span> ' + A.esc(rel.from) + '.' + A.esc(rel.fromColumns.join('+')) +
        ' <span class="rel-arrow">→</span> ' + A.esc(rel.to) + '.' + A.esc(rel.toColumns.join('+'));
      return '<button class="relation-item" type="button" data-relation="' + A.esc(rel.id) + '" title="' + A.esc(rel.label) + '">' +
        '<span class="relation-icon' + (incoming ? ' incoming' : '') + '" aria-hidden="true">' + icon + '</span>' +
        '<span class="relation-copy"><span class="relation-path">' + path + '</span><span class="relation-text">' + A.highlight(rel.label, state.dict.query) + '</span></span>' +
        '<span class="relation-card">' + A.esc(rel.cardinality) + (rel.inferred ? ' · inferida' : '') + '</span>' +
        '<span class="relation-go">Ver en diagrama</span>' +
        '</button>';
    }).join('');

    return '<div class="relations-block">' +
      '<div class="relations-head"><h3>Relaciones</h3><span class="relations-count">' + relations.length + '</span><span class="relations-hint">clic para abrir el diagrama</span></div>' +
      '<div class="relation-list">' + items + '</div></div>';
  }

  function m2mMarkup(table) {
    const related = DB.manyToMany.filter((item) => item.via === table.name || item.left === table.name || item.right === table.name);
    if (!related.length) return '';
    return related.map((item) =>
      '<div class="m2m-card">' +
      '<span class="m2m-icon" aria-hidden="true">🔗</span>' +
      '<div><h4>' + A.esc(item.label) + '</h4>' +
      '<p>' + A.esc(item.detail) + ' <code>' + A.esc(item.via) + '</code></p></div>' +
      '</div>'
    ).join('');
  }

  function tableTags(table) {
    const tags = [];
    (table.tags || []).forEach((tag) => {
      if (!tags.includes(tag)) tags.push(tag);
    });
    if (table.isJunction && !tags.includes('N:M')) tags.unshift('N:M');
    if (table.empty) tags.push('Sin datos');
    if (table.notice) tags.push('Revisar');
    return tags.map((tag) => {
      const cls = tag === 'Sin datos' ? ' empty' : tag === 'Revisar' ? ' warn' : '';
      return '<span class="card-tag' + cls + '">' + A.esc(tag) + '</span>';
    }).join('');
  }

  function tableMarkup(table) {
    const domain = domainById.get(table.domain) || { short: table.domain, label: table.domain };
    const isOpen = state.dict.open.has(table.name);
    const rowPill = '<span class="count-pill' + (table.empty ? ' zero' : '') + '" title="' + A.esc(A.countLabel(table.rowCount)) + '">' +
      '<span>' + A.fmt(table.rowCount) + '</span><small>filas</small></span>';

    const notice = table.notice
      ? '<div class="notice-banner"><span class="notice-icon" aria-hidden="true">⚠️</span><span>' + A.esc(table.notice) + '</span></div>'
      : '';

    const emptyNote = table.empty
      ? '<div class="empty-note"><span aria-hidden="true">○</span> La tabla existe en el esquema, pero no contiene filas en este respaldo.</div>'
      : '';

    const checkCount = (table.checks || []).length;
    const pkText = (table.primaryKey || []).length ? table.primaryKey.join(', ') : 'Sin PK';

    return '<article class="table-card glass ' + A.domainClass(table.domain) + (isOpen ? ' is-open' : '') + '" id="card-' + A.esc(table.name) + '" data-table="' + A.esc(table.name) + '">' +
      '<div class="card-head">' +
      '<button class="card-toggle" type="button" aria-expanded="' + String(isOpen) + '" aria-controls="body-' + A.esc(table.name) + '">' +
      '<span class="table-icon" aria-hidden="true">' + A.esc(table.icon) + '</span>' +
      '<span class="card-title-wrap">' +
      '<span class="card-title-line">' +
      '<span class="table-name">' + A.highlight(table.name, state.dict.query) + '</span>' +
      '<span class="domain-chip">' + A.esc(domain.short) + '</span>' +
      tableTags(table) +
      '</span>' +
      '<span class="card-subtitle">' + A.highlight(table.friendly, state.dict.query) + '</span>' +
      '</span>' +
      '<span class="card-metrics">' + rowPill +
      '<span class="card-metric"><strong>' + table.columnCount + '</strong>columnas</span>' +
      '<span class="card-metric"><strong>' + table.relationCount + '</strong>relaciones</span>' +
      '</span>' +
      '<span class="chevron" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none"><path d="m5 8 5 5 5-5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
      '</button>' +
      '<div class="card-actions">' +
      '<button class="card-diagram-btn" type="button" data-action="to-diagram" data-table="' + A.esc(table.name) + '" title="' + A.esc('Ver ' + table.name + ' en el diagrama') + '">' +
      '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="5" r="2.2" stroke="currentColor" stroke-width="1.5"/><circle cx="5" cy="15" r="2.2" stroke="currentColor" stroke-width="1.5"/><circle cx="15" cy="15" r="2.2" stroke="currentColor" stroke-width="1.5"/><path d="M9 7 6 13M11 7l3 6M7 15h6" stroke="currentColor" stroke-width="1.3"/></svg>' +
      '<span>Diagrama</span></button>' +
      '</div>' +
      '</div>' +
      '<div class="card-collapse" id="body-' + A.esc(table.name) + '"><div class="card-collapse-inner"><div class="card-body">' +
      notice +
      '<div class="card-overview">' +
      '<div><p class="table-description">' + A.highlight(table.description, state.dict.query) + '</p>' +
      '<div class="card-tags">' +
      (table.isJunction ? '<span class="card-tag">Entidad asociativa</span>' : '') +
      (table.autoIncrement ? '<span class="card-tag">Auto-incremental</span>' : '') +
      (checkCount ? '<span class="card-tag">' + checkCount + ' CHECK</span>' : '') +
      (table.incomingCount ? '<span class="card-tag">' + table.incomingCount + ' entradas</span>' : '') +
      (table.outgoingCount ? '<span class="card-tag">' + table.outgoingCount + ' salidas</span>' : '') +
      '</div>' +
      emptyNote +
      '</div>' +
      '<div class="overview-side">' +
      '<div class="overview-stat"><span>Área</span><strong>' + A.esc(domain.label) + '</strong></div>' +
      '<div class="overview-stat"><span>Registros</span><strong>' + A.fmt(table.rowCount) + '</strong></div>' +
      '<div class="overview-stat"><span>Llave primaria</span><code>' + A.esc(pkText) + '</code></div>' +
      '<div class="overview-stat"><span>Relaciones</span><strong>' + table.relationCount + ' <small>(' + table.outgoingCount + ' salen · ' + table.incomingCount + ' llegan)</small></strong></div>' +
      (checkCount ? '<div class="overview-stat"><span>Reglas CHECK</span><strong>' + checkCount + '</strong></div>' : '') +
      '</div>' +
      '</div>' +
      '<div class="columns-block">' +
      '<div class="columns-head"><span>Campo y reglas</span><span>Tipo exacto</span><span>Significado de negocio</span></div>' +
      '<div class="columns-list">' + table.columns.map((column) => columnMarkup(table, column, state.dict.query)).join('') + '</div>' +
      '</div>' +
      relationMarkup(table) +
      m2mMarkup(table) +
      '<div class="card-foot-actions">' +
      '<span class="card-foot-note">Tabla física <code>' + A.esc(table.name) + '</code> · ' + table.columnCount + ' columnas · ' + A.countLabel(table.rowCount) + '</span>' +
      '<button class="btn btn-small btn-primary" type="button" data-action="to-diagram" data-table="' + A.esc(table.name) + '">Ver en el diagrama <span aria-hidden="true">→</span></button>' +
      '</div>' +
      '</div></div></div>' +
      '</article>';
  }

  function renderCards() {
    if (!refs.tableList) return;
    refs.tableList.innerHTML = DB.tables.map(tableMarkup).join('');

    A.$$('.table-card', refs.tableList).forEach((card) => {
      const name = card.dataset.table;
      cards.set(name, card);
      cardToggles.set(name, A.$('.card-toggle', card));
      const rows = new Map();
      A.$$('.column-row', card).forEach((row) => rows.set(row.dataset.col, row));
      columnRows.set(name, rows);
      const rels = new Map();
      A.$$('.relation-item', card).forEach((item) => rels.set(item.dataset.relation, item));
      relationItems.set(name, rels);
    });

    refs.tableList.addEventListener('click', (event) => {
      const card = event.target.closest('.table-card');
      if (!card) return;
      const tableName = card.dataset.table;

      const action = event.target.closest('[data-action]');
      if (action) {
        const table = action.dataset.table || tableName;
        if (action.dataset.action === 'to-diagram') {
          A.focusDiagram(table, { source: 'dictionary' });
        } else if (action.dataset.action === 'focus-field') {
          A.focusDiagram(table, { field: action.dataset.col, source: 'dictionary' });
        }
        return;
      }

      const relation = event.target.closest('.relation-item');
      if (relation) {
        A.focusDiagram(relation.dataset.relation, { source: 'dictionary' });
        return;
      }

      if (event.target.closest('.card-toggle')) {
        toggleCard(tableName);
      }
    });

    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting && !entry.target.hidden)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length) setActiveIndex(visible[0].target.dataset.table, false);
      }, { rootMargin: '-22% 0px -58% 0px', threshold: [0, 0.1, 0.3] });
      cards.forEach((card) => observer.observe(card));
    }
  }

  function toggleCard(name, force) {
    const card = cards.get(name);
    const toggle = cardToggles.get(name);
    if (!card || !toggle) return;
    const isOpen = typeof force === 'boolean' ? force : !card.classList.contains('is-open');
    card.classList.toggle('is-open', isOpen);
    toggle.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) state.dict.open.add(name);
    else state.dict.open.delete(name);
  }

  function setActiveIndex(name, scrollIntoView) {
    if (!name || name === activeTable) return;
    activeTable = name;
    indexLinks.forEach((link, tableName) => {
      const isActive = tableName === name;
      link.classList.toggle('is-active', isActive);
      if (isActive) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    if (scrollIntoView) {
      const link = indexLinks.get(name);
      if (link) link.scrollIntoView({ block: 'nearest' });
    }
  }

  function flashCard(name) {
    const card = cards.get(name);
    if (!card) return;
    card.classList.remove('is-flash');
    void card.offsetWidth;
    card.classList.add('is-flash');
    window.setTimeout(() => card.classList.remove('is-flash'), 1700);
  }

  function flashRelation(name, relationId) {
    const map = relationItems.get(name);
    if (!map) return;
    const item = map.get(relationId);
    if (!item) return;
    item.classList.remove('is-flash');
    void item.offsetWidth;
    item.classList.add('is-flash');
    window.setTimeout(() => item.classList.remove('is-flash'), 1800);
  }

  /* -------------------------------- Filters -------------------------------- */

  function applyFilters() {
    const query = A.normalize(state.dict.query);
    let shown = 0;
    let hitColumns = 0;

    DB.tables.forEach((table) => {
      const card = cards.get(table.name);
      if (!card) return;
      const tableMatch = matchesTable(table, query);
      let tableHits = 0;

      const rows = columnRows.get(table.name) || new Map();
      table.columns.forEach((column) => {
        const hit = Boolean(query) && matchesColumn(column, query);
        const row = rows.get(column.name);
        if (row) row.classList.toggle('is-search-hit', hit);
        if (hit) tableHits += 1;
      });

      const visible = inDomain(table) && (!query || tableMatch || tableHits > 0);
      card.hidden = !visible;

      if (visible) {
        shown += 1;
        hitColumns += tableHits;
        if (query && tableHits > 0 && !card.classList.contains('is-open')) {
          toggleCard(table.name, true);
        }
      }

      const link = indexLinks.get(table.name);
      if (link) link.hidden = !visible;

      if (card.hidden && activeTable === table.name) {
        card.classList.remove('is-flash');
      }
    });

    indexGroups.forEach((group, domainId) => {
      const links = A.$$('.index-link', group);
      group.hidden = !links.some((link) => !link.hidden);
      const count = A.$('.index-group-count', group);
      if (count) count.textContent = String(links.filter((link) => !link.hidden).length);
      const head = A.$('.index-group-head', group);
      const list = A.$('.index-links', group);
      if (head && list && head.getAttribute('aria-expanded') === 'false' && links.some((link) => !link.hidden)) {
        head.setAttribute('aria-expanded', 'true');
        list.hidden = false;
      }
    });

    if (refs.indexTotal) refs.indexTotal.textContent = shown + (shown === 1 ? ' tabla' : ' tablas');

    if (refs.resultCount) {
      if (state.dict.query) {
        refs.resultCount.textContent = shown + (shown === 1 ? ' tabla' : ' tablas') + ' · ' + hitColumns + ' columnas coincidentes';
      } else {
        refs.resultCount.textContent = DB.tables.length + ' tablas · ' + DB.meta.columnCount + ' columnas';
      }
    }

    if (refs.clear) refs.clear.hidden = !state.dict.query;
    if (refs.empty) refs.empty.hidden = shown !== 0;

    A.$$('.filter-chip', refs.domainFilters || document).forEach((chip) => {
      const isActive = (chip.dataset.domain || null) === state.dict.domain;
      chip.classList.toggle('is-active', isActive);
      chip.setAttribute('aria-pressed', String(isActive));
    });

    if (shown === 0 && refs.resultCount) {
      refs.resultCount.textContent = 'Sin coincidencias para “' + state.dict.query + '”';
    }
  }

  function resetFilters() {
    state.dict.query = '';
    state.dict.domain = null;
    if (refs.search) refs.search.value = '';
    applyFilters();
  }

  function clearSearch() {
    state.dict.query = '';
    if (refs.search) refs.search.value = '';
    applyFilters();
    A.live('Búsqueda del diccionario limpiada.');
  }

  /* -------------------------------- Actions -------------------------------- */

  function openTable(name, options) {
    const opts = options || {};
    const table = tableByName.get(name);
    if (!table) return;
    const card = cards.get(name);
    if (!card) return;

    if (card.hidden) {
      resetFilters();
    }

    A.state.dict.open.add(name);
    toggleCard(name, true);
    A.updateHash('dictionary', name);

    A.nextFrame(() => {
      if (opts.relation) {
        const item = (relationItems.get(name) || new Map()).get(opts.relation);
        if (item) {
          item.scrollIntoView({ behavior: 'smooth', block: 'center' });
          flashRelation(name, opts.relation);
          setActiveIndex(name, true);
          return;
        }
      }
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      flashCard(name);
      setActiveIndex(name, true);
    });
  }

  function activate(options) {
    const opts = options || {};
    if (opts.relation && A.relById.has(opts.relation)) {
      const rel = A.relById.get(opts.relation);
      openTable(rel.from, { relation: opts.relation });
      return;
    }
    if (opts.table) openTable(opts.table, opts);
  }

  function escape() {
    if (state.dict.query) {
      clearSearch();
      return true;
    }
    if (state.dict.domain) {
      state.dict.domain = null;
      applyFilters();
      return true;
    }
    return false;
  }

  function bind() {
    if (refs.search) {
      refs.search.addEventListener('input', () => {
        state.dict.query = refs.search.value.trim();
        if (refs.clear) refs.clear.hidden = !state.dict.query;
        window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(() => {
          applyFilters();
          if (state.dict.query) {
            const shown = DB.tables.filter((table) => !cards.get(table.name).hidden).length;
            A.live(shown + ' tablas encontradas.');
          }
        }, 55);
      });
      refs.search.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          clearSearch();
        }
      });
    }

    if (refs.clear) {
      refs.clear.addEventListener('click', () => {
        clearSearch();
        if (refs.search) refs.search.focus();
      });
    }

    if (refs.emptyReset) {
      refs.emptyReset.addEventListener('click', () => {
        resetFilters();
        if (refs.search) refs.search.focus();
      });
    }
  }

  function init() {
    state.dict.built = true;
    renderDomainFilters();
    renderIndex();
    renderCards();
    bind();
    applyFilters();
  }

  A.dictionary = {
    init: init,
    applyFilters: applyFilters,
    openTable: openTable,
    activate: activate,
    escape: escape,
    resetFilters: resetFilters,
    clearSearch: clearSearch
  };
})();
