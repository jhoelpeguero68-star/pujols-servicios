// PUJOLS Servicios - Módulo Servicios, Agenda y Órdenes de Trabajo

const ServiciosModule = {
  currentTab: 'agenda', // 'agenda' | 'ordenes' | 'historial'
  currentDateObj: new Date(),

  getSelectedDateText() {
    return window.DateUtil ? window.DateUtil.getFormatDateText(this.currentDateObj) : 'Hoy';
  },

  render(container) {
    if (!container) return;

    try {
      const servicios = (window.store && window.store.getServicios) ? (window.store.getServicios() || []) : [];
      const pendientes = servicios.filter(s => s && s.estado !== 'Completado' && s.estado !== 'Cancelado');
      const dados = servicios.filter(s => s && s.estado === 'Completado');

      container.innerHTML = `
        <!-- Cabecera de Servicios -->
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 12px;">
          <div>
            <h2 style="font-size: 22px; font-weight: 800; color: var(--color-primary);">Servicios, agenda y órdenes</h2>
            <p style="font-size: 13px; color: var(--text-muted); margin-top: 2px;">Órdenes pendientes separadas de los servicios ya realizados</p>
          </div>
          <button class="btn btn-primary" onclick="App.openModal('modalNuevaOrden')">
            <span class="icon">
              <svg viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>
            </span>
            + Nueva orden de servicio
          </button>
        </div>

        <!-- Pestañas y Selector de Fecha -->
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 14px;">
          <div class="tabs-container">
            <button class="tab-btn ${this.currentTab === 'agenda' ? 'active' : ''}" onclick="ServiciosModule.setTab('agenda')">
              Agenda (${pendientes.length})
            </button>
            <button class="tab-btn ${this.currentTab === 'ordenes' ? 'active' : ''}" onclick="ServiciosModule.setTab('ordenes')">
              Órdenes Pendientes (${pendientes.length})
            </button>
            <button class="tab-btn ${this.currentTab === 'historial' ? 'active' : ''}" onclick="ServiciosModule.setTab('historial')">
              Servicios Dados (${dados.length})
            </button>
          </div>

          <!-- Selector de Día Navegable -->
          <div style="display: flex; align-items: center; gap: 8px; background: #FFFFFF; border: 1px solid var(--border-color); border-radius: var(--radius-full); padding: 4px 12px; box-shadow: var(--shadow-xs);">
            <button class="btn btn-icon btn-sm btn-outline" style="border: none; width: 28px; height: 28px;" onclick="ServiciosModule.changeDate(-1)">
              <span class="icon" style="width: 16px; height: 16px;"><svg viewBox="0 0 24 24"><path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg></span>
            </button>
            <span style="font-size: 13px; font-weight: 700; color: var(--color-primary); min-width: 130px; text-align: center;">
              📅 ${this.getSelectedDateText()}
            </span>
            <button class="btn btn-icon btn-sm btn-outline" style="border: none; width: 28px; height: 28px;" onclick="ServiciosModule.changeDate(1)">
              <span class="icon" style="width: 16px; height: 16px;"><svg viewBox="0 0 24 24"><path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/></svg></span>
            </button>
          </div>
        </div>

        <!-- Contenido según la pestaña activa -->
        <div id="serviciosTabContent">
          ${this.renderTabContent(servicios)}
        </div>
      `;
    } catch (err) {
      console.error('Error renderizando servicios:', err);
      container.innerHTML = `
        <div class="card" style="text-align: center; padding: 40px 20px;">
          <p style="color: #EF4444; font-weight: 700; margin-bottom: 8px;">Ocurrió un inconveniente al cargar los servicios.</p>
          <p style="color: var(--text-muted); font-size: 13px; margin-bottom: 16px;">${err.message || ''}</p>
          <button class="btn btn-primary btn-sm" onclick="App.refreshCurrentScreen()">Reintentar</button>
        </div>
      `;
    }
  },

  renderTabContent(servicios) {
    if (this.currentTab === 'agenda') {
      return this.renderAgenda(servicios);
    } else if (this.currentTab === 'ordenes') {
      return this.renderOrdenes(servicios);
    } else {
      return this.renderHistorial(servicios);
    }
  },

  renderAgenda(servicios) {
    // Mostrar únicamente órdenes pendientes (Programado / En proceso), nunca servicios ya completados
    const pendientes = (servicios || []).filter(s => s && s.estado !== 'Completado' && s.estado !== 'Cancelado');
    const selectedISO = window.DateUtil ? window.DateUtil.getISODate(this.currentDateObj) : '';
    const delDia = pendientes.filter(s => {
      const parsed = window.DateUtil && window.DateUtil.parseDate ? window.DateUtil.parseDate(s.fecha || s.fechaFormato) : null;
      if (!parsed) return false;
      const iso = `${parsed.year}-${String(parsed.month).padStart(2, '0')}-${String(parsed.day).padStart(2, '0')}`;
      return iso === selectedISO;
    });
    const agendaItems = delDia.length > 0 ? delDia : pendientes;

    return `
      <div class="list-container">
        ${pendientes.length > 0 && delDia.length === 0 ? `
          <div style="background: #F0F9FF; border: 1px solid #BAE6FD; border-radius: var(--radius-md); padding: 10px 14px; font-size: 12.5px; color: #0369A1; margin-bottom: 6px;">
            ℹ️ No hay visitas específicamente para el <strong>${this.getSelectedDateText()}</strong>. Mostrando todas las <strong>${pendientes.length} órdenes pendientes</strong>.
          </div>
        ` : ''}
        ${agendaItems.length === 0 ? `
          <div class="card" style="text-align: center; padding: 48px 20px;">
            <span style="font-size: 40px; display: block; margin-bottom: 12px;">📅</span>
            <h3 style="font-size: 17px; font-weight: 700; color: var(--color-primary); margin-bottom: 6px;">No hay órdenes pendientes en agenda</h3>
            <p style="font-size: 14px; color: var(--text-muted); max-width: 460px; margin: 0 auto 20px auto;">
              Programa una visita técnica, instalación o mantenimiento preventivo. Los servicios completados se muestran en "Servicios Dados".
            </p>
            <button class="btn btn-primary" onclick="App.openModal('modalNuevaOrden')">
              <span class="icon"><svg viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg></span>
              + Crear Orden de Servicio
            </button>
          </div>
        ` : `
          ${agendaItems.map(item => {
            let badgeClass = 'badge-programado';
            if (item.estado === 'En proceso') badgeClass = 'badge-en-proceso';

            return `
              <div class="service-item-card">
                <div class="service-item-time">
                  ${item.hora}
                </div>
                <div class="service-item-content">
                  <div class="service-item-title">${item.titulo}</div>
                  <div class="service-item-client">
                    📅 ${item.fechaFormato || item.fecha} &nbsp;•&nbsp; 👤 ${item.clienteNombre} &nbsp;•&nbsp; 🔧 Técnico: ${item.tecnico}
                  </div>
                </div>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <span class="badge ${badgeClass}">${item.estado}</span>
                  <button class="btn btn-outline btn-sm" onclick="ServiciosModule.verDetalleOrden('${item.id}')">
                    Ver orden
                  </button>
                </div>
              </div>
            `;
          }).join('')}
          <div style="margin-top: 24px; text-align: center;">
            <button class="btn btn-primary btn-lg" onclick="App.openModal('modalNuevaOrden')">
              + Nueva orden de servicio
            </button>
          </div>
        `}
      </div>
    `;
  },

  renderOrdenes(servicios) {
    // Solo órdenes pendientes (Programado o En proceso) - separadas de Servicios Dados
    const ordenesPendientes = (servicios || []).filter(s => s && s.estado !== 'Completado' && s.estado !== 'Cancelado');

    if (ordenesPendientes.length === 0) {
      return `
        <div class="card" style="text-align: center; padding: 48px 20px;">
          <span style="font-size: 40px; display: block; margin-bottom: 12px;">🔧</span>
          <h3 style="font-size: 17px; font-weight: 700; color: var(--color-primary); margin-bottom: 6px;">No hay órdenes pendientes</h3>
          <p style="font-size: 14px; color: var(--text-muted); max-width: 460px; margin: 0 auto 20px auto;">
            Todas tus órdenes pendientes aparecerán aquí. Cuando marques una como "Completado", pasará automáticamente a "Servicios Dados".
          </p>
          <button class="btn btn-primary" onclick="App.openModal('modalNuevaOrden')">
            <span class="icon"><svg viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg></span>
            + Crear Orden Pendiente
          </button>
        </div>
      `;
    }

    return `
      <div style="display: flex; flex-direction: column; gap: 14px;">
        ${ordenesPendientes.map(s => `
          <div class="card" style="padding: 18px 20px;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; flex-wrap: wrap; gap: 8px;">
              <div>
                <span style="font-size: 11px; font-weight: 700; color: var(--color-secondary-blue); background: #E0F2FE; padding: 2px 8px; border-radius: var(--radius-sm);">
                  ${s.ordenId}
                </span>
                <span style="font-size: 11px; font-weight: 700; color: #92400E; background: #FEF3C7; padding: 2px 8px; border-radius: var(--radius-sm); margin-left: 6px;">
                  Pendiente
                </span>
                <h3 style="font-size: 16px; font-weight: 700; color: var(--color-primary); margin-top: 4px;">
                  ${s.titulo}
                </h3>
                <div style="font-size: 12.5px; color: var(--text-muted);">
                  Cliente: <strong>${s.clienteNombre}</strong> &nbsp;•&nbsp; Equipo: <strong>${s.equipoNombre}</strong>
                </div>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                <select class="form-select" style="padding: 4px 8px; font-size: 12px; width: auto;" onchange="ServiciosModule.cambiarEstado('${s.id}', this.value)">
                  <option value="Programado" ${s.estado === 'Programado' ? 'selected' : ''}>Programado</option>
                  <option value="En proceso" ${s.estado === 'En proceso' ? 'selected' : ''}>En proceso</option>
                  <option value="Completado" ${s.estado === 'Completado' ? 'selected' : ''}>Completado (Mover a Servicios Dados)</option>
                  <option value="Cancelado" ${s.estado === 'Cancelado' ? 'selected' : ''}>Cancelado</option>
                </select>
              </div>
            </div>

            <p style="font-size: 13px; color: var(--text-main); background: #F8FAFC; padding: 10px 14px; border-radius: var(--radius-md); border-left: 3px solid var(--color-accent); margin-bottom: 12px;">
              ${s.descripcion}
            </p>

            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; font-size: 12.5px; color: var(--text-muted);">
              <div>
                📅 ${s.fechaFormato} a las ${s.hora} &nbsp;|&nbsp; 👨‍🔧 ${s.tecnico}
              </div>
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <strong style="font-size: 15px; color: var(--color-primary);">RD$ ${Number(s.costo || 0).toLocaleString('en-US')}</strong>
                <button class="btn btn-sm btn-outline" style="border-color: #25D366; color: #15803D;" onclick="ServiciosModule.enviarWhatsAppCita('${s.id}')" title="Enviar confirmación de cita por WhatsApp">
                  💬 WhatsApp
                </button>
                <button class="btn btn-sm btn-primary" onclick="ServiciosModule.facturarOrden('${s.id}')">
                  Facturar
                </button>
                <button type="button" class="btn btn-sm btn-outline" style="border-color: var(--color-primary); color: var(--color-primary);" onclick="ServiciosModule.openEditModal('${s.id}')" title="Modificar orden">
                  ✏️
                </button>
                <button type="button" class="btn btn-sm btn-outline" style="border-color: #EF4444; color: #EF4444;" onclick="ServiciosModule.confirmDelete('${s.id}')" title="Eliminar orden">
                  🗑️
                </button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  },

  renderHistorial(servicios) {
    // Únicamente servicios completados (dados) - nunca órdenes pendientes ni programadas
    const terminados = (servicios || []).filter(s => s && s.estado === 'Completado');
    const cancelados = (servicios || []).filter(s => s && s.estado === 'Cancelado');

    return `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Servicios Dados (Completados)</div>
          <span style="font-size: 12px; color: var(--text-muted);">${terminados.length} servicio(s) realizado(s)</span>
        </div>
        <div class="list-container">
          ${terminados.length === 0 ? `
            <div style="text-align: center; padding: 36px 16px; color: var(--text-muted);">
              <p style="font-size: 14px;">No hay servicios completados todavía. Las órdenes pendientes permanecen en "Órdenes Pendientes" hasta que se completen.</p>
            </div>
          ` : terminados.map(s => `
            <div style="padding: 12px 14px; border-bottom: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; font-size: 13px; flex-wrap: wrap; gap: 10px;">
              <div>
                <strong style="color: var(--color-primary);">${s.ordenId} - ${s.titulo}</strong>
                <div style="font-size: 12px; color: var(--text-muted);">${s.clienteNombre} &nbsp;•&nbsp; ${s.equipoNombre} &nbsp;•&nbsp; ${s.fechaFormato}</div>
              </div>
              <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                <div style="text-align: right;">
                  <span class="badge badge-completado">Servicio Dado</span>
                  <div style="font-size: 12px; font-weight: 700; color: var(--color-primary); margin-top: 2px;">RD$ ${Number(s.costo || 0).toLocaleString('en-US')}</div>
                </div>
                <button class="btn btn-sm btn-primary" onclick="ServiciosModule.facturarOrden('${s.id}')">Facturar</button>
                <button type="button" class="btn btn-sm btn-outline" onclick="ServiciosModule.openEditModal('${s.id}')" title="Modificar servicio">✏️</button>
                <button type="button" class="btn btn-sm btn-outline" style="border-color: #EF4444; color: #EF4444;" onclick="ServiciosModule.confirmDelete('${s.id}')" title="Eliminar servicio">🗑️</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      ${cancelados.length > 0 ? `
        <div class="card" style="margin-top: 16px;">
          <div class="card-header">
            <div class="card-title" style="color: #991B1B;">Órdenes Canceladas</div>
            <span style="font-size: 12px; color: var(--text-muted);">${cancelados.length}</span>
          </div>
          <div class="list-container">
            ${cancelados.map(s => `
              <div style="padding: 10px 14px; border-bottom: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; font-size: 12.5px;">
                <div>
                  <strong>${s.ordenId} - ${s.titulo}</strong>
                  <div style="font-size: 11.5px; color: var(--text-muted);">${s.clienteNombre} &nbsp;•&nbsp; ${s.fechaFormato}</div>
                </div>
                <div style="display: flex; align-items: center; gap: 8px;">
                  <span class="badge badge-cancelado">Cancelado</span>
                  <button type="button" class="btn btn-sm btn-outline" onclick="ServiciosModule.openEditModal('${s.id}')" title="Modificar">✏️</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    `;
  },

  setTab(tab) {
    this.currentTab = tab;
    const container = document.getElementById('view-servicios');
    if (container) this.render(container);
  },

  changeDate(direction) {
    this.currentDateObj.setDate(this.currentDateObj.getDate() + direction);
    const container = document.getElementById('view-servicios');
    if (container) this.render(container);
  },

  cambiarEstado(servicioId, nuevoEstado) {
    window.store.updateServicioEstado(servicioId, nuevoEstado);
    const container = document.getElementById('view-servicios');
    if (container) this.render(container);
  },

  verDetalleOrden(servicioId) {
    this.setTab('ordenes');
  },

  facturarOrden(servicioId) {
    const srv = window.store.getServicios().find(s => s.id === servicioId);
    if (!srv) return;
    App.openModal('modalGenerarFactura', {
      clienteId: srv.clienteId,
      monto: srv.costo,
      concepto: srv.descripcion
    });
  },

  enviarWhatsAppCita(servicioId) {
    const srv = window.store.getServicios().find(s => s.id === servicioId);
    if (!srv) return;
    const cliente = window.store.getClienteById(srv.clienteId);
    const phone = cliente ? (cliente.whatsapp || cliente.telefono) : '829-725-4450';
    const tratamiento = srv.clienteNombre.includes('&') || srv.clienteNombre.toLowerCase().includes('s.r.l') || srv.clienteNombre.toLowerCase().includes('constructora')
      ? 'Estimados señores de'
      : 'Estimado/a Sr./Sra.';
    const msg = `${tratamiento} ${srv.clienteNombre}, reciba un cordial saludo de PUJOLS Servicios.\n\nLe confirmamos su cita de servicio técnico programada:\n📅 Fecha: ${srv.fechaFormato}\n⏰ Hora: ${srv.hora}\n🔧 Trabajo: ${srv.titulo} (${srv.equipoNombre})\n👨‍🔧 Técnico: ${srv.tecnico}\n\nPor favor indíquenos si este horario le resulta conveniente. ¡Gracias por confiar en PUJOLS Servicios!`;
    const waUrl = window.PhoneUtil ? window.PhoneUtil.buildWhatsAppUrl(phone, msg) : `https://wa.me/18297254450?text=${encodeURIComponent(msg)}`;
    if (window.PhoneUtil && window.PhoneUtil.openWhatsAppUrl) {
      window.PhoneUtil.openWhatsAppUrl(waUrl);
    } else {
      window.open(waUrl, '_blank');
    }
  },

  openEditModal(servicioId) {
    const srv = window.store.getServicios().find(s => s.id === servicioId);
    if (!srv) return;

    const modalId = 'modalEditarServicio';
    let modalEl = document.getElementById(modalId);
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = modalId;
      modalEl.className = 'modal-backdrop';
      document.body.appendChild(modalEl);
    }

    modalEl.innerHTML = `
      <div class="modal-content" style="max-width: 520px;">
        <div class="modal-header">
          <h3 class="modal-title">✏️ Modificar Orden de Servicio</h3>
          <button class="modal-close-btn" onclick="App.closeModal('${modalId}')">
            <span class="icon"><svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg></span>
          </button>
        </div>
        <form onsubmit="ServiciosModule.saveEdit('${srv.id}', event)">
          <div class="modal-body">
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Tipo de Servicio:</label>
                <select id="editSrvTipo" class="form-select">
                  <option value="Mantenimiento" ${srv.tipo === 'Mantenimiento' ? 'selected' : ''}>Mantenimiento</option>
                  <option value="Reparación" ${srv.tipo === 'Reparación' ? 'selected' : ''}>Reparación</option>
                  <option value="Instalación" ${srv.tipo === 'Instalación' ? 'selected' : ''}>Instalación</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Estado:</label>
                <select id="editSrvEstado" class="form-select">
                  <option value="Programado" ${srv.estado === 'Programado' ? 'selected' : ''}>Programado</option>
                  <option value="En proceso" ${srv.estado === 'En proceso' ? 'selected' : ''}>En proceso</option>
                  <option value="Completado" ${srv.estado === 'Completado' ? 'selected' : ''}>Completado</option>
                  <option value="Cancelado" ${srv.estado === 'Cancelado' ? 'selected' : ''}>Cancelado</option>
                </select>
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Fecha:</label>
                <input type="date" id="editSrvFecha" class="form-input" value="${srv.fecha || ''}" required>
              </div>
              <div class="form-group">
                <label class="form-label">Hora:</label>
                <input type="time" id="editSrvHora" class="form-input" value="${srv.hora || '09:00'}" required>
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Técnico:</label>
                <select id="editSrvTecnico" class="form-select">
                  <option value="George Pujols" ${srv.tecnico === 'George Pujols' ? 'selected' : ''}>George Pujols (Técnico Senior / PUJOLS)</option>
                  <option value="David Pujols" ${srv.tecnico === 'David Pujols' ? 'selected' : ''}>David Pujols (Refrigeración y A/C)</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Costo Estimado (RD$):</label>
                <input type="number" id="editSrvCosto" class="form-input" value="${srv.costo || 4500}" min="0">
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Descripción del trabajo:</label>
              <textarea id="editSrvDescripcion" class="form-textarea" rows="3">${(srv.descripcion || '').replace(/</g, '&lt;')}</textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" onclick="App.closeModal('${modalId}')">Cancelar</button>
            <button type="submit" class="btn btn-primary">Guardar Cambios</button>
          </div>
        </form>
      </div>
    `;

    App.openModal(modalId);
  },

  saveEdit(servicioId, event) {
    event.preventDefault();
    const tipo = document.getElementById('editSrvTipo').value;
    const estado = document.getElementById('editSrvEstado').value;
    const fecha = document.getElementById('editSrvFecha').value;
    const hora = document.getElementById('editSrvHora').value;
    const tecnico = document.getElementById('editSrvTecnico').value;
    const costo = Number(document.getElementById('editSrvCosto').value) || 0;
    const descripcion = document.getElementById('editSrvDescripcion').value.trim();

    window.store.updateServicio(servicioId, {
      tipo,
      estado,
      fecha,
      hora,
      tecnico,
      costo,
      descripcion
    });

    App.closeModal('modalEditarServicio');
    const container = document.getElementById('view-servicios');
    if (container) this.render(container);
    alert('✅ Orden de servicio actualizada.');
  },

  confirmDelete(servicioId) {
    const srv = window.store.getServicios().find(s => s.id === servicioId);
    if (!srv) return;

    if (confirm(`¿Está seguro de eliminar la orden "${srv.ordenId || srv.id} - ${srv.titulo}"?`)) {
      window.store.deleteServicio(servicioId);
      const container = document.getElementById('view-servicios');
      if (container) this.render(container);
      alert('Orden eliminada.');
    }
  }
};

window.ServiciosModule = ServiciosModule;
