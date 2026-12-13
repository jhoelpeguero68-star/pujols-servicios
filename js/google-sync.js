// PUJOLS Servicios - Módulo de Integración Oficial Google Identity & Google Sheets API
// Permite sincronización automática de Clientes, Equipos, Servicios y Facturas entre PC y Celular

const GoogleSync = {
  // Client ID Oficial Permanente de Google OAuth 2.0
  CLIENT_ID: '388437967982-knd0vagm1c4h0c5igunsdb4g75iu2a18.apps.googleusercontent.com',
  SCOPES: 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file',
  SHEET_NAME: 'PUJOLS Servicios - Base de Datos',
  
  tokenClient: null,
  accessToken: localStorage.getItem('pujols_google_token') || null,
  tokenExpiresAt: Number(localStorage.getItem('pujols_google_token_expiry')) || 0,
  userEmail: localStorage.getItem('pujols_google_email') || null,
  spreadsheetId: localStorage.getItem('pujols_google_sheet_id') || null,
  isSyncing: false,

  init() {
    console.log('Iniciando servicio de sincronización Google Sheets...');

    // Auto-extraer spreadsheetId si está configurado en los datos de la empresa o URL
    if (!this.spreadsheetId && window.store && window.store.state && window.store.state.empresa && window.store.state.empresa.sheetsUrl) {
      const match = window.store.state.empresa.sheetsUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      if (match && match[1]) {
        this.spreadsheetId = match[1];
        localStorage.setItem('pujols_google_sheet_id', this.spreadsheetId);
      }
    }

    this.actualizarIndicadorUI();

    // Si hay sesión registrada, verificar vigencia o renovar silenciosamente
    if (this.accessToken || this.userEmail) {
      if (this.tokenExpiresAt && Date.now() > this.tokenExpiresAt) {
        console.log('Token de Google expirado. Programando renovación silenciosa...');
        setTimeout(() => this.renovarTokenSilencioso(), 1500);
      } else {
        console.log('Sesión activa con Google:', this.userEmail);
        // Descargar automáticamente datos más recientes de Sheets al abrir la app (en PC o celular)
        if (this.spreadsheetId && this.accessToken) {
          setTimeout(async () => {
            await this.asegurarPestanasExistentes();
            await this.descargarDatosDeSheet(false);
          }, 1200);
        }
      }
    }

    // Auto-actualizar al enfocar la pestaña (ej: el usuario estaba usando el celular y pasa a la PC)
    window.addEventListener('focus', () => {
      if (this.accessToken && this.spreadsheetId && this.isTokenValid() && !this.isSyncing) {
        console.log('Ventana enfocada: sincronizando datos desde Google Sheets...');
        this.descargarDatosDeSheet(false);
      }
    });

    // Auto-sincronización periódica cada 3 minutos en segundo plano si está online
    setInterval(() => {
      if (navigator.onLine && this.accessToken && this.spreadsheetId && this.isTokenValid() && !this.isSyncing) {
        console.log('Sincronización periódica de fondo...');
        this.descargarDatosDeSheet(false);
      }
    }, 180000);
  },

  isTokenValid() {
    return Boolean(this.accessToken && (!this.tokenExpiresAt || Date.now() < this.tokenExpiresAt));
  },

  async asegurarTokenValido() {
    if (!this.isTokenValid() && this.userEmail) {
      console.log('Asegurando token válido para Google API...');
      await this.renovarTokenSilencioso();
    }
    return this.accessToken;
  },

  renovarTokenSilencioso() {
    return new Promise((resolve) => {
      this.conectarConGoogle({ silent: true, prompt: '' }, () => resolve(this.accessToken));
    });
  },

  // Iniciar flujo de sincronización con Google Identity / Google Sheets
  conectarConGoogle(options = {}, onComplete = null) {
    const silent = options.silent === true;
    if (typeof google === 'undefined' || !google.accounts || !google.accounts.oauth2) {
      if (!silent) {
        let retries = 0;
        const interval = setInterval(() => {
          retries++;
          if (typeof google !== 'undefined' && google.accounts && google.accounts.oauth2) {
            clearInterval(interval);
            this.conectarConGoogle(options, onComplete);
          } else if (retries >= 8) {
            clearInterval(interval);
            alert('Cargando servicios de Google... Por favor compruebe su conexión a internet e inténtelo de nuevo.');
          }
        }, 250);
      }
      if (onComplete) onComplete(null);
      return;
    }

    try {
      this.tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: this.CLIENT_ID,
        scope: this.SCOPES,
        callback: async (resp) => {
          if (resp.error !== undefined) {
            console.warn('Google Auth notice/error:', resp);
            if (!silent) {
              alert('Aviso de Google: ' + (resp.error_description || resp.error));
            }
            if (onComplete) onComplete(null);
            return;
          }

          this.accessToken = resp.access_token;
          const expiresIn = resp.expires_in ? Number(resp.expires_in) : 3600;
          this.tokenExpiresAt = Date.now() + (expiresIn - 60) * 1000;

          localStorage.setItem('pujols_google_token', this.accessToken);
          localStorage.setItem('pujols_google_token_expiry', this.tokenExpiresAt);

          await this.obtenerPerfilGoogle();
          await this.inicializarHojaCalculo();
          await this.sincronizarBidireccional(false);

          this.actualizarIndicadorUI();

          if (!silent) {
            alert(`✅ ¡Conexión con Google Exitosa!\n\nUsuario: ${this.userEmail || 'Google Drive'}\nBase de datos: "PUJOLS Servicios - Base de Datos" en tu Google Drive.\n\nSincronización en tiempo real activa entre celular y PC.`);
          }

          if (onComplete) onComplete(this.accessToken);
        }
      });

      // Si el usuario pulsó el botón, solicitar consentimiento explícito; en segundo plano, renovación silenciosa
      const promptParam = silent ? '' : 'consent';
      this.tokenClient.requestAccessToken({ prompt: promptParam });
    } catch (err) {
      console.error('Error al inicializar Google Token Client:', err);
      if (!silent) {
        alert('Error al iniciar con Google: ' + err.message);
      }
      if (onComplete) onComplete(null);
    }
  },

  // Obtener correo del usuario autenticado
  async obtenerPerfilGoogle() {
    try {
      const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });
      if (res.ok) {
        const data = await res.json();
        this.userEmail = data.email;
        localStorage.setItem('pujols_google_email', this.userEmail);
        if (window.store && window.store.updateEmpresa) {
          window.store.updateEmpresa({ gmail: this.userEmail, googleDriveSync: true, googleSheetsSync: true });
        }
      }
    } catch (e) {
      console.warn('No se pudo obtener el correo de perfil:', e);
    }
  },

  // Crear o buscar la hoja de cálculo "PUJOLS Servicios - Base de Datos" en el Google Drive del usuario
  async inicializarHojaCalculo() {
    if (!this.accessToken) return;

    try {
      // 1. Buscar si ya existe la hoja en Google Drive
      const searchRes = await fetch(
        `https://www.googleapis.com/drive/v3/files?q=name='${encodeURIComponent(this.SHEET_NAME)}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`,
        { headers: { Authorization: `Bearer ${this.accessToken}` } }
      );

      if (searchRes.ok) {
        const searchData = await searchRes.json();
        if (searchData.files && searchData.files.length > 0) {
          this.spreadsheetId = searchData.files[0].id;
          localStorage.setItem('pujols_google_sheet_id', this.spreadsheetId);
          console.log('Hoja de cálculo existente encontrada:', this.spreadsheetId);
          await this.asegurarPestanasExistentes();
          await this.subirTodosLosDatosASheet();
          await this.descargarDatosDeSheet();
          return;
        }
      }

      // 2. Si no existe, crear la hoja automáticamente con las pestañas oficiales
      const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          properties: { title: this.SHEET_NAME },
          sheets: [
            { properties: { title: 'Clientes' } },
            { properties: { title: 'Equipos' } },
            { properties: { title: 'Servicios' } },
            { properties: { title: 'Facturas' } },
            { properties: { title: 'Finanzas' } }
          ]
        })
      });

      if (createRes.ok) {
        const sheetData = await createRes.json();
        this.spreadsheetId = sheetData.spreadsheetId;
        localStorage.setItem('pujols_google_sheet_id', this.spreadsheetId);
        
        // Escribir cabeceras iniciales y subir datos
        await this.crearCabecerasIniciales();
        await this.subirTodosLosDatosASheet();
        console.log('Hoja de cálculo creada automáticamente en Google Drive:', this.spreadsheetId);
      }
    } catch (err) {
      console.error('Error al inicializar hoja en Google Sheets:', err);
    }
  },

  // Crear encabezados limpios en cada pestaña de Google Sheets
  async crearCabecerasIniciales() {
    if (!this.spreadsheetId || !this.accessToken) return;

    const updates = [
      {
        range: 'Clientes!A1:K1',
        values: [['ID', 'Nombre', 'Tipo', 'Teléfono', 'WhatsApp', 'Correo', 'Dirección', 'Latitud', 'Longitud', 'Google Maps', 'Fecha Creación']]
      },
      {
        range: 'Equipos!A1:H1',
        values: [['ID', 'Cliente ID', 'Cliente Nombre', 'Tipo', 'Marca', 'Modelo / Capacidad', 'Ubicación', 'Último Servicio']]
      },
      {
        range: 'Servicios!A1:I1',
        values: [['ID', 'Cliente', 'Equipo', 'Tipo Servicio', 'Fecha', 'Hora', 'Técnico', 'Estado', 'Monto (RD$)']]
      },
      {
        range: 'Facturas!A1:G1',
        values: [['No. Factura', 'Fecha', 'Cliente', 'Concepto', 'Total (RD$)', 'Estado', 'Teléfono']]
      },
      {
        range: 'Finanzas!A1:F1',
        values: [['ID', 'Tipo', 'Fecha', 'Concepto', 'Categoría', 'Monto (RD$)']]
      }
    ];

    for (const item of updates) {
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/${encodeURIComponent(item.range)}?valueInputOption=USER_ENTERED`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ values: item.values })
      });
    }
  },

  // Garantizar que existan todas las pestañas necesarias (Clientes, Equipos, Servicios, Facturas, Finanzas)
  async asegurarPestanasExistentes() {
    if (!this.spreadsheetId || !this.accessToken) return;

    try {
      const res = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}?fields=sheets.properties.title`,
        { headers: { Authorization: `Bearer ${this.accessToken}` } }
      );
      if (!res.ok) return;

      const data = await res.json();
      const existingTitles = (data.sheets || []).map(s => s.properties && s.properties.title);
      const requiredSheets = ['Clientes', 'Equipos', 'Servicios', 'Facturas', 'Finanzas'];
      const missingSheets = requiredSheets.filter(t => !existingTitles.includes(t));

      if (missingSheets.length > 0) {
        console.log('Creando pestañas faltantes en Google Sheets:', missingSheets);
        const requests = missingSheets.map(title => ({
          addSheet: { properties: { title } }
        }));

        await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}:batchUpdate`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ requests })
        });

        // Si faltaba Finanzas, crear su encabezado y sincronizar movimientos existentes
        if (missingSheets.includes('Finanzas')) {
          await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Finanzas!A1:F1?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [['ID', 'Tipo', 'Fecha', 'Concepto', 'Categoría', 'Monto (RD$)']] })
          });

          // Si hay movimientos en la app, subirlos a Sheets
          const localTxs = window.store && window.store.state && window.store.state.finanzas && window.store.state.finanzas.transacciones;
          if (Array.isArray(localTxs) && localTxs.length > 0) {
            const txRows = localTxs.map(t => [
              t.id || `TX-${Date.now()}`,
              t.tipo || 'Ingreso',
              t.fecha || (window.DateUtil ? window.DateUtil.getLocalDateString() : new Date().toISOString().split('T')[0]),
              t.concepto || 'Movimiento',
              t.categoria || 'General',
              Number(t.monto) || 0
            ]);
            await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Finanzas!A2:F?valueInputOption=USER_ENTERED`, {
              method: 'PUT',
              headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ values: txRows })
            });
          }
        }
      }
    } catch (e) {
      console.warn('Aviso al verificar pestañas en Sheets:', e);
    }
  },

  // Sincronizar un nuevo cliente hacia Google Sheets (inserta o actualiza)
  async sincronizarNuevoCliente(c) {
    await this.asegurarTokenValido();
    if (!this.spreadsheetId || !this.accessToken) {
      if (window.store && window.store.addToSyncQueue) window.store.addToSyncQueue('cliente', c);
      return;
    }

    try {
      const row = [
        c.id,
        c.nombre,
        c.tipo || 'Residencial',
        window.PhoneUtil ? window.PhoneUtil.normalizeLocal(c.telefono) : (c.telefono || ''),
        window.PhoneUtil ? window.PhoneUtil.normalizeLocal(c.whatsapp) : (c.whatsapp || ''),
        c.correo || '',
        c.direccion || '',
        c.lat || '',
        c.lng || '',
        c.mapUrl || '',
        c.fechaRegistro ? (window.DateUtil ? window.DateUtil.formatDateSafe(c.fechaRegistro) : c.fechaRegistro) : (window.DateUtil ? window.DateUtil.getLocalDateString() : new Date().toLocaleDateString('es-DO'))
      ];

      // Verificar si ya existe en la columna A
      const checkRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Clientes!A2:A`, {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });

      if (checkRes.ok) {
        const checkData = await checkRes.json();
        const existingIndex = checkData.values ? checkData.values.findIndex(r => r[0] === c.id) : -1;
        if (existingIndex !== -1) {
          const rowIndex = existingIndex + 2;
          await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Clientes!A${rowIndex}:K${rowIndex}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [row] })
          });
          console.log(`Cliente actualizado en fila ${rowIndex} de Google Sheets:`, c.nombre);
          return;
        }
      }

      // Si no existe, insertar nueva fila
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Clientes!A:K:append?valueInputOption=USER_ENTERED`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ values: [row] })
      });
      console.log('Cliente sincronizado en Google Sheets:', c.nombre);
    } catch (e) {
      console.warn('Error sincronizando cliente, guardando en cola offline:', e);
      if (window.store && window.store.addToSyncQueue) window.store.addToSyncQueue('cliente', c);
    }
  },

  // Eliminar un cliente de Google Sheets vaciando su fila
  async eliminarClienteSheet(clienteId) {
    await this.asegurarTokenValido();
    if (!this.spreadsheetId || !this.accessToken) return;
    try {
      const checkRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Clientes!A2:A`, {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });
      if (checkRes.ok) {
        const checkData = await checkRes.json();
        const existingIndex = checkData.values ? checkData.values.findIndex(r => r[0] === clienteId) : -1;
        if (existingIndex !== -1) {
          const rowIndex = existingIndex + 2;
          await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values:batchClear`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ranges: [`Clientes!A${rowIndex}:K${rowIndex}`] })
          });
          console.log(`Cliente eliminado de fila ${rowIndex} en Google Sheets:`, clienteId);
        }
      }
    } catch (e) {
      console.warn('Error eliminando cliente en Google Sheets:', e);
    }
  },

  // Sincronizar un nuevo equipo o actualización hacia Google Sheets (inserta o actualiza)
  async sincronizarNuevoEquipo(eq) {
    await this.asegurarTokenValido();
    if (!this.spreadsheetId || !this.accessToken) {
      if (window.store && window.store.addToSyncQueue) window.store.addToSyncQueue('equipo', eq);
      return;
    }

    try {
      const row = [
        eq.id,
        eq.clienteId || '',
        eq.clienteNombre || '',
        eq.tipo || 'Aire Acondicionado',
        eq.marca || '',
        `${eq.modelo || ''} / ${eq.capacidad || ''}`.trim(),
        eq.ubicacion || '',
        eq.ultimoMantenimiento || (window.DateUtil ? window.DateUtil.getISODate() : '')
      ];

      const checkRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Equipos!A2:A`, {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });

      if (checkRes.ok) {
        const checkData = await checkRes.json();
        const existingIndex = checkData.values ? checkData.values.findIndex(r => r[0] === eq.id) : -1;

        if (existingIndex !== -1) {
          const rowIndex = existingIndex + 2;
          await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Equipos!A${rowIndex}:H${rowIndex}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [row] })
          });
          console.log(`Equipo actualizado en fila ${rowIndex} de Google Sheets:`, eq.id);
          return;
        }
      }

      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Equipos!A:H:append?valueInputOption=USER_ENTERED`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [row] })
      });
      console.log('Nuevo equipo sincronizado con Google Sheets exitosamente:', eq.id);
    } catch (e) {
      console.warn('Error al sincronizar equipo en Google Sheets:', e);
      if (window.store && window.store.addToSyncQueue) window.store.addToSyncQueue('equipo', eq);
    }
  },

  // Eliminar un equipo de Google Sheets vaciando su fila
  async eliminarEquipoSheet(equipoId) {
    await this.asegurarTokenValido();
    if (!this.spreadsheetId || !this.accessToken) return;
    try {
      const checkRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Equipos!A2:A`, {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });
      if (checkRes.ok) {
        const checkData = await checkRes.json();
        const existingIndex = checkData.values ? checkData.values.findIndex(r => r[0] === equipoId) : -1;
        if (existingIndex !== -1) {
          const rowIndex = existingIndex + 2;
          await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values:batchClear`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ranges: [`Equipos!A${rowIndex}:H${rowIndex}`] })
          });
          console.log(`Equipo eliminado de fila ${rowIndex} en Google Sheets:`, equipoId);
        }
      }
    } catch (e) {
      console.warn('Error eliminando equipo en Google Sheets:', e);
    }
  },

  // Sincronizar un nuevo servicio / cita agendada hacia Google Sheets (inserta o actualiza)
  async sincronizarNuevoServicio(s) {
    await this.asegurarTokenValido();
    if (!this.spreadsheetId || !this.accessToken) {
      if (window.store && window.store.addToSyncQueue) window.store.addToSyncQueue('servicio', s);
      return;
    }

    try {
      const srvId = s.ordenId || s.id;
      const row = [
        srvId,
        s.clienteNombre || 'Cliente General',
        s.equipoNombre || 'Equipo General',
        s.tipo || 'Mantenimiento',
        s.fechaFormato || s.fecha || new Date().toLocaleDateString('es-DO'),
        s.hora || '9:00 a. m.',
        s.tecnico || 'George Pujols',
        s.estado || 'Programado',
        s.costo || 0
      ];

      // Verificar si el servicio ya existe en la columna A de la hoja Servicios
      const checkRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Servicios!A2:A`, {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });

      if (checkRes.ok) {
        const checkData = await checkRes.json();
        const existingIndex = checkData.values ? checkData.values.findIndex(r => r[0] === srvId) : -1;
        if (existingIndex !== -1) {
          const rowIndex = existingIndex + 2;
          await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Servicios!A${rowIndex}:I${rowIndex}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [row] })
          });
          console.log(`Servicio actualizado en fila ${rowIndex} de Google Sheets:`, srvId);
          return;
        }
      }

      // Si no existe, agregar fila a Servicios
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Servicios!A:I:append?valueInputOption=USER_ENTERED`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ values: [row] })
      });
      console.log('Servicio sincronizado en Google Sheets:', srvId);
    } catch (e) {
      console.warn('Error sincronizando servicio en Google Sheets:', e);
      if (window.store && window.store.addToSyncQueue) window.store.addToSyncQueue('servicio', s);
    }
  },

  async eliminarServicioSheet(servicioId) {
    await this.asegurarTokenValido();
    if (!this.spreadsheetId || !this.accessToken) return;
    try {
      const checkRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Servicios!A2:A`, {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });
      if (checkRes.ok) {
        const checkData = await checkRes.json();
        const existingIndex = checkData.values ? checkData.values.findIndex(r => r[0] === servicioId) : -1;
        if (existingIndex !== -1) {
          const rowIndex = existingIndex + 2;
          await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values:batchClear`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ranges: [`Servicios!A${rowIndex}:I${rowIndex}`] })
          });
          console.log(`Servicio eliminado de fila ${rowIndex} en Google Sheets:`, servicioId);
        }
      }
    } catch (e) {
      console.warn('Error eliminando servicio en Google Sheets:', e);
    }
  },

  // Sincronizar una factura emitida o actualizada hacia Google Sheets
  async sincronizarNuevaFactura(f) {
    await this.asegurarTokenValido();
    if (!this.spreadsheetId || !this.accessToken) {
      if (window.store && window.store.addToSyncQueue) window.store.addToSyncQueue('factura', f);
      return;
    }

    try {
      const row = [
        f.numero,
        f.fecha || new Date().toLocaleDateString('es-DO'),
        f.clienteNombre,
        f.items && f.items[0] ? f.items[0].descripcion : 'Servicio técnico',
        f.total,
        f.estado,
        f.clienteTelefono || ''
      ];

      // Verificar si la factura ya existe en Facturas!A2:A para actualizar su estado (Pendiente <-> Pagada)
      const checkRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Facturas!A2:A`, {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });

      if (checkRes.ok) {
        const checkData = await checkRes.json();
        const existingIndex = checkData.values ? checkData.values.findIndex(r => r[0] === f.numero) : -1;
        if (existingIndex !== -1) {
          const rowIndex = existingIndex + 2;
          await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Facturas!A${rowIndex}:G${rowIndex}?valueInputOption=USER_ENTERED`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: [row] })
          });
          console.log(`Factura ${f.numero} actualizada (Estado: ${f.estado}) en fila ${rowIndex} de Google Sheets`);
          return;
        }
      }

      // Si no existe, agregarla
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Facturas!A:G:append?valueInputOption=USER_ENTERED`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ values: [row] })
      });
      console.log('Factura agregada a Google Sheets:', f.numero);
    } catch (e) {
      console.warn('Error al sincronizar factura:', e);
      if (window.store && window.store.addToSyncQueue) window.store.addToSyncQueue('factura', f);
    }
  },

  async eliminarFacturaSheet(numero) {
    await this.asegurarTokenValido();
    if (!this.spreadsheetId || !this.accessToken) return;
    try {
      const checkRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Facturas!A2:A`, {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });
      if (checkRes.ok) {
        const checkData = await checkRes.json();
        const existingIndex = checkData.values ? checkData.values.findIndex(r => r[0] === numero) : -1;
        if (existingIndex !== -1) {
          const rowIndex = existingIndex + 2;
          await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values:batchClear`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ranges: [`Facturas!A${rowIndex}:G${rowIndex}`] })
          });
          console.log(`Factura eliminada de fila ${rowIndex} en Google Sheets:`, numero);
        }
      }
    } catch (e) {
      console.warn('Error eliminando factura en Google Sheets:', e);
    }
  },

  // Sincronizar todas las transacciones (ingresos y egresos) con Google Sheets
  async sincronizarTransacciones() {
    await this.asegurarTokenValido();
    if (!this.accessToken || !this.spreadsheetId) return;

    try {
      // 1. Asegurar que la pestaña Finanzas exista
      await this.asegurarPestanasExistentes();

      // 2. Limpiar rango Finanzas!A2:F1000 con batchClear seguro para evitar filas fantasma
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values:batchClear`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ranges: ['Finanzas!A2:F1000'] })
      });

      const txs = (window.store && window.store.state && window.store.state.finanzas && window.store.state.finanzas.transacciones) || [];
      if (txs.length > 0) {
        const txRows = txs.map(t => [
          t.id || `TX-${Date.now()}`,
          t.tipo || 'Ingreso',
          t.fecha || (window.DateUtil ? window.DateUtil.getLocalDateString() : new Date().toISOString().split('T')[0]),
          t.concepto || 'Movimiento',
          t.categoria || 'General',
          Number(t.monto) || 0
        ]);

        const putRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Finanzas!A2:F?valueInputOption=USER_ENTERED`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ values: txRows })
        });

        if (putRes.ok) {
          console.log(`✅ ${txRows.length} movimientos de finanzas sincronizados con Google Sheets.`);
        } else {
          console.warn('Respuesta al subir finanzas:', await putRes.text());
        }
      } else {
        console.log('Sin transacciones locales en Finanzas.');
      }
    } catch (e) {
      console.warn('Error al sincronizar transacciones con Sheets:', e);
    }
  },

  // Subir todos los datos actuales a la hoja de cálculo
    asegurarStoreValido() {
    if (!window.store || typeof window.store !== 'object') {
      if (typeof Store !== 'undefined') {
        try {
          window.store = new Store();
        } catch (e) {
          window.store = Object.create(Store.prototype);
        }
      } else {
        window.store = {};
      }
    }
    if (!window.store.state || typeof window.store.state !== 'object') {
      window.store.state = (window.INITIAL_STATE || (typeof INITIAL_STATE !== 'undefined' ? INITIAL_STATE : null))
        ? JSON.parse(JSON.stringify(window.INITIAL_STATE || INITIAL_STATE))
        : { clientes: [], equipos: [], servicios: [], facturas: [], finanzas: { transacciones: [] }, indicadores: {}, empresa: {} };
    }
    if (!Array.isArray(window.store.state.clientes)) window.store.state.clientes = [];
    if (!Array.isArray(window.store.state.equipos)) window.store.state.equipos = [];
    if (!Array.isArray(window.store.state.servicios)) window.store.state.servicios = [];
    if (!Array.isArray(window.store.state.facturas)) window.store.state.facturas = [];
    if (!window.store.state.finanzas || typeof window.store.state.finanzas !== 'object') {
      window.store.state.finanzas = { transacciones: [], ingresos: 0, egresos: 0, resultadoNeto: 0 };
    }
    if (!Array.isArray(window.store.state.finanzas.transacciones)) {
      window.store.state.finanzas.transacciones = [];
    }
    if (!window.store.state.indicadores || typeof window.store.state.indicadores !== 'object') {
      window.store.state.indicadores = { clientesTotal: 0, serviciosMes: 0, citasPendientes: 0, ingresosMes: 0, egresosMes: 0, resultadoNeto: 0 };
    }
    if (!window.store.state.empresa || typeof window.store.state.empresa !== 'object') {
      window.store.state.empresa = Object.assign({}, (window.INITIAL_STATE && window.INITIAL_STATE.empresa) || {
        nombre: 'PUJOLS Servicios',
        subtitulo: 'AIRE Y REFRIGERACIÓN',
        lema: 'Servicio confiable, equipos en buenas manos.',
        rnc: '1-32-45678-9',
        telefono: '829-725-4450',
        whatsapp: '829-725-4450',
        correo: 'pujolsservicios@gmail.com',
        direccion: 'Av. 27 de Febrero #204, Santo Domingo, Rep. Dominicana',
        moneda: 'RD$'
      });
    }
    if (!Array.isArray(window.store.listeners)) {
      window.store.listeners = [];
    }
    return window.store;
  },

  async subirTodosLosDatosASheet() {
    await this.asegurarTokenValido();
    this.asegurarStoreValido();
    if (!this.spreadsheetId || !this.accessToken) return;
    const st = window.store.state;

    // 1. Clientes
    if (st.clientes && st.clientes.length > 0) {
      const rows = st.clientes.map(c => [
        c.id, c.nombre, c.tipo || 'Residencial', c.telefono || '', c.whatsapp || '', c.correo || '', c.direccion || '', c.lat || '', c.lng || '', c.mapUrl || '', new Date().toLocaleDateString('es-DO')
      ]);
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Clientes!A2:K?valueInputOption=USER_ENTERED`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: rows })
      });
    }

    // 1.1 Equipos
    if (st.equipos && st.equipos.length > 0) {
      const eqRows = st.equipos.map(eq => [
        eq.id,
        eq.clienteId || '',
        eq.clienteNombre || '',
        eq.tipo || 'Aire Acondicionado',
        eq.marca || '',
        `${eq.modelo || ''} / ${eq.capacidad || ''}`.trim(),
        eq.ubicacion || '',
        eq.ultimoMantenimiento || (window.DateUtil ? window.DateUtil.getISODate() : '')
      ]);
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Equipos!A2:H?valueInputOption=USER_ENTERED`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: eqRows })
      });
    }

    // 2. Servicios
    if (st.servicios && st.servicios.length > 0) {
      const sRows = st.servicios.map(s => [
        s.ordenId || s.id,
        s.clienteNombre || 'Cliente',
        s.equipoNombre || 'Equipo',
        s.tipo || 'Mantenimiento',
        s.fechaFormato || s.fecha,
        s.hora || '9:00 a. m.',
        s.tecnico || 'George Pujols',
        s.estado || 'Programado',
        s.costo || 0
      ]);
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Servicios!A2:I?valueInputOption=USER_ENTERED`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: sRows })
      });
    }

    // 3. Facturas
    if (st.facturas && st.facturas.length > 0) {
      const fRows = st.facturas.map(f => [
        f.numero, f.fecha, f.clienteNombre, (f.items && f.items[0] ? f.items[0].descripcion : 'Servicio técnico'), f.total, f.estado, f.clienteTelefono || ''
      ]);
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Facturas!A2:G?valueInputOption=USER_ENTERED`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: fRows })
      });
    }

    // 4. Finanzas (transacciones)
    if (st.finanzas && Array.isArray(st.finanzas.transacciones) && st.finanzas.transacciones.length > 0) {
      const txRows = st.finanzas.transacciones.map(t => [
        t.id, t.tipo, t.fecha, t.concepto, t.categoria || 'General', t.monto || 0
      ]);
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Finanzas!A2:F?valueInputOption=USER_ENTERED`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${this.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: txRows })
      });
    }

    console.log('Todos los datos se sincronizaron con Google Sheets exitosamente.');
  },

  // Sincronizar y actualizar todos los datos (Clientes, Servicios, Facturas, Finanzas) bidireccionalmente
  async actualizarTodoDesdeSheet(mostrarAlerta = false) {
    if (!this.userEmail && !this.accessToken) {
      // Directamente solicitar conexión sin confirm() para no perder el gesto de usuario en navegadores móviles (Safari/iOS)
      this.conectarConGoogle({ silent: false }, async () => {
        await this.sincronizarBidireccional(mostrarAlerta);
      });
      return;
    }

    await this.asegurarTokenValido();
    if (!this.accessToken) {
      this.conectarConGoogle({ silent: false }, async () => {
        await this.sincronizarBidireccional(mostrarAlerta);
      });
      return;
    }

    await this.sincronizarBidireccional(mostrarAlerta);
  },

  // Sincronización bidireccional segura: Primero sube cola offline pendiente, luego descarga desde Google Sheets
  async sincronizarBidireccional(mostrarAlerta = false) {
    if (!this.spreadsheetId || !this.accessToken) return;

    try {
      await this.asegurarTokenValido();
      await this.asegurarPestanasExistentes();

      // 1. Subir únicamente elementos pendientes de cola offline para no sobrescribir datos de otros dispositivos
      const cola = (window.store && window.store.getColaSincronizacion) ? window.store.getColaSincronizacion() : [];
      if (Array.isArray(cola) && cola.length > 0) {
        for (const entry of cola) {
          if (!entry || !entry.item) continue;
          if (entry.tipo === 'cliente') await this.sincronizarNuevoCliente(entry.item);
          else if (entry.tipo === 'equipo') await this.sincronizarNuevoEquipo(entry.item);
          else if (entry.tipo === 'servicio') await this.sincronizarNuevoServicio(entry.item);
          else if (entry.tipo === 'factura') await this.sincronizarNuevaFactura(entry.item);
        }
        if (window.store && typeof window.store.procesarColaSincronizacion === 'function') {
          window.store.procesarColaSincronizacion();
        }
      }

      // 2. Descargar registros actualizados desde Google Sheets (sin pisar clientes nuevos en la nube)
      await this.descargarDatosDeSheet(mostrarAlerta);
    } catch (e) {
      console.warn('Error en sincronización bidireccional:', e);
      if (mostrarAlerta) {
        alert('Aviso al sincronizar con Google Sheets: ' + e.message);
      }
    }
  },

  // Descargar todos los datos desde Google Sheets hacia la aplicación local
  async descargarDatosDeSheet(mostrarAlerta = false) {
    await this.asegurarTokenValido();
    if (!this.spreadsheetId || !this.accessToken) {
      if (mostrarAlerta) {
        alert('Por favor conecte su cuenta de Google Sheets para actualizar los datos.');
      }
      return;
    }
    if (this.isSyncing) return;
    this.asegurarStoreValido();
    this.isSyncing = true;

    try {
      await this.asegurarPestanasExistentes();

      let clientesCount = 0;
      let serviciosCount = 0;
      let facturasCount = 0;
      let finanzasCount = 0;

      // 1. Descargar Clientes (Clientes!A2:K)
      const resClientes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Clientes!A2:K`, {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });

      if (resClientes.status === 401) {
        this.accessToken = null;
        this.tokenExpiresAt = 0;
        localStorage.removeItem('pujols_google_token');
        localStorage.removeItem('pujols_google_token_expiry');
        this.actualizarIndicadorUI();
        if (mostrarAlerta) {
          alert('Tu sesión de Google expiró. Pulsa "Conectar Google Sheets" arriba para volver a sincronizar.');
        }
        return;
      }

      if (resClientes.ok) {
        const data = await resClientes.json();
        if (data.values && data.values.length > 0) {
          // Aceptar cualquier fila con nombre en columna B (r[1]), incluso si fue agregada directo en Sheets sin ID en columna A
          const reales = data.values
            .map((r, idx) => ({ row: r, rowNum: idx + 2 }))
            .filter(item => {
              const r = item.row;
              const nombre = r[1] ? String(r[1]).trim() : '';
              const id = r[0] ? String(r[0]).trim() : '';
              if (!nombre) return false;
              if (id === 'C-001' && nombre.includes('Juan Pérez')) return false;
              return true;
            });
          
          if (reales.length > 0) {
            const clientesDescargados = reales.map(({ row: r, rowNum }) => {
              const nombre = String(r[1]).trim();
              const id = (r[0] && String(r[0]).trim()) ? String(r[0]).trim() : `C-SHT-${rowNum}`;
              return {
                id,
                nombre,
                iniciales: nombre.substring(0, 2).toUpperCase(),
                tipo: r[2] || 'Residencial',
                telefono: window.PhoneUtil ? window.PhoneUtil.normalizeLocal(r[3]) : (r[3] || ''),
                whatsapp: window.PhoneUtil ? window.PhoneUtil.normalizeLocal(r[4] || r[3]) : (r[4] || r[3] || ''),
                correo: r[5] || '',
                direccion: r[6] || '',
                lat: r[7] ? Number(r[7]) : null,
                lng: r[8] ? Number(r[8]) : null,
                mapUrl: r[9] || (r[6] ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r[6])}` : ''),
                fechaRegistro: r[10] || (window.DateUtil ? window.DateUtil.getLocalDateString() : new Date().toLocaleDateString('es-DO')),
                equiposCount: 0,
                avatarBg: '#0A2540'
              };
            });

            // Conservar clientes locales pendientes de sincronización que aún no estén en Sheets
            const localesPendientes = (window.store.state.clientes || []).filter(lc =>
              lc && lc.pendienteSincronizacion && !clientesDescargados.some(dc => dc.id === lc.id)
            );
            window.store.state.clientes = [...localesPendientes, ...clientesDescargados];
            clientesCount = window.store.state.clientes.length;
            window.store.state.indicadores.clientesTotal = clientesCount;
          }
        }
      }

      // 1.1 Descargar Equipos (Equipos!A2:H)
      let equiposCount = 0;
      const resEquipos = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Equipos!A2:H`, {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });

      if (resEquipos.ok) {
        const data = await resEquipos.json();
        if (data.values && data.values.length > 0) {
          const reales = data.values.filter(r => r[0] && r[3]);
          if (reales.length > 0) {
            window.store.state.equipos = reales.map(r => {
              const tipoLower = (r[3] || '').toLowerCase();
              let icono = 'ac';
              if (tipoLower.includes('nevera') || tipoLower.includes('refrig')) icono = 'refrigerator';
              else if (tipoLower.includes('lavadora')) icono = 'washer';

              const modelCap = (r[5] || '').split('/');
              const mod = (modelCap[0] || '').trim() || 'Estándar';
              const cap = (modelCap[1] || '').trim() || (r[5] || '12,000 BTU');

              return {
                id: r[0],
                clienteId: r[1] || '',
                clienteNombre: r[2] || 'Cliente General',
                tipo: r[3] || 'Aire Acondicionado',
                marca: r[4] || 'General',
                modelo: mod,
                capacidad: cap,
                ubicacion: r[6] || 'General',
                ultimoMantenimiento: r[7] || (window.DateUtil ? window.DateUtil.getISODate() : ''),
                proximoMantenimiento: window.DateUtil ? window.DateUtil.calcularFechaMeses(3, r[7] || new Date()) : '',
                estado: 'Operativo',
                icono: icono
              };
            });
            equiposCount = window.store.state.equipos.length;
          }
        }
      }

      // 2. Descargar Servicios (Servicios!A2:I)
      // ['ID', 'Cliente', 'Equipo', 'Tipo Servicio', 'Fecha', 'Hora', 'Técnico', 'Estado', 'Monto (RD$)']
      const resServicios = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Servicios!A2:I`, {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });

      if (resServicios.ok) {
        const data = await resServicios.json();
        if (data.values && data.values.length > 0) {
          const reales = data.values.filter(r => r[0] && r[1]);
          if (reales.length > 0) {
            window.store.state.servicios = reales.map(r => ({
              id: r[0],
              ordenId: r[0],
              clienteNombre: r[1],
              equipoNombre: r[2] || 'Equipo General',
              tipo: r[3] || 'Mantenimiento',
              titulo: `${r[3] || 'Servicio'} - ${r[1]}`,
              fecha: r[4] || new Date().toISOString().split('T')[0],
              fechaFormato: r[4] || 'Hoy',
              hora: r[5] || '9:00 a. m.',
              tecnico: r[6] || 'George Pujols',
              estado: r[7] || 'Programado',
              costo: Number(r[8]) || 0,
              descripcion: 'Servicio registrado y sincronizado desde Google Sheets.'
            }));
            serviciosCount = window.store.state.servicios.length;
            if (window.store.recalcularIndicadoresServicios) {
              window.store.recalcularIndicadoresServicios();
            }
          }
        }
      }

      // Actualizar conteo real de equipos por cliente
      if (Array.isArray(window.store.state.clientes) && Array.isArray(window.store.state.equipos)) {
        window.store.state.clientes.forEach(c => {
          const cnt = window.store.state.equipos.filter(eq =>
            (eq.clienteId && eq.clienteId === c.id) ||
            (eq.clienteNombre && c.nombre && eq.clienteNombre.toLowerCase() === c.nombre.toLowerCase())
          ).length;
          c.equiposCount = cnt;
        });
      }

      // 3. Descargar Facturas (Facturas!A2:G)
      // ['No. Factura', 'Fecha', 'Cliente', 'Concepto', 'Total (RD$)', 'Estado', 'Teléfono']
      const resFacturas = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Facturas!A2:G`, {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });

      if (resFacturas.ok) {
        const data = await resFacturas.json();
        if (data.values && data.values.length > 0) {
          const reales = data.values.filter(r => r[0] && !(r[0] === 'F-000125' && (r[2] || '').includes('Juan Pérez')));
          if (reales.length > 0) {
            window.store.state.facturas = reales.map(r => {
              const parsedFacDate = (window.DateUtil && window.DateUtil.parseDate) ? window.DateUtil.parseDate(r[1]) : null;
              const fechaISO = parsedFacDate
                ? `${parsedFacDate.year}-${String(parsedFacDate.month).padStart(2, '0')}-${String(parsedFacDate.day).padStart(2, '0')}`
                : (window.DateUtil ? window.DateUtil.getISODate() : new Date().toISOString().split('T')[0]);
              return {
                numero: r[0],
                fecha: r[1] || (window.DateUtil ? window.DateUtil.getLocalDateString() : new Date().toLocaleDateString('es-DO')),
                fechaISO,
                fechaTexto: r[1] || 'Hoy',
                clienteNombre: r[2] || 'Cliente',
                clienteTelefono: r[6] || '',
                estado: r[5] || 'Pendiente',
                subtotal: Number(r[4]) || 0,
                descuento: 0,
                total: Number(r[4]) || 0,
                items: [{
                  cantidad: 1,
                  descripcion: r[3] || 'Servicio técnico PUJOLS Servicios',
                  precioUnitario: Number(r[4]) || 0,
                  total: Number(r[4]) || 0
                }]
              };
            });
            facturasCount = window.store.state.facturas.length;
          }
        }
      }

      // 4. Descargar Finanzas (Finanzas!A2:F)
      const resFinanzas = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values/Finanzas!A2:F`, {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      });

      if (resFinanzas.ok) {
        const data = await resFinanzas.json();
        if (data.values && data.values.length > 0) {
          window.store.state.finanzas.transacciones = data.values.map(r => ({
            id: r[0],
            tipo: r[1],
            fecha: r[2],
            concepto: r[3],
            categoria: r[4] || 'General',
            monto: Number(r[5]) || 0
          }));
          finanzasCount = window.store.state.finanzas.transacciones.length;
        } else {
          window.store.state.finanzas.transacciones = [];
        }
      }

      // 5. Recalcular balances reales
      if (window.store && window.store.recalcularFinanzas) {
        window.store.recalcularFinanzas();
      } else {
        const txs = window.store.state.finanzas.transacciones || [];
        const totalIngresos = txs.filter(t => t.tipo === 'Ingreso').reduce((sum, t) => sum + (Number(t.monto) || 0), 0);
        const totalEgresos = txs.filter(t => t.tipo === 'Egreso').reduce((sum, t) => sum + (Number(t.monto) || 0), 0);
        window.store.state.finanzas.ingresos = totalIngresos;
        window.store.state.finanzas.egresos = totalEgresos;
        window.store.state.finanzas.resultadoNeto = totalIngresos - totalEgresos;
        if (window.store.state.indicadores) {
          window.store.state.indicadores.ingresosMes = totalIngresos;
          window.store.state.indicadores.egresosMes = totalEgresos;
          window.store.state.indicadores.resultadoNeto = totalIngresos - totalEgresos;
        }
      }

      // Asegurar que no queden residuos demo
      window.store.state.datosLimpiados = true;
      window.store.saveState();

      if (window.App && window.App.refreshCurrentScreen) {
        window.App.refreshCurrentScreen();
      }

      this.actualizarIndicadorUI();

      if (mostrarAlerta) {
        alert(`✅ ¡Sincronización Exitosa!\n\nSe han actualizado desde Google Sheets:\n• ${clientesCount} clientes\n• ${equiposCount} equipos registrados\n• ${serviciosCount} órdenes de servicio\n• ${facturasCount} facturas\n• ${finanzasCount} movimientos de finanzas\n\nTus dispositivos están sincronizados en tiempo real.`);
      }
    } catch (e) {
      console.warn('Error al descargar datos de Google Sheets:', e);
      if (mostrarAlerta) {
        alert('Hubo un error al actualizar desde Google Sheets: ' + e.message);
      }
    } finally {
      this.isSyncing = false;
    }
  },

  // Limpiar las filas de prueba en Google Sheets conservando los encabezados (fila 1)
  async limpiarHojasParaProduccion() {
    await this.asegurarTokenValido();
    if (!this.spreadsheetId || !this.accessToken) return;

    try {
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${this.spreadsheetId}/values:batchClear`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ranges: [
            'Clientes!A2:K1000',
            'Equipos!A2:H1000',
            'Servicios!A2:I1000',
            'Facturas!A2:G1000',
            'Finanzas!A2:F1000'
          ]
        })
      });
      console.log('Filas de prueba eliminadas de Google Sheets exitosamente.');
    } catch (e) {
      console.warn('Error al limpiar filas en Google Sheets:', e);
    }
  },

  actualizarIndicadorUI() {
    const label = document.getElementById('googleSyncStatusLabel');
    const btn = document.getElementById('btnConectarGoogleTop');

    const email = this.userEmail || localStorage.getItem('pujols_google_email');
    const token = this.accessToken || localStorage.getItem('pujols_google_token');

    if (email) {
      if (label) {
        label.innerHTML = `🟢 <strong>Google Sheets Conectado:</strong> ${email} • Sincronización en tiempo real activa`;
        label.style.color = '#166534';
      }
      if (btn) {
        btn.innerHTML = `✅ Conectado (${email.split('@')[0]})`;
        btn.style.color = '#166534';
        btn.style.borderColor = '#86EFAC';
        btn.style.background = '#F0FDF4';
      }
    } else {
      if (label) {
        label.innerHTML = `⚪ Sincronización con Google Sheets disponible. Pulse para iniciar sesión.`;
        label.style.color = 'var(--text-muted)';
      }
      if (btn) {
        btn.innerHTML = `<span style="display: inline-flex; align-items: center; gap: 6px; pointer-events: none;">
          <svg style="width: 14px; height: 14px;" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
          Conectar Google Sheets
        </span>`;
        btn.style.color = '';
        btn.style.borderColor = '';
        btn.style.background = '#FFFFFF';
      }
    }
  },

  desconectar() {
    this.accessToken = null;
    this.tokenExpiresAt = 0;
    this.userEmail = null;
    this.spreadsheetId = null;
    localStorage.removeItem('pujols_google_token');
    localStorage.removeItem('pujols_google_token_expiry');
    localStorage.removeItem('pujols_google_email');
    localStorage.removeItem('pujols_google_sheet_id');
    this.actualizarIndicadorUI();
    alert('Sesión de Google desconectada de este dispositivo.');
  }
};

window.GoogleSync = GoogleSync;
