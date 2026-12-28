// PUJOLS Servicios - Módulo Cotizaciones, Catálogo Editable de Servicios y Conversión a Servicio

const CotizacionesModule = {
  currentTab: 'cotizaciones', // 'cotizaciones' | 'catalogo'
  activeFilter: 'todas',      // 'todas' | 'pendientes' | 'enviadas' | 'convertidas'
  searchQuery: '',
  currentPreviewNumero: null,
  draftItems: [],
  editingNumero: null,

  escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  resolveClienteCotizacion(cot) {
    if (!cot) return { telefono: '829-725-4450', whatsapp: '', direccion: 'Santo Domingo, RD', tieneTelefonoCliente: false };
    const clientes = (window.store && window.store.getClientes) ? (window.store.getClientes() || []) : [];
    let cli = null;
    if (cot.clienteId) {
      cli = clientes.find(c => c && c.id === cot.clienteId);
    }
    if (!cli && cot.clienteNombre) {
      const nombreNorm = cot.clienteNombre.trim().toLowerCase();
      cli = clientes.find(c => c && (c.nombre || '').trim().toLowerCase() === nombreNorm);
    }
    const rawPhone = (cli && (cli.whatsapp || cli.telefono)) || cot.clienteTelefono || '';
    const digits = rawPhone.replace(/\D/g, '');
    return {
      telefono: (cli && cli.telefono) || cot.clienteTelefono || '829-725-4450',
      whatsapp: rawPhone,
      direccion: (cli && cli.direccion) || cot.clienteDireccion || 'Santo Domingo, RD',
      tieneTelefonoCliente: digits.length >= 7
    };
  },

  render(container) {
    if (!container) return;

    try {
      const cotizaciones = (window.store && window.store.getCotizaciones) ? (window.store.getCotizaciones() || []) : [];
      const catalogo = (window.store && window.store.getCatalogoCotizacion) ? (window.store.getCatalogoCotizacion() || []) : [];

      container.innerHTML = `
        <!-- Cabecera de Cotizaciones -->
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 12px;">
          <div>
            <h2 style="font-size: 22px; font-weight: 800; color: var(--color-primary);">Cotizaciones</h2>
            <p style="font-size: 13px; color: var(--text-muted); margin-top: 2px;">Arma cotizaciones seleccionando servicios, notas y precios, envíalas por WhatsApp o pásalas a servicio</p>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            ${this.currentTab === 'catalogo' ? `
              <button class="btn btn-primary" onclick="CotizacionesModule.openCatalogoItemModal()">
                + Agregar Servicio al Catálogo
              </button>
            ` : `
              <button class="btn btn-outline" onclick="CotizacionesModule.setTab('catalogo')">
                ⚙️ Catálogo (${catalogo.length})
              </button>
              <button class="btn btn-primary" onclick="CotizacionesModule.openBuilderModal()">
                + Nueva Cotización
              </button>
            `}
          </div>
        </div>

        <!-- Pestañas Principales -->
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; flex-wrap: wrap; gap: 12px;">
          <div class="tabs-container">
            <button class="tab-btn ${this.currentTab === 'cotizaciones' ? 'active' : ''}" onclick="CotizacionesModule.setTab('cotizaciones')">
              Cotizaciones (${cotizaciones.length})
            </button>
            <button class="tab-btn ${this.currentTab === 'catalogo' ? 'active' : ''}" onclick="CotizacionesModule.setTab('catalogo')">
              Catálogo de Servicios (${catalogo.length})
            </button>
          </div>
        </div>

        <div id="cotizacionesTabContent">
          ${this.currentTab === 'catalogo'
            ? this.renderCatalogoTab(catalogo)
            : this.renderCotizacionesTab(cotizaciones)}
        </div>
      `;
    } catch (err) {
      console.error('Error renderizando cotizaciones:', err);
      container.innerHTML = `
        <div class="card" style="text-align: center; padding: 40px 20px;">
          <p style="color: #EF4444; font-weight: 700; margin-bottom: 8px;">Ocurrió un inconveniente al cargar cotizaciones.</p>
          <p style="color: var(--text-muted); font-size: 13px; margin-bottom: 16px;">${err.message || ''}</p>
          <button class="btn btn-primary btn-sm" onclick="App.refreshCurrentScreen()">Reintentar</button>
        </div>
      `;
    }
  },

  renderCotizacionesTab(cotizaciones) {
    const filtered = cotizaciones.filter(c => {
      if (!c) return false;
      if (this.activeFilter === 'pendientes' && c.estado !== 'Pendiente') return false;
      if (this.activeFilter === 'enviadas' && c.estado !== 'Enviada' && c.estado !== 'Aprobada') return false;
      if (this.activeFilter === 'convertidas' && c.estado !== 'Convertida') return false;
      if (this.searchQuery) {
        const q = this.searchQuery.toLowerCase();
        return (c.clienteNombre || '').toLowerCase().includes(q) ||
               (c.numero || '').toLowerCase().includes(q) ||
               (c.items || []).some(i => (i.nombre || '').toLowerCase().includes(q));
      }
      return true;
    });

    const cntPend = cotizaciones.filter(c => c && c.estado === 'Pendiente').length;
    const cntEnv = cotizaciones.filter(c => c && (c.estado === 'Enviada' || c.estado === 'Aprobada')).length;
    const cntConv = cotizaciones.filter(c => c && c.estado === 'Convertida').length;

    return `
      <!-- Buscador y Filtros -->
      <div style="display: flex; flex-direction: column; gap: 14px; margin-bottom: 20px;">
        <div class="search-bar-wrapper">
          <span class="search-bar-icon icon">
            <svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>
          </span>
          <input
            type="text"
            id="cotizacionSearchInput"
            class="search-bar-input"
            placeholder="Buscar cotización por cliente, número o servicio..."
            value="${this.escapeHtml(this.searchQuery)}"
            oninput="CotizacionesModule.onSearch(this.value)"
          >
        </div>

        <div class="filter-pills">
          <button class="filter-pill ${this.activeFilter === 'todas' ? 'active' : ''}" onclick="CotizacionesModule.setFilter('todas')">Todas (${cotizaciones.length})</button>
          <button class="filter-pill ${this.activeFilter === 'pendientes' ? 'active' : ''}" onclick="CotizacionesModule.setFilter('pendientes')">Pendientes (${cntPend})</button>
          <button class="filter-pill ${this.activeFilter === 'enviadas' ? 'active' : ''}" onclick="CotizacionesModule.setFilter('enviadas')">Enviadas (${cntEnv})</button>
          <button class="filter-pill ${this.activeFilter === 'convertidas' ? 'active' : ''}" onclick="CotizacionesModule.setFilter('convertidas')">Pasadas a Servicio (${cntConv})</button>
        </div>
      </div>

      <!-- Listado de Cotizaciones -->
      <div class="list-container">
        ${cotizaciones.length === 0 ? `
          <div class="card" style="text-align: center; padding: 48px 20px;">
            <span style="font-size: 42px; display: block; margin-bottom: 12px;">📋</span>
            <h3 style="font-size: 17px; font-weight: 700; color: var(--color-primary); margin-bottom: 6px;">No hay cotizaciones registradas</h3>
            <p style="font-size: 14px; color: var(--text-muted); max-width: 480px; margin: 0 auto 20px auto;">
              Crea tu primera cotización seleccionando servicios de tu catálogo editable (instalación básica, palometa, mantenimiento, desmonte, refrigerante y más), envíala por WhatsApp y conviértela en servicio cuando el cliente apruebe.
            </p>
            <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
              <button class="btn btn-primary" onclick="CotizacionesModule.openBuilderModal()">+ Nueva Cotización</button>
              <button class="btn btn-outline" onclick="CotizacionesModule.setTab('catalogo')">⚙️ Ver / Editar Catálogo</button>
            </div>
          </div>
        ` : (filtered.length === 0 ? `
          <div class="card" style="text-align: center; padding: 36px 20px;">
            <p style="color: var(--text-muted); margin-bottom: 12px;">No se encontraron cotizaciones con este filtro.</p>
            <button class="btn btn-outline btn-sm" onclick="CotizacionesModule.activeFilter='todas'; CotizacionesModule.onSearch('');">Ver todas</button>
          </div>
        ` : filtered.map(c => {
          let badgeClass = 'badge-pendiente';
          let badgeText = '⏳ Pendiente';
          if (c.estado === 'Enviada') { badgeClass = 'badge-programado'; badgeText = '📤 Enviada'; }
          else if (c.estado === 'Aprobada') { badgeClass = 'badge-en-proceso'; badgeText = '👍 Aprobada'; }
          else if (c.estado === 'Convertida') { badgeClass = 'badge-completado'; badgeText = `🔧 En Servicio (${c.ordenId || 'OT'})`; }
          else if (c.estado === 'Rechazada') { badgeClass = 'badge-cancelado'; badgeText = '✖ Rechazada'; }

          const itemsSummary = (c.items || []).map(i => `${i.cantidad > 1 ? i.cantidad + 'x ' : ''}${i.nombre}`).join(' • ') || 'Sin servicios';

          return `
            <div class="invoice-item-card" style="flex-direction: column; align-items: stretch; gap: 12px; cursor: pointer;" onclick="CotizacionesModule.openPreview('${c.numero}')">
              <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap;">
                <div>
                  <div class="invoice-number" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <span>${c.numero}</span>
                    <span class="badge ${badgeClass}">${badgeText}</span>
                  </div>
                  <div style="font-size: 13.5px; font-weight: 700; color: var(--color-primary); margin-top: 4px;">
                    👤 ${this.escapeHtml(c.clienteNombre)}
                  </div>
                  <div style="font-size: 12.5px; color: var(--text-muted); margin-top: 2px;">
                    🔧 ${this.escapeHtml(itemsSummary)}
                  </div>
                  <div style="font-size: 11.5px; color: var(--text-light); margin-top: 2px;">
                    📅 ${c.fecha} &nbsp;•&nbsp; Validez: ${c.validezDias || 15} días
                  </div>
                </div>

                <div style="text-align: right;">
                  <div class="invoice-amount" style="font-size: 18px; font-weight: 800;">RD$ ${(Number(c.total) || 0).toLocaleString('en-US')}</div>
                  <div style="font-size: 11px; color: var(--text-muted);">${(c.items || []).length} servicio(s)</div>
                </div>
              </div>

              <div style="display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; border-top: 1px dashed var(--border-color); padding-top: 10px;">
                <button type="button" class="btn btn-sm" style="background: #25D366; color: #FFFFFF; border-color: #25D366; font-weight: 700;" onclick="event.stopPropagation(); CotizacionesModule.compartirWhatsApp('${c.numero}')">
                  💬 Enviar por WhatsApp
                </button>
                <button type="button" class="btn btn-sm btn-primary" onclick="event.stopPropagation(); CotizacionesModule.openPreview('${c.numero}')">
                  👁️ Ver / PDF
                </button>
                ${c.estado !== 'Convertida' ? `
                  <button type="button" class="btn btn-sm btn-outline" style="border-color: #0284C7; color: #0284C7; font-weight: 700;" onclick="event.stopPropagation(); CotizacionesModule.openConvertModal('${c.numero}')">
                    🔧 Pasar a Servicio
                  </button>
                ` : `
                  <button type="button" class="btn btn-sm btn-soft" style="background: #ECFDF5; color: #065F46; font-weight: 700;" onclick="event.stopPropagation(); App.navigate('servicios')">
                    ✅ Ver en Servicios
                  </button>
                `}
                <button type="button" class="btn btn-sm btn-outline" onclick="event.stopPropagation(); CotizacionesModule.openBuilderModal('${c.numero}')" title="Editar cotización">
                  ✏️
                </button>
                <button type="button" class="btn btn-sm btn-outline" style="border-color: #FECACA; color: #DC2626;" onclick="event.stopPropagation(); CotizacionesModule.confirmDelete('${c.numero}')" title="Eliminar cotización">
                  🗑️
                </button>
              </div>
            </div>
          `;
        }).join(''))}
      </div>
    `;
  },

  renderCatalogoTab(catalogo) {
    return `
      <div class="card" style="margin-bottom: 16px; background: #F8FAFC; border: 1px solid #E2E8F0; padding: 14px 16px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
        <div style="font-size: 13px; color: var(--text-main);">
          <strong>Catálogo editable de servicios:</strong> Agrega, elimina o modifica precios y notas de cada servicio que ofreces. Estos aparecerán listos para seleccionar al crear una cotización.
        </div>
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <button type="button" class="btn btn-sm btn-outline" onclick="CotizacionesModule.restaurarCatalogo()">
            ↺ Restaurar lista base
          </button>
          <button type="button" class="btn btn-sm btn-primary" onclick="CotizacionesModule.openCatalogoItemModal()">
            + Nuevo Servicio
          </button>
        </div>
      </div>

      ${catalogo.length === 0 ? `
        <div class="card" style="text-align: center; padding: 40px 20px;">
          <p style="color: var(--text-muted); margin-bottom: 12px;">Tu catálogo está vacío.</p>
          <button class="btn btn-primary" onclick="CotizacionesModule.openCatalogoItemModal()">+ Agregar Primer Servicio</button>
        </div>
      ` : `
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px;">
          ${catalogo.map(item => `
            <div class="card" style="padding: 16px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px;">
              <div>
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                  <span style="font-size: 11px; font-weight: 700; color: #0284C7; background: #E0F2FE; padding: 2px 8px; border-radius: 10px;">
                    ${this.escapeHtml(item.categoria || 'General')}
                  </span>
                  <strong style="font-size: 16px; color: var(--color-primary);">
                    RD$ ${(Number(item.precio) || 0).toLocaleString('en-US')}
                  </strong>
                </div>
                <h3 style="font-size: 15px; font-weight: 700; color: var(--color-primary); margin: 8px 0 6px 0;">
                  ${this.escapeHtml(item.nombre)}
                </h3>
                <p style="font-size: 12.5px; color: var(--text-muted); background: #F8FAFC; padding: 8px 10px; border-radius: 8px; border-left: 3px solid var(--color-accent); margin: 0; line-height: 1.4;">
                  ${item.nota ? this.escapeHtml(item.nota) : '<em>Sin nota predeterminada</em>'}
                </p>
              </div>

              <div style="display: flex; justify-content: flex-end; gap: 8px; border-top: 1px dashed var(--border-color); padding-top: 10px;">
                <button type="button" class="btn btn-sm btn-outline" onclick="CotizacionesModule.openCatalogoItemModal('${item.id}')">
                  ✏️ Editar precio / nota
                </button>
                <button type="button" class="btn btn-sm btn-outline" style="border-color: #FECACA; color: #DC2626;" onclick="CotizacionesModule.deleteCatalogoItem('${item.id}')">
                  🗑️ Eliminar
                </button>
              </div>
            </div>
          `).join('')}
        </div>
      `}
    `;
  },

  setTab(tab) {
    this.currentTab = tab;
    const container = document.getElementById('view-cotizaciones');
    if (container) this.render(container);
  },

  setFilter(filter) {
    this.activeFilter = filter;
    const container = document.getElementById('view-cotizaciones');
    if (container) this.render(container);
  },

  onSearch(val) {
    this.searchQuery = val;
    const container = document.getElementById('view-cotizaciones');
    if (container) {
      this.render(container);
      const input = document.getElementById('cotizacionSearchInput');
      if (input) {
        input.focus();
        input.selectionStart = input.selectionEnd = input.value.length;
      }
    }
  },

  // =========================================================================
  // CRUD DEL CATÁLOGO DE SERVICIOS (AGREGAR / EDITAR PRECIO Y NOTA / ELIMINAR)
  // =========================================================================
  openCatalogoItemModal(itemId = null) {
    const catalogo = window.store.getCatalogoCotizacion();
    const existing = itemId ? catalogo.find(c => c.id === itemId) : null;

    const modalId = 'modalCatalogoServicio';
    let modal = document.getElementById(modalId);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = modalId;
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    modal.innerHTML = `
      <div class="modal-content" style="max-width: 500px;">
        <div class="modal-header">
          <h3 class="modal-title">${existing ? '✏️ Editar Servicio del Catálogo' : '➕ Nuevo Servicio para Cotizaciones'}</h3>
          <button class="modal-close-btn" onclick="App.closeModal('${modalId}')">
            <span class="icon"><svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg></span>
          </button>
        </div>
        <form onsubmit="CotizacionesModule.saveCatalogoItem(event, '${existing ? existing.id : ''}')">
          <div class="modal-body">
            <div class="form-group">
              <label class="form-label">Nombre del Servicio:</label>
              <input type="text" id="catNombre" class="form-input" placeholder="Ej: Instalación básica de aire acondicionado" value="${existing ? this.escapeHtml(existing.nombre) : ''}" required>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Categoría:</label>
                <select id="catCategoria" class="form-select">
                  <option value="Instalación" ${existing && existing.categoria === 'Instalación' ? 'selected' : ''}>Instalación</option>
                  <option value="Mantenimiento" ${existing && existing.categoria === 'Mantenimiento' ? 'selected' : ''}>Mantenimiento</option>
                  <option value="Reparación" ${existing && existing.categoria === 'Reparación' ? 'selected' : ''}>Reparación</option>
                  <option value="Venta" ${existing && existing.categoria === 'Venta' ? 'selected' : ''}>Venta</option>
                  <option value="General" ${existing && existing.categoria === 'General' ? 'selected' : ''}>General</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Precio Base (RD$):</label>
                <input type="number" id="catPrecio" class="form-input" min="0" step="any" value="${existing ? existing.precio : 0}" required>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Nota / Condiciones del Servicio (visible en la cotización):</label>
              <textarea id="catNota" class="form-textarea" rows="3" placeholder="Ej: La instalación básica solo incluye instalación del compresor en un 1er piso e instalación de la consola.">${existing ? this.escapeHtml(existing.nota) : ''}</textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" onclick="App.closeModal('${modalId}')">Cancelar</button>
            <button type="submit" class="btn btn-primary">${existing ? 'Guardar Cambios' : 'Agregar al Catálogo'}</button>
          </div>
        </form>
      </div>
    `;
    App.openModal(modalId);
  },

  saveCatalogoItem(event, itemId) {
    event.preventDefault();
    const nombre = document.getElementById('catNombre').value.trim();
    const categoria = document.getElementById('catCategoria').value;
    const precio = Number(document.getElementById('catPrecio').value) || 0;
    const nota = document.getElementById('catNota').value.trim();

    if (!nombre) {
      alert('Por favor escriba el nombre del servicio.');
      return;
    }

    if (itemId) {
      window.store.updateCatalogoServicio(itemId, { nombre, categoria, precio, nota });
    } else {
      window.store.addCatalogoServicio({ nombre, categoria, precio, nota });
    }

    App.closeModal('modalCatalogoServicio');
    const container = document.getElementById('view-cotizaciones');
    if (container) this.render(container);
  },

  deleteCatalogoItem(itemId) {
    const item = window.store.getCatalogoCotizacion().find(c => c.id === itemId);
    if (!item) return;
    if (confirm(`¿Eliminar "${item.nombre}" del catálogo de cotizaciones?`)) {
      window.store.deleteCatalogoServicio(itemId);
      const container = document.getElementById('view-cotizaciones');
      if (container) this.render(container);
    }
  },

  restaurarCatalogo() {
    if (confirm('¿Deseas restaurar la lista preliminar base de servicios? (Se reemplazarán los ítems actuales del catálogo por la lista estándar).')) {
      window.store.restaurarCatalogoCotizacionDefault();
      const container = document.getElementById('view-cotizaciones');
      if (container) this.render(container);
    }
  },

  // =========================================================================
  // CONSTRUCTOR INTERACTIVO DE COTIZACIONES
  // =========================================================================
  openBuilderModal(numero = null) {
    const clientes = (window.store && window.store.getClientes) ? (window.store.getClientes() || []) : [];
    const catalogo = (window.store && window.store.getCatalogoCotizacion) ? (window.store.getCatalogoCotizacion() || []) : [];
    const existing = numero ? window.store.getCotizaciones().find(c => c.numero === numero) : null;

    this.editingNumero = existing ? existing.numero : null;
    this.draftItems = existing && Array.isArray(existing.items)
      ? existing.items.map(i => ({ ...i }))
      : [];

    const modalId = 'modalFormCotizacion';
    let modal = document.getElementById(modalId);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = modalId;
      modal.className = 'modal-backdrop';
      document.body.appendChild(modal);
    }

    modal.innerHTML = `
      <div class="modal-content modal-lg" style="max-width: 780px; width: 96%; max-height: 92vh; display: flex; flex-direction: column;">
        <div class="modal-header">
          <h3 class="modal-title">${existing ? `✏️ Editar Cotización ${existing.numero}` : '📋 Nueva Cotización para Cliente'}</h3>
          <button class="modal-close-btn" onclick="App.closeModal('${modalId}')">
            <span class="icon"><svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg></span>
          </button>
        </div>

        <form onsubmit="CotizacionesModule.saveCotizacion(event, false)" style="display: flex; flex-direction: column; overflow: hidden; flex: 1;">
          <div class="modal-body" style="overflow-y: auto; flex: 1;">
            <!-- Selección de Cliente -->
            <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 14px; margin-bottom: 16px;">
              <div class="form-row">
                <div class="form-group" style="margin-bottom: 8px;">
                  <label class="form-label">Cliente:</label>
                  <select id="cotClienteSelect" class="form-select" onchange="CotizacionesModule.onBuilderClientChange()">
                    <option value="">-- Seleccionar cliente --</option>
                    <option value="__nuevo__">➕ Escribir cliente nuevo...</option>
                    ${clientes.map(c => `<option value="${c.id}" ${existing && existing.clienteId === c.id ? 'selected' : ''}>${this.escapeHtml(c.nombre)} (${this.escapeHtml(c.telefono || '')})</option>`).join('')}
                  </select>
                </div>
                <div class="form-group" style="margin-bottom: 8px;">
                  <label class="form-label">WhatsApp / Teléfono:</label>
                  <input type="tel" id="cotClienteTelefono" class="form-input" placeholder="829-000-0000" value="${existing ? this.escapeHtml(existing.clienteTelefono || '') : ''}" oninput="window.PhoneUtil && window.PhoneUtil.formatInput(this)">
                </div>
              </div>

              <div id="cotNuevoClienteFields" style="display: ${existing && !existing.clienteId ? 'grid' : 'none'}; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 6px;">
                <div class="form-group" style="margin-bottom: 0;">
                  <label class="form-label">Nombre del Cliente Nuevo:</label>
                  <input type="text" id="cotNuevoClienteNombre" class="form-input" placeholder="Ej: Carlos Méndez" value="${existing && !existing.clienteId ? this.escapeHtml(existing.clienteNombre || '') : ''}">
                </div>
                <div class="form-group" style="margin-bottom: 0;">
                  <label class="form-label">Dirección / Sector:</label>
                  <input type="text" id="cotNuevoClienteDir" class="form-input" placeholder="Ej: Los Frailes, Santo Domingo Este" value="${existing ? this.escapeHtml(existing.clienteDireccion || '') : ''}">
                </div>
              </div>
            </div>

            <!-- Selector de Servicios del Catálogo -->
            <div style="margin-bottom: 16px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; flex-wrap: wrap; gap: 8px;">
                <label class="form-label" style="margin: 0; font-weight: 800; color: var(--color-primary);">
                  1. Selecciona los servicios a cotizar (toca para agregar):
                </label>
                <button type="button" class="btn btn-sm btn-outline" onclick="CotizacionesModule.addCustomDraftItem()">
                  + Servicio personalizado
                </button>
              </div>

              <div style="display: flex; flex-wrap: wrap; gap: 8px; background: #F0F9FF; border: 1px solid #BAE6FD; border-radius: 10px; padding: 12px;">
                ${catalogo.length === 0 ? `
                  <span style="font-size: 12.5px; color: var(--text-muted);">No hay servicios en el catálogo. Usa "+ Servicio personalizado" o agrega servicios en la pestaña Catálogo.</span>
                ` : catalogo.map(item => `
                  <button type="button" onclick="CotizacionesModule.addCatalogItemToDraft('${item.id}')" style="background: #FFFFFF; border: 1px solid #7DD3FC; color: #0A2540; padding: 6px 11px; border-radius: 20px; font-size: 12px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 1px 2px rgba(0,0,0,0.04);">
                    <span>+ ${this.escapeHtml(item.nombre)}</span>
                    <span style="color: #0284C7; font-weight: 800;">RD$ ${Number(item.precio || 0).toLocaleString('en-US')}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <!-- Ítems Agregados a la Cotización (con precio y nota editables) -->
            <div style="margin-bottom: 16px;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 8px;">
                <label class="form-label" style="font-weight: 800; color: var(--color-primary); margin: 0;">
                  2. Detalle de la cotización (ajusta cantidad, precio o notas de cada ítem):
                </label>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <label for="cotColTitulo" style="font-size: 11.5px; font-weight: 700; color: var(--text-muted); white-space: nowrap;">Encabezado:</label>
                  <input type="text" id="cotColTitulo" class="form-input" style="padding: 4px 10px; font-size: 12px; width: 155px; font-weight: 700;" value="${this.escapeHtml(existing && existing.colTitulo ? existing.colTitulo : 'Servicio / Equipo')}" placeholder="Servicio / Equipo">
                </div>
              </div>
              <div id="cotDraftItemsContainer"></div>
            </div>

            <!-- Descuento, Validez y Notas Generales -->
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Descuento (RD$):</label>
                <input type="number" id="cotDescuento" class="form-input" min="0" step="any" value="${existing ? (existing.descuento || 0) : 0}" oninput="CotizacionesModule.recalculateDraftTotals()">
              </div>
              <div class="form-group">
                <label class="form-label">Validez (días):</label>
                <input type="number" id="cotValidez" class="form-input" min="1" value="${existing ? (existing.validezDias || 15) : 15}">
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Notas generales o condiciones de pago (opcional):</label>
              <textarea id="cotNotasGenerales" class="form-textarea" rows="2" placeholder="Ej: Se requiere 50% para iniciar la instalación. Garantía de 3 meses en mano de obra.">${existing ? this.escapeHtml(existing.notasGenerales || '') : ''}</textarea>
            </div>

            <!-- Resumen de Totales -->
            <div id="cotDraftTotalsBox" style="background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 10px; padding: 12px 16px; display: flex; justify-content: flex-end; gap: 24px; flex-wrap: wrap; align-items: center;">
            </div>
          </div>

          <div class="modal-footer" style="flex-wrap: wrap; gap: 8px;">
            <button type="button" class="btn btn-outline" onclick="App.closeModal('${modalId}')">Cancelar</button>
            <button type="submit" class="btn btn-outline" style="border-color: var(--color-primary); color: var(--color-primary);">
              💾 Guardar Cotización
            </button>
            <button type="button" class="btn btn-primary" onclick="CotizacionesModule.saveCotizacion(event, true)">
              ✅ Guardar y Ver / Enviar WhatsApp
            </button>
          </div>
        </form>
      </div>
    `;

    if (existing && !existing.clienteId) {
      const sel = document.getElementById('cotClienteSelect');
      if (sel) sel.value = '__nuevo__';
    }

    this.renderDraftItems();
    App.openModal(modalId);
  },

  onBuilderClientChange() {
    const sel = document.getElementById('cotClienteSelect');
    const nuevoBox = document.getElementById('cotNuevoClienteFields');
    const telInput = document.getElementById('cotClienteTelefono');
    if (!sel) return;

    if (sel.value === '__nuevo__') {
      if (nuevoBox) nuevoBox.style.display = 'grid';
      if (telInput) telInput.value = '';
    } else {
      if (nuevoBox) nuevoBox.style.display = 'none';
      if (sel.value && window.store && window.store.getClienteById) {
        const cli = window.store.getClienteById(sel.value);
        if (cli && telInput) {
          telInput.value = cli.whatsapp || cli.telefono || '';
        }
      }
    }
  },

  addCatalogItemToDraft(catalogoId) {
    const cat = window.store.getCatalogoCotizacion().find(c => c.id === catalogoId);
    if (!cat) return;
    this.draftItems.push({
      catalogoId: cat.id,
      nombre: cat.nombre,
      categoria: cat.categoria || 'General',
      cantidad: 1,
      precioUnitario: Number(cat.precio) || 0,
      total: Number(cat.precio) || 0,
      nota: cat.nota || ''
    });
    this.renderDraftItems();
  },

  addCustomDraftItem() {
    this.draftItems.push({
      catalogoId: '',
      nombre: '',
      categoria: 'General',
      cantidad: 1,
      precioUnitario: 0,
      total: 0,
      nota: ''
    });
    this.renderDraftItems();
  },

  updateDraftItem(index, field, value) {
    const item = this.draftItems[index];
    if (!item) return;
    if (field === 'cantidad') {
      item.cantidad = Math.max(1, Number(value) || 1);
    } else if (field === 'precioUnitario') {
      item.precioUnitario = Math.max(0, Number(value) || 0);
    } else if (field === 'nombre') {
      item.nombre = value;
    } else if (field === 'nota') {
      item.nota = value;
    }
    item.total = (Number(item.cantidad) || 1) * (Number(item.precioUnitario) || 0);
    const lineTotEl = document.getElementById(`cotDraftLineTotal_${index}`);
    if (lineTotEl) {
      lineTotEl.textContent = `RD$ ${item.total.toLocaleString('en-US')}`;
    }
    this.recalculateDraftTotals();
  },

  removeDraftItem(index) {
    this.draftItems.splice(index, 1);
    this.renderDraftItems();
  },

  renderDraftItems() {
    const container = document.getElementById('cotDraftItemsContainer');
    if (!container) return;

    if (this.draftItems.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; padding: 20px; border: 1px dashed #CBD5E1; border-radius: 10px; color: var(--text-muted); font-size: 13px;">
          Toca uno o más servicios arriba para agregarlos a esta cotización.
        </div>
      `;
    } else {
      container.innerHTML = this.draftItems.map((it, idx) => `
        <div style="border: 1px solid #CBD5E1; border-radius: 10px; padding: 12px; margin-bottom: 10px; background: #FFFFFF;">
          <div style="display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end;">
            <div style="flex: 2; min-width: 190px;">
              <label style="font-size: 11px; font-weight: 700; color: var(--text-muted);">Servicio:</label>
              <input type="text" class="form-input" style="padding: 6px 10px; font-size: 13px;" placeholder="Nombre del servicio" value="${this.escapeHtml(it.nombre)}" oninput="CotizacionesModule.updateDraftItem(${idx}, 'nombre', this.value)" required>
            </div>
            <div style="width: 72px;">
              <label style="font-size: 11px; font-weight: 700; color: var(--text-muted);">Cant.</label>
              <input type="number" class="form-input" style="padding: 6px 8px; font-size: 13px;" min="1" value="${it.cantidad}" oninput="CotizacionesModule.updateDraftItem(${idx}, 'cantidad', this.value)">
            </div>
            <div style="width: 120px;">
              <label style="font-size: 11px; font-weight: 700; color: var(--text-muted);">Precio (RD$)</label>
              <input type="number" class="form-input" style="padding: 6px 8px; font-size: 13px;" min="0" step="any" value="${it.precioUnitario}" oninput="CotizacionesModule.updateDraftItem(${idx}, 'precioUnitario', this.value)">
            </div>
            <div style="min-width: 105px; text-align: right; padding-bottom: 6px;">
              <div style="font-size: 10.5px; color: var(--text-muted);">Subtotal</div>
              <strong id="cotDraftLineTotal_${idx}" style="font-size: 14px; color: var(--color-primary);">RD$ ${(Number(it.total) || 0).toLocaleString('en-US')}</strong>
            </div>
            <button type="button" class="btn btn-sm btn-outline" style="border-color: #FECACA; color: #DC2626; padding: 6px 10px;" onclick="CotizacionesModule.removeDraftItem(${idx})" title="Quitar servicio">
              ✕
            </button>
          </div>

          <div style="margin-top: 8px;">
            <label style="font-size: 11px; font-weight: 700; color: var(--text-muted);">Nota / Alcance de este servicio:</label>
            <input type="text" class="form-input" style="padding: 6px 10px; font-size: 12.5px; background: #F8FAFC;" placeholder="Ej: Incluye solo 1er piso..." value="${this.escapeHtml(it.nota || '')}" oninput="CotizacionesModule.updateDraftItem(${idx}, 'nota', this.value)">
          </div>
        </div>
      `).join('');
    }

    this.recalculateDraftTotals();
  },

  recalculateDraftTotals() {
    const box = document.getElementById('cotDraftTotalsBox');
    if (!box) return;
    const subtotal = this.draftItems.reduce((s, i) => s + ((Number(i.cantidad) || 1) * (Number(i.precioUnitario) || 0)), 0);
    const descEl = document.getElementById('cotDescuento');
    const descuento = Math.max(0, Number(descEl ? descEl.value : 0) || 0);
    const total = Math.max(0, subtotal - descuento);

    box.innerHTML = `
      <div style="font-size: 13px; color: var(--text-muted);">Subtotal: <strong style="color: var(--color-primary);">RD$ ${subtotal.toLocaleString('en-US')}</strong></div>
      <div style="font-size: 13px; color: var(--text-muted);">Descuento: <strong style="color: #EF4444;">RD$ ${descuento.toLocaleString('en-US')}</strong></div>
      <div style="font-size: 17px; font-weight: 800; color: #0284C7;">TOTAL: RD$ ${total.toLocaleString('en-US')}</div>
    `;
  },

  saveCotizacion(event, openPreviewAfter = false) {
    if (event) event.preventDefault();
    if (this.draftItems.length === 0) {
      alert('Por favor agregue al menos un servicio a la cotización.');
      return;
    }

    const emptyName = this.draftItems.some(i => !i.nombre || !String(i.nombre).trim());
    if (emptyName) {
      alert('Todos los servicios agregados deben tener un nombre.');
      return;
    }

    const selCliente = document.getElementById('cotClienteSelect');
    let clienteId = selCliente ? selCliente.value : '';
    const telefono = (document.getElementById('cotClienteTelefono')?.value || '').trim();

    if (!clienteId) {
      alert('Por favor seleccione un cliente o elija "Escribir cliente nuevo".');
      return;
    }

    let clienteNombre = '';
    let clienteDireccion = 'Santo Domingo, RD';

    if (clienteId === '__nuevo__') {
      clienteNombre = (document.getElementById('cotNuevoClienteNombre')?.value || '').trim();
      clienteDireccion = (document.getElementById('cotNuevoClienteDir')?.value || '').trim() || 'Santo Domingo, RD';
      if (!clienteNombre) {
        alert('Por favor escriba el nombre del cliente nuevo.');
        return;
      }
      const nuevoCli = window.store.addCliente({
        nombre: clienteNombre,
        telefono,
        whatsapp: telefono,
        direccion: clienteDireccion
      });
      clienteId = nuevoCli.id;
    }

    const descuento = Number(document.getElementById('cotDescuento')?.value || 0) || 0;
    const validezDias = Number(document.getElementById('cotValidez')?.value || 15) || 15;
    const notasGenerales = (document.getElementById('cotNotasGenerales')?.value || '').trim();
    const colTitulo = (document.getElementById('cotColTitulo')?.value || 'Servicio / Equipo').trim() || 'Servicio / Equipo';

    let savedCot = null;
    if (this.editingNumero) {
      savedCot = window.store.updateCotizacion(this.editingNumero, {
        clienteId,
        clienteNombre,
        clienteTelefono: telefono,
        clienteDireccion,
        items: this.draftItems,
        descuento,
        validezDias,
        notasGenerales,
        colTitulo
      });
    } else {
      savedCot = window.store.addCotizacion({
        clienteId,
        clienteNombre,
        clienteTelefono: telefono,
        clienteDireccion,
        items: this.draftItems,
        descuento,
        validezDias,
        notasGenerales,
        colTitulo
      });
    }

    App.closeModal('modalFormCotizacion');
    const container = document.getElementById('view-cotizaciones');
    if (container) this.render(container);

    if (openPreviewAfter && savedCot) {
      setTimeout(() => this.openPreview(savedCot.numero), 120);
    }
  },

  // =========================================================================
  // VISTA PREVIA, WHATSAPP, PDF Y CONVERSIÓN A SERVICIO
  // =========================================================================
  openPreview(numero) {
    try {
      const cot = window.store.getCotizaciones().find(c => c && c.numero === numero);
      if (!cot) return;

      this.currentPreviewNumero = cot.numero;
      const empresa = (window.store && window.store.getEmpresa) ? window.store.getEmpresa() : {
        nombre: 'PUJOLS Servicios',
        subtitulo: 'AIRE Y REFRIGERACIÓN',
        rnc: '1-32-45678-9',
        telefono: '829-725-4450',
        direccion: 'Santo Domingo, Rep. Dominicana'
      };
      const datosCli = this.resolveClienteCotizacion(cot);

      const existing = document.getElementById('modalVisorCotizacion');
      if (existing) existing.remove();

      const modal = document.createElement('div');
      modal.id = 'modalVisorCotizacion';
      modal.className = 'modal-backdrop open';
      modal.style.zIndex = '1050';

      modal.innerHTML = `
        <div class="modal-content modal-lg" style="max-width: 780px; width: 95%; max-height: 92vh; display: flex; flex-direction: column;">
          <div class="modal-header no-print">
            <h3 class="modal-title">Cotización ${cot.numero}</h3>
            <button type="button" class="modal-close-btn" onclick="CotizacionesModule.closePreview()">
              <span class="icon"><svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg></span>
            </button>
          </div>

          <div class="modal-body" style="padding: 14px; overflow-y: auto; flex: 1;">
            <div style="background: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;" class="no-print">
              <div style="font-size: 13px; color: #166534; font-weight: 700;">
                📋 Cotización ${cot.numero} para ${this.escapeHtml(cot.clienteNombre)}
              </div>
              <button type="button" class="btn btn-sm" style="background: #25D366; color: #FFFFFF; border-color: #25D366; font-weight: 700;" onclick="CotizacionesModule.compartirWhatsApp('${cot.numero}')">
                💬 Enviar por WhatsApp al Cliente
              </button>
            </div>

            <div class="invoice-preview-box" id="printableQuoteArea" style="background:#FFFFFF; padding:22px; border:1px solid #E2E8F0; border-radius:12px;">
              <div class="invoice-header-row" style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; border-bottom:2px solid #E2E8F0; padding-bottom:14px; margin-bottom:16px;">
                <div style="display: flex; align-items: center; gap: 12px;">
                  <img src="assets/logo.jpg" alt="PUJOLS Servicios" class="invoice-logo-img" style="height:68px; width:auto; object-fit:contain;">
                  <div>
                    <div style="font-size: 15px; font-weight: 800; color: #0A2540;">${this.escapeHtml(empresa.nombre)}</div>
                    <div style="font-size: 11px; color: #64748B;">${this.escapeHtml(empresa.subtitulo || 'AIRE Y REFRIGERACIÓN')}</div>
                  </div>
                </div>
                <div style="text-align:right;">
                  <div style="font-size:20px; font-weight:800; color:#0A2540;">COTIZACIÓN</div>
                  <div style="font-size:14px; font-weight:700; color:#00AEEF;">No. ${cot.numero}</div>
                  <div style="font-size:12px; color:#64748B;">Fecha: ${cot.fecha} • Válida por ${cot.validezDias || 15} días</div>
                  <span style="display:inline-block; margin-top:4px; padding:3px 10px; border-radius:12px; font-size:11px; font-weight:700; background:#E0F2FE; color:#0369A1;">
                    Estado: ${cot.estado}
                  </span>
                </div>
              </div>

              <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:16px; font-size:12.5px; background:#F8FAFC; padding:12px; border-radius:8px;">
                <div>
                  <strong style="color:#64748B; font-size:10.5px; display:block; margin-bottom:4px;">EMISOR:</strong>
                  <strong style="color:#0A2540; font-size:13.5px;">${this.escapeHtml(empresa.nombre)}</strong><br>
                  <span>RNC: ${this.escapeHtml(empresa.rnc || '1-32-45678-9')}</span><br>
                  <span>Tel / WhatsApp: 829-725-4450</span><br>
                  <span>Técnico: George Pujols</span>
                </div>
                <div>
                  <strong style="color:#64748B; font-size:10.5px; display:block; margin-bottom:4px;">COTIZADO A:</strong>
                  <strong style="color:#0A2540; font-size:13.5px;">${this.escapeHtml(cot.clienteNombre)}</strong><br>
                  <span>Tel: ${this.escapeHtml(datosCli.telefono || 'N/A')}</span><br>
                  <span>Dirección: ${this.escapeHtml(datosCli.direccion || 'Santo Domingo, RD')}</span>
                </div>
              </div>

              <table class="invoice-table" style="width:100%; border-collapse:collapse; margin-bottom:16px; font-size:12.5px;">
                <thead>
                  <tr style="background:#0A2540; color:#FFFFFF;">
                    <th style="padding:8px 10px; text-align:left;">${this.escapeHtml((cot.colTitulo || 'Servicio / Equipo').toUpperCase())}</th>
                    <th style="padding:8px 10px; text-align:center;">CANT.</th>
                    <th style="padding:8px 10px; text-align:right;">PRECIO UNIT.</th>
                    <th style="padding:8px 10px; text-align:right;">TOTAL</th>
                  </tr>
                </thead>
                <tbody>
                  ${(cot.items || []).map(item => `
                    <tr style="border-bottom:1px solid #E2E8F0;">
                      <td style="padding:10px;">
                        <strong style="color:#0A2540;">${this.escapeHtml(item.nombre)}</strong>
                        ${item.nota ? `<div style="font-size:11.5px; color:#475569; margin-top:3px; background:#F8FAFC; padding:4px 8px; border-left:2px solid #00AEEF; border-radius:4px;">📝 ${this.escapeHtml(item.nota)}</div>` : ''}
                      </td>
                      <td style="padding:10px; text-align:center;">${item.cantidad || 1}</td>
                      <td style="padding:10px; text-align:right;">RD$ ${(Number(item.precioUnitario) || 0).toLocaleString('en-US')}</td>
                      <td style="padding:10px; text-align:right; font-weight:700;">RD$ ${(Number(item.total) || 0).toLocaleString('en-US')}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>

              ${cot.notasGenerales ? `
                <div style="background:#FFFBEB; border:1px solid #FDE68A; border-radius:8px; padding:10px 12px; font-size:12px; color:#92400E; margin-bottom:14px;">
                  <strong>Condiciones / Notas generales:</strong> ${this.escapeHtml(cot.notasGenerales)}
                </div>
              ` : ''}

              <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; margin-bottom:14px; font-size:13px;">
                <div>Subtotal: <strong>RD$ ${(Number(cot.subtotal) || 0).toLocaleString('en-US')}</strong></div>
                <div>Descuento: <strong>RD$ ${(Number(cot.descuento) || 0).toLocaleString('en-US')}</strong></div>
                <div style="font-size:17px; font-weight:800; color:#0A2540; border-top:2px solid #0A2540; padding-top:4px;">
                  TOTAL COTIZADO: RD$ ${(Number(cot.total) || 0).toLocaleString('en-US')}
                </div>
              </div>

              <div style="border-top:1px dashed #CBD5E1; padding-top:10px; font-size:11.5px; color:#64748B; text-align:center;">
                PUJOLS Servicios • Aire y Refrigeración • Tel / WhatsApp: <strong>829-725-4450</strong> • Instagram: <strong>@pujols_servicios</strong>
              </div>
            </div>
          </div>

          <div class="modal-footer no-print" style="padding:12px 18px; border-top:1px solid #E2E8F0; background:#F8FAFC; display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn" style="background:#25D366; color:#FFFFFF; border-color:#25D366; font-weight:700;" onclick="CotizacionesModule.compartirWhatsApp('${cot.numero}')">
              💬 Enviar por WhatsApp
            </button>
            <button type="button" class="btn btn-primary" onclick="CotizacionesModule.printQuote()">
              🖨️ Imprimir / PDF
            </button>
            ${cot.estado !== 'Convertida' ? `
              <button type="button" class="btn btn-outline" style="border-color:#0284C7; color:#0284C7; font-weight:700;" onclick="CotizacionesModule.openConvertModal('${cot.numero}')">
                🔧 Pasar a Servicio
              </button>
            ` : ''}
            <button type="button" class="btn btn-outline" onclick="CotizacionesModule.closePreview(); CotizacionesModule.openBuilderModal('${cot.numero}')">
              ✏️ Editar
            </button>
            <button type="button" class="btn btn-outline" onclick="CotizacionesModule.closePreview()">
              Cerrar
            </button>
          </div>
        </div>
      `;

      document.body.appendChild(modal);
      document.body.style.overflow = 'hidden';
    } catch (err) {
      console.error('Error abriendo vista previa de cotización:', err);
      alert('Inconveniente al abrir cotización: ' + err.message);
    }
  },

  closePreview() {
    this.currentPreviewNumero = null;
    const modal = document.getElementById('modalVisorCotizacion');
    if (modal) modal.remove();
    document.body.style.overflow = '';
  },

  compartirWhatsApp(numero) {
    const cot = window.store.getCotizaciones().find(c => c && c.numero === numero);
    if (!cot) return;

    const datosCli = this.resolveClienteCotizacion(cot);
    const nombreCliente = cot.clienteNombre || 'Cliente';
    const tratamiento = nombreCliente.includes('&') || nombreCliente.toLowerCase().includes('s.r.l') || nombreCliente.toLowerCase().includes('constructora')
      ? 'Estimados señores de'
      : 'Estimado/a Sr./Sra.';

    const itemsDetalle = (cot.items || []).map((i, idx) => {
      const cantTxt = i.cantidad > 1 ? `${i.cantidad}x ` : '';
      const notaTxt = i.nota ? `\n   _Nota: ${i.nota}_` : '';
      return `${idx + 1}. *${cantTxt}${i.nombre}* — RD$ ${(Number(i.total) || 0).toLocaleString('en-US')}${notaTxt}`;
    }).join('\n');

    const descLine = (Number(cot.descuento) || 0) > 0
      ? `📉 *Descuento:* RD$ ${Number(cot.descuento).toLocaleString('en-US')}\n`
      : '';
    const notasGen = cot.notasGenerales ? `\n📌 *Condiciones:* ${cot.notasGenerales}\n` : '';

    const msg = `${tratamiento} *${nombreCliente}*, reciba un cordial saludo de *PUJOLS Servicios* (Aire y Refrigeración).\n\n` +
      `📋 *COTIZACIÓN DE SERVICIOS*\n` +
      `📄 *No.:* ${cot.numero}\n` +
      `📅 *Fecha:* ${cot.fecha} (Válida por ${cot.validezDias || 15} días)\n\n` +
      `🔧 *Detalle de Servicios Cotizados:*\n${itemsDetalle}\n` +
      `${notasGen}\n` +
      `${descLine}` +
      `💰 *TOTAL COTIZADO:* *RD$ ${(Number(cot.total) || 0).toLocaleString('en-US')}*\n\n` +
      `👨‍🔧 *Técnico:* George Pujols\n` +
      `📞 *Tel / WhatsApp:* 829-725-4450\n\n` +
      `Si desea aprobar esta cotización para agendar su servicio, solo respóndanos por aquí. ¡Gracias por confiar en *PUJOLS Servicios*!`;

    let waUrl = '';
    if (datosCli.tieneTelefonoCliente && window.PhoneUtil) {
      waUrl = window.PhoneUtil.buildWhatsAppUrl(datosCli.whatsapp || datosCli.telefono, msg);
    } else if (datosCli.tieneTelefonoCliente) {
      const digits = (datosCli.whatsapp || datosCli.telefono).replace(/\D/g, '');
      waUrl = `https://wa.me/1${digits}?text=${encodeURIComponent(msg)}`;
    } else {
      waUrl = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    }

    if (cot.estado === 'Pendiente') {
      window.store.cambiarEstadoCotizacion(cot.numero, 'Enviada');
      const container = document.getElementById('view-cotizaciones');
      if (container) this.render(container);
    }

    if (window.PhoneUtil && window.PhoneUtil.openWhatsAppUrl) {
      window.PhoneUtil.openWhatsAppUrl(waUrl);
    } else {
      window.open(waUrl, '_blank');
    }
  },

  buildQuotePdfBlob(cot, empresa, datosCli) {
    const toWinAnsi = (str) => {
      const s = String(str || '')
        .replace(/[\u2013\u2014]/g, '-')
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/\u2022/g, '*');
      let out = '';
      for (let i = 0; i < s.length; i++) {
        const code = s.charCodeAt(i);
        if (code === 0x28 || code === 0x29 || code === 0x5C) out += '\\' + s[i];
        else if (code >= 0x20 && code <= 0xFF) out += s[i];
        else out += ' ';
      }
      return out;
    };

    const wrapText = (text, maxChars) => {
      const paragraphs = String(text || '').replace(/\r/g, '').split('\n');
      const lines = [];
      paragraphs.forEach(p => {
        const words = p.trim().split(/\s+/).filter(Boolean);
        if (words.length === 0) return;
        let current = '';
        words.forEach(w => {
          if (w.length > maxChars) {
            if (current) { lines.push(current); current = ''; }
            for (let i = 0; i < w.length; i += maxChars) {
              lines.push(w.slice(i, i + maxChars));
            }
          } else if (!current) {
            current = w;
          } else if ((current.length + 1 + w.length) <= maxChars) {
            current += ' ' + w;
          } else {
            lines.push(current);
            current = w;
          }
        });
        if (current) lines.push(current);
      });
      return lines;
    };

    const pages = [[]];
    let curPage = pages[0];
    const addCmd = (c) => curPage.push(c);
    const textAt = (font, size, x, yPos, txt, rgb = '0.04 0.15 0.25') => {
      addCmd(`${rgb} rg BT /${font} ${size} Tf ${x} ${yPos} Td (${toWinAnsi(txt)}) Tj ET`);
    };
    const drawFooter = () => {
      addCmd('0.88 0.91 0.94 RG 1 w 40 64 m 572 64 l S');
      textAt('F1', 9, 56, 46, 'Tel / WhatsApp: 829-725-4450  |  Instagram: @pujols_servicios  |  Técnico: George Pujols', '0.28 0.33 0.41');
    };
    const newPage = () => {
      drawFooter();
      curPage = [];
      pages.push(curPage);
      textAt('F2', 11, 56, 754, `${empresa.nombre || 'PUJOLS Servicios'} - Cotización No. ${cot.numero || ''} (Continuación)`, '0.04 0.15 0.25');
      addCmd('0.88 0.91 0.94 RG 1 w 40 744 m 572 744 l S');
      return 722;
    };

    // Cabecera página 1
    addCmd('0.039 0.145 0.251 rg 40 700 532 72 re f');
    textAt('F2', 20, 56, 742, empresa.nombre || 'PUJOLS Servicios', '1 1 1');
    textAt('F1', 10, 56, 724, `${empresa.subtitulo || 'AIRE Y REFRIGERACIÓN'} - Servicio confiable, equipos en buenas manos`, '0.75 0.90 1');
    textAt('F2', 16, 415, 742, 'COTIZACIÓN', '1 1 1');
    textAt('F2', 12, 415, 724, `No. ${cot.numero || ''}`, '0 0.68 0.94');

    textAt('F1', 10, 56, 680, `Fecha: ${cot.fecha || ''}  (Válida por ${cot.validezDias || 15} días)`, '0.28 0.33 0.41');
    textAt('F2', 10, 415, 680, `Estado: ${cot.estado || 'Pendiente'}`, '0.01 0.41 0.63');
    addCmd('0.88 0.91 0.94 RG 1 w 40 668 m 572 668 l S');

    textAt('F2', 9, 56, 648, 'EMISOR:', '0.39 0.45 0.55');
    textAt('F2', 11, 56, 633, empresa.nombre || 'PUJOLS Servicios');
    textAt('F1', 9.5, 56, 619, 'Tel / WhatsApp: 829-725-4450', '0.28 0.33 0.41');
    textAt('F1', 9.5, 56, 606, 'Técnico: George Pujols', '0.28 0.33 0.41');

    textAt('F2', 9, 320, 648, 'COTIZADO A:', '0.39 0.45 0.55');
    textAt('F2', 11, 320, 633, (cot.clienteNombre || 'Cliente').slice(0, 40));
    textAt('F1', 9.5, 320, 619, `Tel: ${datosCli.telefono || 'N/A'}`, '0.28 0.33 0.41');
    const dirLines = wrapText(`Dir: ${datosCli.direccion || 'Santo Domingo, RD'}`, 44);
    let dirY = 606;
    dirLines.forEach(dl => {
      textAt('F1', 9, 320, dirY, dl, '0.28 0.33 0.41');
      dirY -= 11;
    });

    let y = Math.min(560, dirY - 8);
    addCmd(`0.039 0.145 0.251 rg 40 ${y} 532 24 re f`);
    const colHeader = ((cot.colTitulo || 'Servicio / Equipo').trim() || 'Servicio / Equipo').toUpperCase().slice(0, 36);
    textAt('F2', 9.5, 52, y + 8, colHeader, '1 1 1');
    textAt('F2', 9.5, 355, y + 8, 'CANT.', '1 1 1');
    textAt('F2', 9.5, 415, y + 8, 'PRECIO', '1 1 1');
    textAt('F2', 9.5, 500, y + 8, 'TOTAL', '1 1 1');
    y -= 20;

    // Todos los ítems con ajuste automático de líneas completo (sin cortar notas ni nombres)
    (cot.items || []).forEach(item => {
      const nameLines = wrapText(item.nombre || 'Servicio', 48);
      const noteLines = item.nota ? wrapText(`Nota: ${item.nota}`, 74) : [];
      const neededHeight = (nameLines.length * 13) + (noteLines.length * 11) + 16;
      if (y - neededHeight < 95) {
        y = newPage();
      }

      const startY = y;
      textAt('F1', 10, 365, startY, String(item.cantidad || 1));
      textAt('F1', 10, 415, startY, `RD$ ${Number(item.precioUnitario || 0).toLocaleString('en-US')}`);
      textAt('F2', 10, 500, startY, `RD$ ${Number(item.total || 0).toLocaleString('en-US')}`);

      nameLines.forEach(nl => {
        textAt('F2', 10, 52, y, nl);
        y -= 13;
      });
      noteLines.forEach(tl => {
        textAt('F1', 8.5, 56, y, tl, '0.28 0.33 0.41');
        y -= 11;
      });

      addCmd(`0.89 0.91 0.94 RG 0.5 w 40 ${y - 2} m 572 ${y - 2} l S`);
      y -= 14;
    });

    // Notas generales completas si existen
    if (cot.notasGenerales && String(cot.notasGenerales).trim()) {
      const genLines = wrapText(`Condiciones / Notas generales: ${cot.notasGenerales}`, 88);
      if (y - (genLines.length * 12) - 20 < 95) {
        y = newPage();
      }
      y -= 4;
      genLines.forEach(gl => {
        textAt('F1', 9, 52, y, gl, '0.45 0.25 0.05');
        y -= 12;
      });
      y -= 6;
    }

    if (y - 75 < 95) {
      y = newPage();
    }

    y -= 6;
    textAt('F1', 10, 385, y, `Subtotal: RD$ ${Number(cot.subtotal || 0).toLocaleString('en-US')}`, '0.28 0.33 0.41');
    y -= 15;
    textAt('F1', 10, 385, y, `Descuento: RD$ ${Number(cot.descuento || 0).toLocaleString('en-US')}`, '0.28 0.33 0.41');
    y -= 22;
    addCmd(`0.94 0.97 1 rg 365 ${y - 8} 207 24 re f`);
    textAt('F2', 12.5, 375, y, `TOTAL: RD$ ${Number(cot.total || 0).toLocaleString('en-US')}`, '0.039 0.145 0.251');

    drawFooter();

    // Construir PDF multipágina válido
    const objects = [];
    const pageCount = pages.length;
    const pagesObjNum = 2;
    const f1ObjNum = 3;
    const f2ObjNum = 4;

    objects.push(`1 0 obj\n<< /Type /Catalog /Pages ${pagesObjNum} 0 R >>\nendobj\n`);
    const kidRefs = [];
    for (let i = 0; i < pageCount; i++) {
      kidRefs.push(`${5 + i * 2} 0 R`);
    }
    objects.push(`${pagesObjNum} 0 obj\n<< /Type /Pages /Kids [${kidRefs.join(' ')}] /Count ${pageCount} >>\nendobj\n`);
    objects.push(`${f1ObjNum} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`);
    objects.push(`${f2ObjNum} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`);

    pages.forEach((pCmds, idx) => {
      const pageObjNum = 5 + idx * 2;
      const contentObjNum = pageObjNum + 1;
      const streamStr = pCmds.join('\n');
      objects.push(`${pageObjNum} 0 obj\n<< /Type /Page /Parent ${pagesObjNum} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${f1ObjNum} 0 R /F2 ${f2ObjNum} 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`);
      objects.push(`${contentObjNum} 0 obj\n<< /Length ${streamStr.length} >>\nstream\n${streamStr}\nendstream\nendobj\n`);
    });

    let pdfStr = '%PDF-1.4\n';
    const offsets = [0];
    objects.forEach(obj => {
      offsets.push(pdfStr.length);
      pdfStr += obj;
    });
    const xrefPos = pdfStr.length;
    pdfStr += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      pdfStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdfStr += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

    const bytes = new Uint8Array(pdfStr.length);
    for (let i = 0; i < pdfStr.length; i++) bytes[i] = pdfStr.charCodeAt(i) & 0xFF;
    return new Blob([bytes], { type: 'application/pdf' });
  },

  async printQuote() {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isStandalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);

    if (isIOS && isStandalone && this.currentPreviewNumero) {
      try {
        const cot = window.store.getCotizaciones().find(c => c && c.numero === this.currentPreviewNumero);
        if (cot) {
          const empresa = window.store.getEmpresa ? window.store.getEmpresa() : { nombre: 'PUJOLS Servicios' };
          const datosCli = this.resolveClienteCotizacion(cot);
          const pdfBlob = this.buildQuotePdfBlob(cot, empresa, datosCli);
          const fileName = `Cotizacion-${cot.numero}.pdf`;
          const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });

          if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
            await navigator.share({
              title: `Cotización ${cot.numero} - PUJOLS Servicios`,
              text: `Cotización para ${cot.clienteNombre || 'Cliente'}`,
              files: [pdfFile]
            });
            return;
          }
          const url = URL.createObjectURL(pdfBlob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        console.warn('Aviso al generar PDF de cotización en iOS:', err);
      }
    }
    window.print();
  },

  openConvertModal(numero) {
    const cot = window.store.getCotizaciones().find(c => c && c.numero === numero);
    if (!cot) return;

    const modalId = 'modalConvertirCotizacion';
    let modal = document.getElementById(modalId);
    if (!modal) {
      modal = document.createElement('div');
      modal.id = modalId;
      modal.className = 'modal-backdrop';
      modal.style.zIndex = '1100';
      document.body.appendChild(modal);
    }

    const todayISO = window.DateUtil ? window.DateUtil.getISODate() : new Date().toISOString().split('T')[0];
    const firstCat = (cot.items && cot.items[0] && cot.items[0].categoria) ? cot.items[0].categoria : 'Instalación';
    const tipoDefault = ['Mantenimiento', 'Reparación', 'Instalación'].includes(firstCat) ? firstCat : 'Instalación';

    modal.innerHTML = `
      <div class="modal-content" style="max-width: 480px;">
        <div class="modal-header">
          <h3 class="modal-title">🔧 Pasar Cotización a Servicio</h3>
          <button class="modal-close-btn" onclick="App.closeModal('${modalId}')">
            <span class="icon"><svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg></span>
          </button>
        </div>
        <form onsubmit="CotizacionesModule.confirmConvertToService(event, '${cot.numero}')">
          <div class="modal-body">
            <div style="background: #F0F9FF; border: 1px solid #BAE6FD; border-radius: 8px; padding: 10px 12px; margin-bottom: 14px; font-size: 12.5px; color: #0369A1;">
              Se creará una <strong>Orden Pendiente</strong> en <strong>Servicios</strong> para <strong>${this.escapeHtml(cot.clienteNombre)}</strong> por <strong>RD$ ${(Number(cot.total) || 0).toLocaleString('en-US')}</strong>.
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Tipo de Servicio:</label>
                <select id="convTipo" class="form-select">
                  <option value="Instalación" ${tipoDefault === 'Instalación' ? 'selected' : ''}>Instalación</option>
                  <option value="Mantenimiento" ${tipoDefault === 'Mantenimiento' ? 'selected' : ''}>Mantenimiento</option>
                  <option value="Reparación" ${tipoDefault === 'Reparación' ? 'selected' : ''}>Reparación</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Técnico:</label>
                <select id="convTecnico" class="form-select">
                  <option value="George Pujols">George Pujols</option>
                  <option value="David Pujols">David Pujols</option>
                </select>
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Fecha Programada:</label>
                <input type="date" id="convFecha" class="form-input" value="${todayISO}" required>
              </div>
              <div class="form-group">
                <label class="form-label">Hora:</label>
                <input type="time" id="convHora" class="form-input" value="09:00" required>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" onclick="App.closeModal('${modalId}')">Cancelar</button>
            <button type="submit" class="btn btn-primary">✅ Crear Orden de Servicio</button>
          </div>
        </form>
      </div>
    `;
    App.openModal(modalId);
  },

  confirmConvertToService(event, numero) {
    event.preventDefault();
    const tipo = document.getElementById('convTipo')?.value || 'Instalación';
    const tecnico = document.getElementById('convTecnico')?.value || 'George Pujols';
    const fecha = document.getElementById('convFecha')?.value;
    const hora = document.getElementById('convHora')?.value || '09:00';

    const res = window.store.convertirCotizacionAServicio(numero, { tipo, tecnico, fecha, hora });
    App.closeModal('modalConvertirCotizacion');
    this.closePreview();

    if (res && res.servicio) {
      const container = document.getElementById('view-cotizaciones');
      if (container) this.render(container);
      alert(`✅ ¡Cotización ${numero} convertida en la Orden ${res.servicio.ordenId}!\n\nAhora aparece en Servicios → Órdenes Pendientes.`);
      App.navigate('servicios');
    }
  },

  confirmDelete(numero) {
    if (confirm(`¿Está seguro de eliminar la cotización ${numero}?`)) {
      window.store.deleteCotizacion(numero);
      this.closePreview();
      const container = document.getElementById('view-cotizaciones');
      if (container) this.render(container);
    }
  }
};

window.CotizacionesModule = CotizacionesModule;
