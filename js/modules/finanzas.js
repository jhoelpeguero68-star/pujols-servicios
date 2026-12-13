// PUJOLS Servicios - Módulo Finanzas

const FinanzasModule = {
  currentTab: 'resumen', // 'resumen' | 'ingresos' | 'egresos'
  selectedMonth: null,   // 'YYYY-MM' | 'todos' (por defecto mes actual)
  selectedChartIndex: null,

  getActiveMonth() {
    if (this.selectedMonth) return this.selectedMonth;
    return window.DateUtil ? window.DateUtil.getMonthKey() : new Date().toISOString().slice(0, 7);
  },

  render(container) {
    if (!container) return;

    try {
      const activeMonth = this.getActiveMonth();
      const fin = (window.store && window.store.getFinanzasPorMes)
        ? window.store.getFinanzasPorMes(activeMonth)
        : ((window.store && window.store.getFinanzas) ? window.store.getFinanzas() : { ingresos: 0, egresos: 0, resultadoNeto: 0, transacciones: [], resumenMensual: [], availableMonths: [] });
      const transacciones = fin.transacciones || [];

      const txFiltered = transacciones.filter(t => {
        if (this.currentTab === 'ingresos') return t.tipo === 'Ingreso';
        if (this.currentTab === 'egresos') return t.tipo === 'Egreso';
        return true;
      });

      const availableMonths = Array.isArray(fin.availableMonths) && fin.availableMonths.length > 0
        ? fin.availableMonths
        : [activeMonth];
      const currentMonthKey = window.DateUtil ? window.DateUtil.getMonthKey() : '';
      const resumenMensual = Array.isArray(fin.resumenMensual) ? fin.resumenMensual : [];

      if (this.selectedChartIndex === null && resumenMensual.length > 0) {
        const idxActual = resumenMensual.findIndex(m => m.monthKey === activeMonth);
        this.selectedChartIndex = idxActual !== -1 ? idxActual : resumenMensual.length - 1;
      } else if (this.selectedChartIndex !== null && this.selectedChartIndex >= resumenMensual.length) {
        this.selectedChartIndex = resumenMensual.length > 0 ? resumenMensual.length - 1 : null;
      }

      const rentabilidadPct = fin.ingresos > 0
        ? Math.round((fin.resultadoNeto / fin.ingresos) * 100)
        : 0;

    container.innerHTML = `
      <!-- Cabecera de Finanzas -->
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 12px;">
        <div>
          <h2 style="font-size: 22px; font-weight: 800; color: var(--color-primary);">Finanzas</h2>
          <p style="font-size: 13px; color: var(--text-muted); margin-top: 2px;">Control de ingresos, egresos y rentabilidad operativa</p>
        </div>
        <button class="btn btn-primary" onclick="App.openModal('modalNuevaTransaccion')">
          <span class="icon">
            <svg viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>
          </span>
          + Registrar Movimiento
        </button>
      </div>

      <!-- Pestañas y Rango de Fecha -->
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 14px;">
        <div class="tabs-container">
          <button class="tab-btn ${this.currentTab === 'resumen' ? 'active' : ''}" onclick="FinanzasModule.setTab('resumen')">
            Resumen
          </button>
          <button class="tab-btn ${this.currentTab === 'ingresos' ? 'active' : ''}" onclick="FinanzasModule.setTab('ingresos')">
            Ingresos
          </button>
          <button class="tab-btn ${this.currentTab === 'egresos' ? 'active' : ''}" onclick="FinanzasModule.setTab('egresos')">
            Egresos
          </button>
        </div>

        <div class="date-selector-pill" style="display: inline-flex; align-items: center; gap: 8px; padding: 6px 12px;">
          <span class="icon" style="width: 16px; height: 16px; color: var(--color-accent); flex-shrink: 0;"><svg viewBox="0 0 24 24"><path d="M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z"/></svg></span>
          <select id="finanzasMonthSelector" aria-label="Seleccionar mes de corte" onchange="FinanzasModule.setMonth(this.value)" style="border: none; background: transparent; font-size: 13px; font-weight: 700; color: var(--color-primary); cursor: pointer; outline: none; padding-right: 4px;">
            ${availableMonths.map(mk => {
              const label = window.DateUtil ? window.DateUtil.getMonthLabel(mk, false) : mk;
              const isCurrent = mk === currentMonthKey;
              return `<option value="${mk}" ${activeMonth === mk ? 'selected' : ''}>Corte: ${label}${isCurrent ? ' (Actual)' : ''}</option>`;
            }).join('')}
            <option value="todos" ${activeMonth === 'todos' ? 'selected' : ''}>Todo el historial (Acumulado)</option>
          </select>
        </div>
      </div>

      <!-- Tarjetas de Balance -->
      <div class="finance-summary-grid">
        <div class="finance-card">
          <div class="finance-card-label ingresos">
            <span class="icon" style="width: 16px; height: 16px;"><svg viewBox="0 0 24 24"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg></span>
            <span>Ingresos</span>
          </div>
          <div class="finance-card-amount">RD$ ${Number(fin.ingresos || 0).toLocaleString('en-US')}</div>
          <div class="finance-card-sub text-muted">${fin.rangoSeleccionado || 'Mes seleccionado'}</div>
        </div>

        <div class="finance-card">
          <div class="finance-card-label egresos">
            <span class="icon" style="width: 16px; height: 16px;"><svg viewBox="0 0 24 24"><path d="M5 15h4v6h6v-6h4l-7-7-7 7zM5 4h14v2H5V4z"/></svg></span>
            <span>Egresos</span>
          </div>
          <div class="finance-card-amount">RD$ ${Number(fin.egresos || 0).toLocaleString('en-US')}</div>
          <div class="finance-card-sub text-muted">Gastos operativos del corte</div>
        </div>

        <div class="finance-card" style="border-left: 3px solid var(--color-accent);">
          <div class="finance-card-label resultado">
            <span class="icon" style="width: 16px; height: 16px;"><svg viewBox="0 0 24 24"><path d="M3.5 18.49l6-6.01 4 4L22 6.92l-1.41-1.41-7.09 7.97-4-4L2 16.99z"/></svg></span>
            <span>Resultado neto</span>
          </div>
          <div class="finance-card-amount highlight" style="color: ${fin.resultadoNeto < 0 ? '#EF4444' : ''};">RD$ ${Number(fin.resultadoNeto || 0).toLocaleString('en-US')}</div>
          <div class="finance-card-sub ${fin.resultadoNeto >= 0 ? 'text-success' : 'text-danger'}">Rentabilidad ${rentabilidadPct >= 0 ? '+' : ''}${rentabilidadPct}%</div>
        </div>
      </div>

      <!-- Gráfico de Resumen Mensual Interactivo -->
      <div class="card" style="margin-bottom: 24px;">
        <div class="card-header">
          <div>
            <div class="card-title">Resumen mensual</div>
            <div style="font-size: 11.5px; color: var(--text-muted); margin-top: 2px;">Toca o haz clic en un mes para ver el detalle y cambiar el corte</div>
          </div>
          <div style="display: flex; gap: 14px; align-items: center; font-size: 12px; flex-wrap: wrap;">
            <span style="display: flex; align-items: center; gap: 5px;">
              <span style="width: 10px; height: 10px; background: #00AEEF; border-radius: 2px;"></span> Ingresos
            </span>
            <span style="display: flex; align-items: center; gap: 5px;">
              <span style="width: 10px; height: 10px; background: #EF4444; border-radius: 2px;"></span> Egresos
            </span>
            <span style="display: flex; align-items: center; gap: 5px;">
              <span style="width: 10px; height: 10px; background: #0A2540; border-radius: 2px;"></span> Resultado
            </span>
          </div>
        </div>

        <!-- Render SVG Bar Chart -->
        <div style="width: 100%; overflow-x: auto; padding: 10px 0;">
          ${this.renderMonthlyChart(resumenMensual)}
        </div>
      </div>

      <!-- Detalle de Movimientos -->
      <div class="card">
        <div class="card-header">
          <div class="card-title">Movimientos Recientes</div>
          <span style="font-size: 12px; color: var(--text-muted);">${txFiltered.length} transacciones</span>
        </div>

        <div class="list-container">
          ${txFiltered.length === 0 ? `
            <div style="text-align: center; padding: 32px 16px; color: var(--text-muted); font-size: 13.5px;">
              No hay movimientos registrados en este filtro.
            </div>
          ` : txFiltered.map(tx => `
            <div style="padding: 12px 16px; border: 1px solid var(--border-color); border-radius: var(--radius-md); display: flex; justify-content: space-between; align-items: center; background: #FFFFFF; flex-wrap: wrap; gap: 10px;">
              <div style="display: flex; align-items: center; gap: 12px; min-width: 220px;">
                <div style="width: 36px; height: 36px; border-radius: var(--radius-md); background: ${tx.tipo === 'Ingreso' ? '#ECFDF5' : '#FEF2F2'}; color: ${tx.tipo === 'Ingreso' ? '#10B981' : '#EF4444'}; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                  <span class="icon" style="width: 18px; height: 18px;">
                    ${tx.tipo === 'Ingreso'
                      ? '<svg viewBox="0 0 24 24"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>'
                      : '<svg viewBox="0 0 24 24"><path d="M5 15h4v6h6v-6h4l-7-7-7 7zM5 4h14v2H5V4z"/></svg>'}
                  </span>
                </div>
                <div>
                  <div style="font-size: 13.5px; font-weight: 700; color: var(--color-primary);">${tx.concepto}</div>
                  <div style="font-size: 11.5px; color: var(--text-muted);">
                    ${tx.fecha} &nbsp;•&nbsp; Categoría: <strong>${tx.categoria}</strong>
                  </div>
                </div>
              </div>
              <div style="display: flex; align-items: center; gap: 12px; margin-left: auto;">
                <div style="text-align: right;">
                  <div style="font-size: 15px; font-weight: 800; color: ${tx.tipo === 'Ingreso' ? 'var(--color-success)' : 'var(--color-danger)'};">
                    ${tx.tipo === 'Ingreso' ? '+' : '-'} RD$ ${Number(tx.monto).toLocaleString('en-US')}
                  </div>
                  <span class="badge ${tx.tipo === 'Ingreso' ? 'badge-completado' : 'badge-cancelado'}" style="font-size: 10px; padding: 2px 6px;">
                    ${tx.tipo}
                  </span>
                </div>
                <div style="display: inline-flex; gap: 6px; align-items: center;">
                  <button type="button" class="btn-action-edit" title="Modificar movimiento" onclick="FinanzasModule.abrirEditarTransaccion('${tx.id}')" style="background: #F1F5F9; border: 1px solid #CBD5E1; color: var(--color-primary); width: 32px; height: 32px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.2s;">
                    <span class="icon" style="width: 15px; height: 15px;"><svg viewBox="0 0 24 24"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg></span>
                  </button>
                  <button type="button" class="btn-action-delete" title="Eliminar movimiento" onclick="FinanzasModule.confirmarEliminar('${tx.id}')" style="background: #FEF2F2; border: 1px solid #FECACA; color: #DC2626; width: 32px; height: 32px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.2s;">
                    <span class="icon" style="width: 15px; height: 15px;"><svg viewBox="0 0 24 24"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg></span>
                  </button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    } catch (err) {
      console.error('Error renderizando finanzas:', err);
      container.innerHTML = `
        <div class="card" style="text-align: center; padding: 40px 20px;">
          <p style="color: #EF4444; font-weight: 700; margin-bottom: 8px;">Ocurrió un inconveniente al cargar finanzas.</p>
          <p style="color: var(--text-muted); font-size: 13px; margin-bottom: 16px;">${err.message || ''}</p>
          <button class="btn btn-primary btn-sm" onclick="App.refreshCurrentScreen()">Reintentar</button>
        </div>
      `;
    }
  },

  renderMonthlyChart(data) {
    if (!Array.isArray(data) || data.length === 0) {
      return `
        <div style="text-align: center; padding: 36px 20px; background: #F8FAFC; border-radius: var(--radius-md); border: 1px dashed #CBD5E1;">
          <div style="font-size: 32px; margin-bottom: 6px;">📈</div>
          <div style="font-size: 14.5px; font-weight: 700; color: var(--color-primary);">Sin movimientos financieros todavía</div>
          <p style="font-size: 12.5px; color: var(--text-muted); margin: 4px 0 0 0;">Registra un ingreso, factura pagada o gasto para ver la evolución mensual.</p>
        </div>
      `;
    }

    const rawMax = Math.max(
      ...data.map(d => Math.max(Number(d.ingresos) || 0, Number(d.egresos) || 0, Math.abs(Number(d.resultado) || 0))),
      1000
    );
    // Redondear escala máxima hacia arriba de forma limpia
    const stepBase = rawMax <= 10000 ? 5000 : (rawMax <= 50000 ? 10000 : 25000);
    const maxVal = Math.ceil(rawMax / stepBase) * stepBase;

    const chartHeight = 220;
    const barWidth = 18;
    const groupWidth = Math.max(105, Math.floor(520 / data.length));
    const startX = 85;
    const chartWidth = Math.max(600, startX + data.length * groupWidth + 30);

    const selIdx = (this.selectedChartIndex !== null && data[this.selectedChartIndex])
      ? this.selectedChartIndex
      : data.length - 1;
    const selItem = data[selIdx];

    const formatK = (val) => {
      if (val >= 1000) return `RD$ ${Math.round(val).toLocaleString('en-US')}`;
      return `RD$ ${val}`;
    };

    return `
      <svg viewBox="0 0 ${chartWidth} ${chartHeight + 45}" style="width: 100%; max-width: 720px; height: auto; display: block; margin: 0 auto; font-family: inherit;">
        <!-- Líneas guía horizontales con escala dinámica -->
        <line x1="72" y1="30" x2="${chartWidth - 20}" y2="30" stroke="#E2E8F0" stroke-dasharray="3,3" />
        <text x="64" y="34" font-size="10" fill="#64748B" text-anchor="end">${formatK(maxVal)}</text>

        <line x1="72" y1="90" x2="${chartWidth - 20}" y2="90" stroke="#E2E8F0" stroke-dasharray="3,3" />
        <text x="64" y="94" font-size="10" fill="#64748B" text-anchor="end">${formatK(Math.round(maxVal * 0.66))}</text>

        <line x1="72" y1="150" x2="${chartWidth - 20}" y2="150" stroke="#E2E8F0" stroke-dasharray="3,3" />
        <text x="64" y="154" font-size="10" fill="#64748B" text-anchor="end">${formatK(Math.round(maxVal * 0.33))}</text>

        <line x1="72" y1="210" x2="${chartWidth - 20}" y2="210" stroke="#CBD5E1" stroke-width="1.5" />
        <text x="64" y="214" font-size="10" fill="#64748B" text-anchor="end">RD$ 0</text>

        <!-- Grupos por cada mes -->
        ${data.map((item, index) => {
          const gx = startX + (index * groupWidth) + Math.max(0, (groupWidth - 70) / 2);
          const ingVal = Math.max(0, Number(item.ingresos) || 0);
          const egrVal = Math.max(0, Number(item.egresos) || 0);
          const resVal = Math.max(0, Number(item.resultado) || 0);

          const hIngresos = ingVal > 0 ? Math.max(6, (ingVal / maxVal) * 180) : 2;
          const hEgresos = egrVal > 0 ? Math.max(6, (egrVal / maxVal) * 180) : 2;
          const hResultado = resVal > 0 ? Math.max(6, (resVal / maxVal) * 180) : 2;

          const yIngresos = 210 - hIngresos;
          const yEgresos = 210 - hEgresos;
          const yResultado = 210 - hResultado;
          const isSelected = index === selIdx;

          return `
            <g transform="translate(${gx}, 0)" style="cursor: pointer;" onclick="FinanzasModule.selectChartMonth(${index})">
              ${isSelected ? `<rect x="-8" y="18" width="${(barWidth * 3) + 24}" height="202" rx="8" fill="#F0F9FF" stroke="#BAE6FD" stroke-width="1.5" />` : ''}
              <!-- Barra Ingresos -->
              <rect x="0" y="${yIngresos}" width="${barWidth}" height="${hIngresos}" rx="4" fill="#00AEEF">
                <title>${item.mes} - Ingresos: RD$ ${ingVal.toLocaleString('en-US')}</title>
              </rect>
              <!-- Barra Egresos -->
              <rect x="${barWidth + 4}" y="${yEgresos}" width="${barWidth}" height="${hEgresos}" rx="4" fill="#EF4444">
                <title>${item.mes} - Egresos: RD$ ${egrVal.toLocaleString('en-US')}</title>
              </rect>
              <!-- Barra Resultado -->
              <rect x="${(barWidth + 4) * 2}" y="${yResultado}" width="${barWidth}" height="${hResultado}" rx="4" fill="${(Number(item.resultado) || 0) < 0 ? '#991B1B' : '#0A2540'}">
                <title>${item.mes} - Resultado: RD$ ${(Number(item.resultado) || 0).toLocaleString('en-US')}</title>
              </rect>
              <!-- Etiqueta del mes -->
              <text x="${barWidth * 1.5 + 4}" y="232" font-size="11.5" font-weight="${isSelected ? '800' : '600'}" fill="${isSelected ? '#0284C7' : '#0A2540'}" text-anchor="middle">${item.mes}</text>
            </g>
          `;
        }).join('')}
      </svg>

      <!-- Detalle interactivo del mes seleccionado (funciona con toque en móvil y clic en PC) -->
      ${selItem ? `
        <div style="margin-top: 12px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: var(--radius-md); padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
          <div style="display: flex; align-items: center; gap: 14px; flex-wrap: wrap; font-size: 12.5px;">
            <strong style="color: var(--color-primary);">📊 ${selItem.mes}:</strong>
            <span style="color: #0284C7; font-weight: 700;">Ingresos: RD$ ${Number(selItem.ingresos || 0).toLocaleString('en-US')}</span>
            <span style="color: #EF4444; font-weight: 700;">Egresos: RD$ ${Number(selItem.egresos || 0).toLocaleString('en-US')}</span>
            <span style="color: ${Number(selItem.resultado || 0) >= 0 ? '#166534' : '#991B1B'}; font-weight: 800;">Neto: RD$ ${Number(selItem.resultado || 0).toLocaleString('en-US')}</span>
          </div>
          ${selItem.monthKey ? `
            <button type="button" class="btn btn-sm btn-outline" style="padding: 4px 10px; font-size: 11.5px;" onclick="FinanzasModule.setMonth('${selItem.monthKey}')">
              Ver corte de ${selItem.mes}
            </button>
          ` : ''}
        </div>
      ` : ''}
    `;
  },

  setMonth(monthKey) {
    this.selectedMonth = monthKey;
    const container = document.getElementById('view-finanzas');
    if (container) this.render(container);
  },

  selectChartMonth(index) {
    this.selectedChartIndex = index;
    const container = document.getElementById('view-finanzas');
    if (container) this.render(container);
  },

  setTab(tab) {
    this.currentTab = tab;
    const container = document.getElementById('view-finanzas');
    if (container) this.render(container);
  },

  abrirEditarTransaccion(id) {
    const fin = window.store.getFinanzas();
    const tx = (fin.transacciones || []).find(t => t.id === id);
    if (!tx) {
      alert('No se encontró el movimiento seleccionado.');
      return;
    }

    const modalId = 'modalEditarTransaccion';
    let modalEl = document.getElementById(modalId);
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = modalId;
      modalEl.className = 'modal-backdrop';
      document.body.appendChild(modalEl);
    }

    modalEl.innerHTML = `
      <div class="modal-content" style="max-width: 480px;">
        <div class="modal-header">
          <h3 class="modal-title">Modificar Movimiento Financiero</h3>
          <button class="modal-close-btn" onclick="App.closeModal('${modalId}')">
            <span class="icon"><svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg></span>
          </button>
        </div>
        <form onsubmit="FinanzasModule.guardarEdicion(event, '${tx.id}')">
          <div class="modal-body">
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Tipo de Movimiento:</label>
                <select id="editTxTipo" class="form-select">
                  <option value="Ingreso" ${tx.tipo === 'Ingreso' ? 'selected' : ''}>Ingreso (+)</option>
                  <option value="Egreso" ${tx.tipo === 'Egreso' ? 'selected' : ''}>Egreso (-)</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Monto (RD$):</label>
                <input type="number" id="editTxMonto" class="form-input" value="${tx.monto}" min="1" step="any" required>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Concepto:</label>
              <input type="text" id="editTxConcepto" class="form-input" value="${tx.concepto ? tx.concepto.replace(/"/g, '&quot;') : ''}" required>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Categoría:</label>
                <select id="editTxCategoria" class="form-select">
                  <option value="Servicios A/C" ${tx.categoria === 'Servicios A/C' ? 'selected' : ''}>Servicios A/C</option>
                  <option value="Refrigeración" ${tx.categoria === 'Refrigeración' ? 'selected' : ''}>Refrigeración</option>
                  <option value="Servicios" ${tx.categoria === 'Servicios' ? 'selected' : ''}>Servicios</option>
                  <option value="Materiales y Repuestos" ${tx.categoria === 'Materiales y Repuestos' ? 'selected' : ''}>Materiales y Repuestos</option>
                  <option value="Combustible y Transporte" ${tx.categoria === 'Combustible y Transporte' ? 'selected' : ''}>Combustible y Transporte</option>
                  <option value="Herramientas" ${tx.categoria === 'Herramientas' ? 'selected' : ''}>Herramientas</option>
                  <option value="Operaciones" ${tx.categoria === 'Operaciones' ? 'selected' : ''}>Operaciones</option>
                  <option value="Otros" ${tx.categoria === 'Otros' ? 'selected' : ''}>Otros</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Fecha:</label>
                <input type="date" id="editTxFecha" class="form-input" value="${(() => {
                  const p = window.DateUtil && window.DateUtil.parseDate ? window.DateUtil.parseDate(tx.fecha) : null;
                  if (p) return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
                  return window.DateUtil ? window.DateUtil.getISODate() : '';
                })()}">
              </div>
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

  guardarEdicion(event, txId) {
    event.preventDefault();
    const tipo = document.getElementById('editTxTipo').value;
    const monto = Number(document.getElementById('editTxMonto').value) || 0;
    const concepto = document.getElementById('editTxConcepto').value.trim();
    const categoria = document.getElementById('editTxCategoria').value;
    const fecha = document.getElementById('editTxFecha').value;

    if (!concepto || monto <= 0) {
      alert('Por favor ingrese un concepto y un monto válido mayor a 0.');
      return;
    }

    const exito = window.store.updateTransaccion(txId, {
      tipo,
      monto,
      concepto,
      categoria,
      fecha
    });

    if (exito) {
      App.closeModal('modalEditarTransaccion');
      const container = document.getElementById('view-finanzas');
      if (container) this.render(container);
      if (window.App && window.App.refreshCurrentScreen && window.App.currentScreen !== 'finanzas') {
        window.App.refreshCurrentScreen();
      }
      alert('✅ Movimiento modificado exitosamente. Los balances han sido recalculados.');
    } else {
      alert('No se pudo actualizar el movimiento.');
    }
  },

  confirmarEliminar(txId) {
    const fin = window.store.getFinanzas();
    const tx = (fin.transacciones || []).find(t => t.id === txId);
    if (!tx) return;

    const montoFmt = Number(tx.monto).toLocaleString('en-US');
    if (confirm(`¿Estás seguro de eliminar este movimiento?\n\n"${tx.concepto}"\nMonto: RD$ ${montoFmt} (${tx.tipo})\n\nEl balance de ingresos, egresos y Google Sheets se actualizarán de inmediato.`)) {
      const exito = window.store.deleteTransaccion(txId);
      if (exito) {
        const container = document.getElementById('view-finanzas');
        if (container) this.render(container);
        if (window.App && window.App.refreshCurrentScreen && window.App.currentScreen !== 'finanzas') {
          window.App.refreshCurrentScreen();
        }
        alert('🗑️ Movimiento eliminado correctamente. Los balances se han recalculado.');
      } else {
        alert('No se pudo eliminar el movimiento.');
      }
    }
  }
};

window.FinanzasModule = FinanzasModule;
