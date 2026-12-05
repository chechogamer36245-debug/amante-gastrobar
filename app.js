(() => {
  'use strict';

  const STORAGE_KEY = 'amante_admin_mobile_db_v2';
  const TG_BOT_TOKEN = '9270682271:AAGk9j3ver7_340sKqed_jmEr3Yu2qBl6bk';
  const TG_CHAT_ID = '6343796363';

  const MONTHS_ES = {
    '01': ['Enero', 'Ene'],
    '02': ['Febrero', 'Feb'],
    '03': ['Marzo', 'Mar'],
    '04': ['Abril', 'Abr'],
    '05': ['Mayo', 'May'],
    '06': ['Junio', 'Jun'],
    '07': ['Julio', 'Jul'],
    '08': ['Agosto', 'Ago'],
    '09': ['Septiembre', 'Sep'],
    '10': ['Octubre', 'Oct'],
    '11': ['Noviembre', 'Nov'],
    '12': ['Diciembre', 'Dic']
  };

  const DAYS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

  const CAT_COLORS = {
    Cocteleria: '#f59e0b',
    Cocina: '#fb7185',
    Aseo: '#38bdf8',
    Extras: '#a78bfa',
    Fijos: '#94a3b8',
    Nomina: '#10b981'
  };

  const EXPENSE_CATS = ['Cocteleria', 'Cocina', 'Aseo', 'Extras', 'Fijos'];
  const PAYMENT_METHODS = ['Bold', 'Efectivo', 'Transferencia'];

  const DEFAULT_ROSTER = [
    { nombre: 'Jeydy Abella', rol: 'Cocina / Operación', tarifaHora: 8750, jornadaBase: 70000 },
    { nombre: 'Sebastian Araujo', rol: 'Barra / Servicio', tarifaHora: 8000, jornadaBase: 56000 },
    { nombre: 'Maria', rol: 'Apoyo Servicio', tarifaHora: 7000, jornadaBase: 35000 }
  ];

  // State
  let db = null;
  let state = {
    tab: 'inicio',
    month: '2026-11',
    monthSort: 'recent',
    selectedDay: '', // Inicializado con todayISO() al cargar
    expenseCat: 'ALL',
    expenseMethod: 'ALL',
    expenseQuery: '',
    moreSubtab: 'recetas',
    recipeQuery: '',
    recipeSubtab: 'recetas'
  };

  // --- Utilities ---
  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function formatCOP(val) {
    const n = Math.round(Number(val) || 0);
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 0
    }).format(n);
  }

  function formatShortCOP(val) {
    const n = Number(val) || 0;
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs >= 1000000) return `${sign}$${(abs / 1000000).toFixed(2).replace(/\.00$/, '')}M`;
    if (abs >= 1000) return `${sign}$${Math.round(abs / 1000)}k`;
    return `${sign}$${Math.round(abs)}`;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function todayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function defaultDateForMonth(monthKey) {
    const today = todayISO();
    if (state.selectedDay && (!monthKey || monthKey === 'ALL' || state.selectedDay.startsWith(monthKey))) {
      return state.selectedDay;
    }
    if (!monthKey || monthKey === 'ALL') return today;
    if (today.startsWith(monthKey)) return today;
    return `${monthKey}-01`;
  }

  function getWeekLabel(dateStr) {
    const day = parseInt((dateStr || '').split('-')[2], 10) || 1;
    if (day <= 8) return 'Semana 1';
    if (day <= 15) return 'Semana 2';
    if (day <= 22) return 'Semana 3';
    if (day <= 29) return 'Semana 4';
    return 'Semana 5';
  }

  function shiftISO(dateStr, deltaDays) {
    const [y, m, d] = (dateStr || todayISO()).split('-').map(Number);
    const dt = new Date(y, m - 1, d + deltaDays);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function formatShortDate(dateStr) {
    if (!dateStr || !dateStr.includes('-')) return dateStr || '';
    const [, m, d] = dateStr.split('-').map(Number);
    const monShort = (MONTHS_ES[String(m).padStart(2, '0')] || ['', ''])[1];
    return `${String(d).padStart(2, '0')} ${monShort}`;
  }

  function formatDayLabel(dateStr) {
    if (!dateStr || !dateStr.includes('-')) return dateStr || '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const dayName = DAYS_ES[dt.getDay()] || '';
    const monShort = (MONTHS_ES[String(m).padStart(2, '0')] || ['', ''])[1];
    return `${dayName} ${String(d).padStart(2, '0')} ${monShort}`;
  }

  function formatFullDayLabel(dateStr) {
    if (!dateStr || !dateStr.includes('-')) return dateStr || '';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const dayName = DAYS_ES[dt.getDay()] || '';
    const monFull = (MONTHS_ES[String(m).padStart(2, '0')] || [dateStr, ''])[0];
    return `${dayName} ${String(d).padStart(2, '0')} de ${monFull} ${y}`;
  }

  function getMonthLabel(monthKey) {
    if (monthKey === 'ALL') return 'Todo 2026';
    const [y, m] = monthKey.split('-');
    const info = MONTHS_ES[m];
    return info ? `${info[0]} ${y}` : monthKey;
  }

  function getMonthShort(monthKey) {
    const [, m] = monthKey.split('-');
    return (MONTHS_ES[m] || [monthKey, monthKey])[1];
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2400);
  }

  async function notifyTelegram(htmlText) {
    try {
      await fetch(`https://api.telegram.org/bot${TG_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: TG_CHAT_ID,
          text: htmlText,
          parse_mode: 'HTML'
        })
      });
    } catch (e) {
      // Silencioso si no hay conexión en el celular
    }
  }

  // --- Database Init & Persistence ---
  function getEmptyDB() {
    return {
      workspace: {
        id: '3ededdaa-d0d0-815f-b40b-00037ac2ac20',
        name: 'Amante Administración',
        email: 'amanteadmi@gmail.com',
        auditDate: todayISO()
      },
      annual2026: [],
      dailySales: [],
      expenses: [],
      payroll: [],
      staffRoster: deepClone(DEFAULT_ROSTER),
      partnerPayouts: [],
      cashAudits: [],
      insumos: [],
      recipes: [],
      fixedCosts: []
    };
  }

  function ensureIds(database) {
    if (!database.staffRoster || !database.staffRoster.length) {
      database.staffRoster = deepClone(DEFAULT_ROSTER);
    }
    if (!database.partnerPayouts) {
      database.partnerPayouts = [];
    }
    (database.expenses || []).forEach((e, i) => {
      if (!e._id) e._id = `exp_${i}_${e.date}_${e.valor}`;
    });
    (database.dailySales || []).forEach((s, i) => {
      if (!s._id) s._id = `sal_${i}_${s.date}`;
    });
    (database.payroll || []).forEach((p, i) => {
      if (!p._id) p._id = `pay_${i}_${p.date}`;
    });
    (database.cashAudits || []).forEach((c, i) => {
      if (!c._id) c._id = `aud_${i}_${c.fecha}`;
    });
    return database;
  }

  function computeSeedSignature(d) {
    if (!d) return '';
    const expSum = (d.expenses || []).reduce((a, x) => a + (Number(x.valor) || 0), 0);
    const salSum = (d.dailySales || []).reduce((a, x) => a + (Number(x.toggleTotal) || 0), 0);
    const paySum = (d.payroll || []).reduce((a, x) => a + (Number(x.toggleTotal) || 0), 0);
    const annSum = (d.annual2026 || []).reduce((a, x) => a + (Number(x.ingresosTotal) || 0) + (Number(x.egresosTotal) || 0), 0);
    return `${(d.expenses || []).length}_${(d.dailySales || []).length}_${(d.payroll || []).length}_${expSum}_${salSum}_${paySum}_${annSum}`;
  }

  function loadDB() {
    const seed = typeof window.AMANTE_ADMINISTRACION_DB !== 'undefined'
      ? ensureIds(deepClone(window.AMANTE_ADMINISTRACION_DB))
      : null;
    const seedSig = computeSeedSignature(seed);

    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const savedSig = localStorage.getItem(STORAGE_KEY + '_seed_sig') || '';
      if (saved) {
        const parsed = ensureIds(JSON.parse(saved));
        // Si el seed del servidor cambió (nuevos datos o montos actualizados), refrescar automáticamente
        if (seed && seedSig !== savedSig) {
          db = seed;
          localStorage.setItem(STORAGE_KEY + '_seed_sig', seedSig);
          saveDB();
          return;
        }
        db = parsed;
        return;
      }
    } catch (err) {
      console.warn('No se pudo leer localStorage:', err);
    }

    if (seed) {
      db = seed;
      try { localStorage.setItem(STORAGE_KEY + '_seed_sig', seedSig); } catch (e) {}
      saveDB();
    } else {
      db = getEmptyDB();
    }
  }

  function saveDB() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (err) {
      showToast('Error al guardar en el teléfono');
    }
  }

  function syncMonthToAnnual(monthKey) {
    if (!monthKey || monthKey === 'ALL') return;
    const sales = db.dailySales.filter(s => s.month === monthKey);
    const exps = db.expenses.filter(e => e.month === monthKey);
    const pays = db.payroll.filter(p => p.month === monthKey);
    if (!sales.length && !exps.length && !pays.length) return;

    const ingresosTotal = sales.reduce((a, b) => a + (Number(b.toggleTotal) || 0), 0);
    const nominaTotal = pays.reduce((a, b) => a + (Number(b.toggleTotal) || 0), 0);
    const facturasTotal = exps.reduce((a, b) => a + (Number(b.valor) || 0), 0);
    const egresosTotal = facturasTotal + nominaTotal;

    const sumCat = c => exps.filter(e => e.cat === c).reduce((a, b) => a + (Number(b.valor) || 0), 0);
    const sumFixedMatch = regex => exps
      .filter(e => e.cat === 'Fijos' && regex.test(`${e.concepto} ${e.proveedor}`))
      .reduce((a, b) => a + (Number(b.valor) || 0), 0);

    const luz = sumFixedMatch(/luz|energ|electrohuila/i);
    const claro = sumFixedMatch(/claro|internet/i);
    const agua = sumFixedMatch(/agua|acueducto|ceibas/i);
    const gas = sumFixedMatch(/gas/i);
    const pazzi = sumFixedMatch(/pazzi|pos/i);
    const renta = sumFixedMatch(/renta|arriendo/i);

    let entry = db.annual2026.find(m => m.monthKey === monthKey);
    if (!entry) {
      entry = {
        monthKey,
        label: getMonthLabel(monthKey),
        short: getMonthShort(monthKey),
        status: 'En Curso',
        ingresosTotal: 0,
        egresosTotal: 0,
        netoNotion: 0,
        nominaTotal: 0,
        breakdown: {}
      };
      db.annual2026.push(entry);
      db.annual2026.sort((a, b) => a.monthKey.localeCompare(b.monthKey));
    }

    entry.ingresosTotal = ingresosTotal;
    entry.nominaTotal = nominaTotal;
    entry.egresosTotal = egresosTotal;
    entry.netoNotion = ingresosTotal - egresosTotal;
    entry.breakdown = {
      Empleados: nominaTotal,
      Cocteleria: sumCat('Cocteleria'),
      Cocinas: sumCat('Cocina'),
      Aseo: sumCat('Aseo'),
      Extras: sumCat('Extras'),
      Luz: luz,
      Claro: claro,
      Agua: agua,
      Gas: gas,
      Pazzi: pazzi,
      Renta: renta
    };
  }

  function calculateRecipe(recipe) {
    const insMap = Object.fromEntries((db.insumos || []).map(i => [i.id, i]));
    const list = recipe.ingredientes || recipe.items || [];
    let costoTotal = 0;
    const ingredientesDetallados = list.map(item => {
      const ins = insMap[item.insumoId];
      const qty = Number(item.cantidad ?? item.qty ?? 0);
      const unitCost = ins && ins.cantidad > 0 ? (Number(ins.precioCompra) / Number(ins.cantidad)) : 0;
      const subtotal = unitCost * qty;
      costoTotal += subtotal;
      return {
        insumoId: item.insumoId,
        cantidad: qty,
        nombre: ins ? ins.nombre : item.insumoId,
        unidad: ins ? ins.unidad : 'und',
        costoUnitario: unitCost,
        subtotal
      };
    });
    const pvp = Number(recipe.pvp) || 0;
    const utilidad = pvp - costoTotal;
    const margenPct = pvp > 0 ? (utilidad / pvp) * 100 : 0;
    const costoPct = pvp > 0 ? (costoTotal / pvp) * 100 : 0;
    return {
      ...recipe,
      subcategoria: recipe.subcategoria || recipe.subcat || 'Carta General',
      preparacion: recipe.preparacion || recipe.desc || '',
      costoTotal: Math.round(costoTotal),
      utilidad: Math.round(utilidad),
      margenPct: Number(margenPct.toFixed(1)),
      costoPct: Number(costoPct.toFixed(1)),
      ingredientesDetallados
    };
  }

  function getAvailableMonths() {
    const set = new Set();
    const currentMonth = todayISO().slice(0, 7);
    if (currentMonth) set.add(currentMonth);
    (db.dailySales || []).forEach(s => s.month && set.add(s.month));
    (db.expenses || []).forEach(e => e.month && set.add(e.month));
    (db.payroll || []).forEach(p => p.month && set.add(p.month));
    (db.annual2026 || []).forEach(a => a.monthKey && (a.ingresosTotal > 0 || a.egresosTotal > 0) && set.add(a.monthKey));
    return Array.from(set).sort().reverse();
  }

  function populateMonthSelector() {
    const sel = document.getElementById('month-selector');
    const months = getAvailableMonths();
    if (state.month !== 'ALL' && !months.includes(state.month) && months.length) {
      state.month = months[0];
    }
    const opts = months.map(m => `<option value="${m}">${getMonthShort(m)} ${m.slice(0, 4)}</option>`);
    opts.push(`<option value="ALL">Todo 2026</option>`);
    sel.innerHTML = opts.join('');
    sel.value = state.month;
  }

  function filterByMonth(arr) {
    if (state.month === 'ALL') return arr;
    return arr.filter(x => x.month === state.month);
  }

  function getMonthSummary() {
    if (state.month === 'ALL') {
      const annual = db.annual2026 || [];
      const ingresos = annual.reduce((a, m) => a + (Number(m.ingresosTotal) || 0), 0);
      const egresos = annual.reduce((a, m) => a + (Number(m.egresosTotal) || 0), 0);
      const nomina = annual.reduce((a, m) => a + (Number(m.nominaTotal) || 0), 0);
      const facturas = egresos - nomina;
      const byCat = {
        Nomina: nomina,
        Cocteleria: annual.reduce((a, m) => a + (m.breakdown?.Cocteleria || 0), 0),
        Cocina: annual.reduce((a, m) => a + (m.breakdown?.Cocinas || 0), 0),
        Fijos: annual.reduce((a, m) => a + (m.breakdown?.Luz || 0) + (m.breakdown?.Claro || 0) + (m.breakdown?.Agua || 0) + (m.breakdown?.Gas || 0) + (m.breakdown?.Pazzi || 0) + (m.breakdown?.Renta || 0), 0),
        Extras: annual.reduce((a, m) => a + (m.breakdown?.Extras || 0), 0),
        Aseo: annual.reduce((a, m) => a + (m.breakdown?.Aseo || 0), 0)
      };
      return { ingresos, egresos, nomina, facturas, neto: ingresos - egresos, byCat, label: 'Acumulado 2026 (Feb–Nov)' };
    }

    const sales = filterByMonth(db.dailySales || []);
    const exps = filterByMonth(db.expenses || []);
    const pays = filterByMonth(db.payroll || []);
    const annualEntry = (db.annual2026 || []).find(m => m.monthKey === state.month);

    // Si es un mes histórico sin desglose diario (ej. Abr-Ago), usar annual2026
    if (!sales.length && !exps.length && !pays.length && annualEntry) {
      const b = annualEntry.breakdown || {};
      const byCat = {
        Nomina: annualEntry.nominaTotal || 0,
        Cocteleria: b.Cocteleria || 0,
        Cocina: b.Cocinas || 0,
        Fijos: (b.Luz || 0) + (b.Claro || 0) + (b.Agua || 0) + (b.Gas || 0) + (b.Pazzi || 0) + (b.Renta || 0),
        Extras: b.Extras || 0,
        Aseo: b.Aseo || 0
      };
      return {
        ingresos: annualEntry.ingresosTotal,
        egresos: annualEntry.egresosTotal,
        nomina: annualEntry.nominaTotal,
        facturas: annualEntry.egresosTotal - annualEntry.nominaTotal,
        neto: annualEntry.netoNotion,
        byCat,
        label: `${getMonthLabel(state.month)} · ${annualEntry.status}`
      };
    }

    const ingresos = sales.reduce((a, s) => a + (Number(s.toggleTotal) || 0), 0);
    const nomina = pays.reduce((a, p) => a + (Number(p.toggleTotal) || 0), 0);
    const facturas = exps.reduce((a, e) => a + (Number(e.valor) || 0), 0);
    const egresos = facturas + nomina;

    const byCat = {
      Nomina: nomina,
      Cocteleria: exps.filter(e => e.cat === 'Cocteleria').reduce((a, e) => a + (Number(e.valor) || 0), 0),
      Cocina: exps.filter(e => e.cat === 'Cocina').reduce((a, e) => a + (Number(e.valor) || 0), 0),
      Fijos: exps.filter(e => e.cat === 'Fijos').reduce((a, e) => a + (Number(e.valor) || 0), 0),
      Extras: exps.filter(e => e.cat === 'Extras').reduce((a, e) => a + (Number(e.valor) || 0), 0),
      Aseo: exps.filter(e => e.cat === 'Aseo').reduce((a, e) => a + (Number(e.valor) || 0), 0)
    };

    const statusText = annualEntry ? annualEntry.status : 'En Curso';
    return { ingresos, egresos, nomina, facturas, neto: ingresos - egresos, byCat, label: `${getMonthLabel(state.month)} · ${statusText}` };
  }

  // Resumen completo de un día específico (por defecto HOY: todayISO())
  function getDaySummary(dateStr) {
    const sales = (db.dailySales || []).filter(s => s.date === dateStr && (Number(s.toggleTotal) || 0) > 0);
    const exps = (db.expenses || []).filter(e => e.date === dateStr);
    const pays = (db.payroll || []).filter(p => p.date === dateStr);

    const ventaTotal = sales.reduce((a, s) => a + (Number(s.toggleTotal) || 0), 0);
    const efectivo = sales.reduce((a, s) => a + (Number(s.efectivo) || 0), 0);
    const transf = sales.reduce((a, s) => a + (Number(s.transferencias) || 0), 0);
    const dataf = sales.reduce((a, s) => a + (Number(s.datafono) || 0), 0);
    const bebidas = sales.reduce((a, s) => a + (Number(s.bebidas) || 0), 0);
    const cocina = sales.reduce((a, s) => a + (Number(s.cocina) || 0), 0);

    const gastosTotal = exps.reduce((a, e) => a + (Number(e.valor) || 0), 0);
    const nominaTotal = pays.reduce((a, p) => a + (Number(p.toggleTotal) || 0), 0);
    const turnosCount = pays.reduce((a, p) => a + (p.shifts ? p.shifts.length : 0), 0);
    const horasTotal = pays.reduce((a, p) => a + (p.shifts || []).reduce((x, sh) => x + (Number(sh.horas) || 0), 0), 0);
    const netoDia = ventaTotal - gastosTotal - nominaTotal;

    // Último cierre con ventas > 0 registrado en la base
    const latestSale = [...(db.dailySales || [])]
      .filter(s => (Number(s.toggleTotal) || 0) > 0)
      .sort((a, b) => b.date.localeCompare(a.date))[0] || null;

    return {
      dateStr,
      sales,
      exps,
      pays,
      ventaTotal,
      efectivo,
      transf,
      dataf,
      bebidas,
      cocina,
      gastosTotal,
      nominaTotal,
      turnosCount,
      horasTotal,
      netoDia,
      latestSale
    };
  }

  function getRecentActiveDates(limit = 7) {
    const today = todayISO();
    const mFilter = state.month;
    const dateSet = new Set();
    if (mFilter === 'ALL' || today.startsWith(mFilter)) {
      dateSet.add(today);
    }
    (db.dailySales || []).forEach(s => {
      if ((Number(s.toggleTotal) || 0) > 0 && (mFilter === 'ALL' || s.month === mFilter)) dateSet.add(s.date);
    });
    (db.expenses || []).forEach(e => {
      if (e.date && (mFilter === 'ALL' || e.month === mFilter)) dateSet.add(e.date);
    });
    (db.payroll || []).forEach(p => {
      if (p.date && (mFilter === 'ALL' || p.month === mFilter)) dateSet.add(p.date);
    });
    return Array.from(dateSet).sort().reverse().slice(0, limit);
  }

  function syncDayToMonth(monthKey) {
    const today = todayISO();
    if (monthKey === 'ALL' || today.startsWith(monthKey)) {
      state.selectedDay = today;
      return;
    }
    const dates = getRecentActiveDates(1);
    state.selectedDay = dates.length ? dates[0] : `${monthKey}-01`;
  }

  // --- Bottom Sheet Controller ---
  function openSheet(title, htmlContent, onMount) {
    document.getElementById('sheet-title').textContent = title;
    const body = document.getElementById('sheet-body');
    body.innerHTML = htmlContent;
    document.getElementById('sheet-overlay').classList.add('open');
    if (typeof onMount === 'function') onMount(body);
  }

  function closeSheet() {
    document.getElementById('sheet-overlay').classList.remove('open');
  }

  // --- Views ---
  function render() {
    if (!state.selectedDay) state.selectedDay = todayISO();
    populateMonthSelector();
    const view = document.getElementById('app-view');
    const sub = document.getElementById('header-subtitle');
    sub.textContent = `Hoy: ${formatDayLabel(todayISO())} · ${db.expenses.length} gastos · ${db.payroll.length} jornadas`;

    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === state.tab);
    });

    if (state.tab === 'inicio') view.innerHTML = renderInicio();
    else if (state.tab === 'gastos') view.innerHTML = renderGastos();
    else if (state.tab === 'nomina') view.innerHTML = renderNomina();
    else if (state.tab === 'ventas') view.innerHTML = renderVentas();
    else if (state.tab === 'mas') view.innerHTML = renderMas();

    bindViewEvents();
  }

  function renderTodaySection() {
    const today = todayISO();
    const activeDay = state.selectedDay || today;
    const isToday = activeDay === today;
    const dSum = getDaySummary(activeDay);
    const recentDates = getRecentActiveDates(8);

    const dayPillsHtml = recentDates.map(dt => {
      const lbl = dt === today ? 'Hoy' : formatShortDate(dt);
      return `<button class="pill ${dt === activeDay ? 'active' : ''}" data-select-day="${dt}">${esc(lbl)}</button>`;
    }).join('');

    // Lista de movimientos registrados en ese día exacto
    const movRows = [];

    dSum.sales.forEach(s => {
      movRows.push(`
        <div class="today-mov-row" data-inspect-sale="${esc(s._id)}" style="cursor:pointer">
          <div class="today-mov-left">
            <div class="today-mov-title">💵 Cierre de Ventas (${esc(s.dayLabel || formatDayLabel(s.date))})</div>
            <div class="today-mov-sub">Efectivo ${formatCOP(s.efectivo)} · Transf. ${formatCOP(s.transferencias)} · Datáfono ${formatCOP(s.datafono)}</div>
            <div class="today-mov-sub">🍸 Bebidas ${formatCOP(s.bebidas)} · 🍔 Cocina ${formatCOP(s.cocina)}${s.notas ? ` · ${esc(s.notas)}` : ''}</div>
          </div>
          <div class="today-mov-val num text-green">+${formatCOP(s.toggleTotal)}</div>
        </div>
      `);
    });

    dSum.exps.forEach(e => {
      movRows.push(`
        <div class="today-mov-row" data-inspect-expense="${esc(e._id)}" style="cursor:pointer">
          <div class="today-mov-left">
            <div class="today-mov-title">🧾 ${esc(e.proveedor || 'Proveedor')} — ${esc(e.concepto || 'Gasto')}</div>
            <div class="today-mov-sub">Categoría: ${esc(e.cat)} · Pago: ${esc(e.metodo)} · ${esc(e.week || '')}</div>
          </div>
          <div class="today-mov-val num text-red">-${formatCOP(e.valor)}</div>
        </div>
      `);
    });

    dSum.pays.forEach(p => {
      const empDetail = (p.shifts || [])
        .map(sh => `${sh.empleado} (${sh.horas}h: ${formatCOP(sh.jornada)}${sh.propinas ? ` + ${formatCOP(sh.propinas)} prop.` : ''})`)
        .join(' · ');
      movRows.push(`
        <div class="today-mov-row">
          <div class="today-mov-left">
            <div class="today-mov-title">👥 Nómina del Día (${(p.shifts || []).length} turnos)</div>
            <div class="today-mov-sub">${esc(empDetail || 'Jornada registrada')}</div>
          </div>
          <div class="today-mov-val num text-amber">-${formatCOP(p.toggleTotal)}</div>
        </div>
      `);
    });

    const latestClosureHint = (dSum.ventaTotal === 0 && dSum.latestSale && dSum.latestSale.date !== activeDay)
      ? `<div class="today-mov-row" data-select-day="${esc(dSum.latestSale.date)}" style="cursor:pointer;border-color:rgba(245,158,11,0.3);background:rgba(245,158,11,0.06)">
           <div class="today-mov-left">
             <div class="today-mov-title" style="color:var(--accent)">📌 Último cierre de ventas registrado: ${esc(formatDayLabel(dSum.latestSale.date))}</div>
             <div class="today-mov-sub">Venta: ${formatCOP(dSum.latestSale.toggleTotal)} (Bebidas ${formatCOP(dSum.latestSale.bebidas)} · Cocina ${formatCOP(dSum.latestSale.cocina)}) — Toca para ver ese día</div>
           </div>
           <div class="today-mov-val num text-amber">${formatCOP(dSum.latestSale.toggleTotal)}</div>
         </div>`
      : '';

    const movementsBlock = movRows.length
      ? `<div class="today-movements">
           <div style="font-size:11.5px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em">
             Movimientos del día (${movRows.length})
           </div>
           ${movRows.join('')}
           ${latestClosureHint}
         </div>`
      : `<div class="today-movements">
           <div style="font-size:12px;color:var(--text-muted)">
             Aún no hay movimientos registrados en <strong>${esc(formatDayLabel(activeDay))}</strong>. Usa los botones de abajo para registrar hoy.
           </div>
           ${latestClosureHint}
         </div>`;

    return `
      <section class="card-today">
        <div class="today-header">
          <div>
            <span class="today-badge-live">
              <span class="live-dot"></span>
              ${isToday ? 'HOY EN VIVO' : esc(formatShortDate(activeDay).toUpperCase())}
            </span>
            <h2 class="today-title">${esc(formatDayLabel(activeDay))}</h2>
            <div class="today-sub">${esc(getWeekLabel(activeDay))} · ${esc(getMonthLabel(activeDay.slice(0, 7)))}</div>
          </div>
          <div class="date-stepper" aria-label="Cambiar fecha">
            <button type="button" class="date-step-btn" data-step-day="-1" aria-label="Día anterior">‹</button>
            <label class="date-cal-wrap" title="Elegir fecha">
              <span>${isToday ? 'Hoy' : esc(formatShortDate(activeDay))}</span>
              <input type="date" id="today-date-picker" class="date-cal-input" value="${esc(activeDay)}" aria-label="Elegir fecha" />
            </label>
            <button type="button" class="date-step-btn" data-step-day="1" aria-label="Día siguiente">›</button>
          </div>
        </div>

        <div class="pills-scroll" style="margin-bottom:10px">${dayPillsHtml}</div>

        <div class="today-grid-2x2">
          <div class="today-stat-box">
            <div class="today-stat-label"><span>💵 Ventas del Día</span><span class="text-green">●</span></div>
            <div class="today-stat-val num text-green">${formatCOP(dSum.ventaTotal)}</div>
            <div class="today-stat-meta">
              ${dSum.ventaTotal > 0
                ? `Efec ${formatCOP(dSum.efectivo)} · Transf ${formatCOP(dSum.transf)} · Datáf ${formatCOP(dSum.dataf)}`
                : 'Sin cierre de caja aún'}
            </div>
          </div>

          <div class="today-stat-box">
            <div class="today-stat-label"><span>🧾 Gastos del Día</span><span class="text-red">●</span></div>
            <div class="today-stat-val num text-red">${formatCOP(dSum.gastosTotal)}</div>
            <div class="today-stat-meta">${dSum.exps.length} factura(s) registrada(s)</div>
          </div>

          <div class="today-stat-box">
            <div class="today-stat-label"><span>👥 Nómina del Día</span><span class="text-amber">●</span></div>
            <div class="today-stat-val num text-amber">${formatCOP(dSum.nominaTotal)}</div>
            <div class="today-stat-meta">${dSum.turnosCount} turno(s) · ${dSum.horasTotal} horas</div>
          </div>

          <div class="today-stat-box">
            <div class="today-stat-label"><span>⚖️ Balance del Día</span><span>●</span></div>
            <div class="today-stat-val num ${dSum.netoDia >= 0 ? 'text-green' : 'text-red'}">${dSum.netoDia > 0 ? '+' : ''}${formatCOP(dSum.netoDia)}</div>
            <div class="today-stat-meta">Ventas − Gastos − Nómina</div>
          </div>
        </div>

        ${movementsBlock}
      </section>
    `;
  }

  function renderInicio() {
    const sum = getMonthSummary();
    const netoClass = sum.neto >= 0 ? 'pos' : 'neg';
    const netoSign = sum.neto > 0 ? '+' : '';

    const catRows = [
      { key: 'Nomina', label: 'Nómina y Propinas', color: CAT_COLORS.Nomina },
      { key: 'Cocteleria', label: 'Coctelería y Licores', color: CAT_COLORS.Cocteleria },
      { key: 'Fijos', label: 'Fijos (Renta y Servicios)', color: CAT_COLORS.Fijos },
      { key: 'Cocina', label: 'Cocina e Insumos', color: CAT_COLORS.Cocina },
      { key: 'Extras', label: 'Extras y Publicidad', color: CAT_COLORS.Extras },
      { key: 'Aseo', label: 'Aseo y Desechables', color: CAT_COLORS.Aseo }
    ].sort((a, b) => (sum.byCat[b.key] || 0) - (sum.byCat[a.key] || 0));

    const barsHtml = catRows.map(r => {
      const val = sum.byCat[r.key] || 0;
      const pct = sum.egresos > 0 ? Math.round((val / sum.egresos) * 100) : 0;
      return `
        <div>
          <div class="bar-row-head">
            <span>${r.label}</span>
            <span class="num"><strong>${formatCOP(val)}</strong> <span class="text-dim">(${pct}%)</span></span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width:${pct}%;background:${r.color}"></div>
          </div>
        </div>
      `;
    }).join('');

    const audits = [...(db.cashAudits || [])].sort((a, b) => b.fecha.localeCompare(a.fecha));
    const lastBold = audits.find(a => /bold/i.test(a.cuenta));
    const lastCash = audits.find(a => /efectivo/i.test(a.cuenta));

    return `
      ${renderTodaySection()}

      <section class="quick-actions">
        <button class="quick-btn" data-action="new-expense">
          <div class="quick-icon" style="background:var(--red-soft);color:var(--red)">−</div>
          <span>+ Gasto Hoy</span>
        </button>
        <button class="quick-btn" data-action="new-payroll">
          <div class="quick-icon" style="background:var(--purple-soft);color:var(--purple)">👤</div>
          <span>+ Nómina Hoy</span>
        </button>
        <button class="quick-btn" data-action="new-sale">
          <div class="quick-icon" style="background:var(--green-soft);color:var(--green)">+</div>
          <span>+ Venta Hoy</span>
        </button>
      </section>

      <section class="card-hero">
        <div class="hero-label">
          <span>Consolidado del Mes</span>
          <span>${esc(sum.label)}</span>
        </div>
        <div class="hero-value num ${netoClass}">${netoSign}${formatCOP(sum.neto)}</div>
        <div class="kpi-grid">
          <div class="kpi-box">
            <div class="kpi-box-label"><span style="color:var(--green)">●</span> Ingresos Mes</div>
            <div class="kpi-box-val num text-green">${formatCOP(sum.ingresos)}</div>
            <div class="kpi-box-sub">Ventas acumuladas</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-box-label"><span style="color:var(--red)">●</span> Egresos Mes</div>
            <div class="kpi-box-val num text-red">${formatCOP(sum.egresos)}</div>
            <div class="kpi-box-sub">Compras ${formatCOP(sum.facturas)} + Nómina ${formatCOP(sum.nomina)}</div>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="section-head">
          <h3 class="section-title">¿En qué se fue el dinero? (${esc(getMonthShort(state.month))})</h3>
          <span class="section-meta num">${formatCOP(sum.egresos)}</span>
        </div>
        <div class="bar-list">${barsHtml}</div>
      </section>

      <section class="card">
        <div class="section-head">
          <h3 class="section-title">Últimos saldos reales (Arqueo)</h3>
          <button class="pill" style="padding:4px 10px;font-size:11px" data-action="new-audit">+ Arqueo</button>
        </div>
        <div class="kpi-grid">
          <div class="kpi-box">
            <div class="kpi-box-label">💳 Bold (Banco)</div>
            <div class="kpi-box-val num">${lastBold ? formatCOP(lastBold.saldo) : '$0'}</div>
            <div class="kpi-box-sub">${lastBold ? `${formatDayLabel(lastBold.fecha)} · ${esc(lastBold.nota || 'Verificado')}` : 'Sin registro'}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-box-label">💵 Efectivo (Sergio)</div>
            <div class="kpi-box-val num">${lastCash ? formatCOP(lastCash.saldo) : '$0'}</div>
            <div class="kpi-box-sub">${lastCash ? `${formatDayLabel(lastCash.fecha)} · ${esc(lastCash.nota || 'Verificado')}` : 'Sin registro'}</div>
          </div>
        </div>
      </section>

      ${renderMonthsSection()}
    `;
  }

  function renderMonthPillsBar() {
    const months = getAvailableMonths();
    const pills = [
      `<button class="month-pill ${state.month === 'ALL' ? 'active' : ''}" data-pick-month="ALL">Todo 2026</button>`,
      ...months.map(m => `<button class="month-pill ${state.month === m ? 'active' : ''}" data-pick-month="${esc(m)}">${esc(getMonthShort(m))} ${m.slice(2, 4)}</button>`)
    ];
    return `<div class="month-pills-bar" aria-label="Selector rápido de meses">${pills.join('')}</div>`;
  }

  function getMonthBreakdown(m) {
    const b = m.breakdown || {};
    const fijos = (b.Luz || 0) + (b.Claro || 0) + (b.Agua || 0) + (b.Gas || 0) + (b.Pazzi || 0) + (b.Renta || 0);
    return {
      Nomina: m.nominaTotal || 0,
      Cocteleria: b.Cocteleria || 0,
      Cocinas: b.Cocinas || 0,
      Fijos: fijos,
      Extras: b.Extras || 0,
      Aseo: b.Aseo || 0
    };
  }

  function renderMonthsSection() {
    const rawAnnual = [...(db.annual2026 || [])].sort((a, b) => a.monthKey.localeCompare(b.monthKey));
    const currentMonthKey = todayISO().slice(0, 7);
    if (currentMonthKey && !rawAnnual.some(x => x.monthKey === currentMonthKey)) {
      const sales = (db.dailySales || []).filter(s => s.month === currentMonthKey);
      const exps = (db.expenses || []).filter(e => e.month === currentMonthKey);
      const pays = (db.payroll || []).filter(p => p.month === currentMonthKey);
      const ing = sales.reduce((a, s) => a + (Number(s.toggleTotal) || 0), 0);
      const nom = pays.reduce((a, p) => a + (Number(p.toggleTotal) || 0), 0);
      const fact = exps.reduce((a, e) => a + (Number(e.valor) || 0), 0);
      rawAnnual.push({
        monthKey: currentMonthKey,
        label: getMonthLabel(currentMonthKey),
        short: getMonthShort(currentMonthKey),
        status: 'En Curso',
        ingresosTotal: ing,
        egresosTotal: fact + nom,
        nominaTotal: nom,
        netoNotion: ing - (fact + nom),
        breakdown: {
          Cocteleria: exps.filter(e => e.cat === 'Cocteleria').reduce((a, e) => a + (Number(e.valor) || 0), 0),
          Cocinas: exps.filter(e => e.cat === 'Cocina').reduce((a, e) => a + (Number(e.valor) || 0), 0),
          Extras: exps.filter(e => e.cat === 'Extras').reduce((a, e) => a + (Number(e.valor) || 0), 0),
          Aseo: exps.filter(e => e.cat === 'Aseo').reduce((a, e) => a + (Number(e.valor) || 0), 0),
          Renta: exps.filter(e => e.cat === 'Fijos').reduce((a, e) => a + (Number(e.valor) || 0), 0)
        }
      });
    }

    const totalIng = rawAnnual.reduce((a, m) => a + (Number(m.ingresosTotal) || 0), 0);
    const totalEgr = rawAnnual.reduce((a, m) => a + (Number(m.egresosTotal) || 0), 0);
    const totalNet = totalIng - totalEgr;
    const globalMargin = totalIng > 0 ? Math.round((totalNet / totalIng) * 100) : 0;
    const bestMonth = [...rawAnnual].sort((a, b) => b.ingresosTotal - a.ingresosTotal)[0];

    // Map previous month net for MoM delta
    const prevByKey = {};
    for (let i = 0; i < rawAnnual.length; i++) {
      prevByKey[rawAnnual[i].monthKey] = i > 0 ? rawAnnual[i - 1] : null;
    }

    let list = [...rawAnnual];
    if (state.monthSort === 'sales') list.sort((a, b) => b.ingresosTotal - a.ingresosTotal);
    else if (state.monthSort === 'profit') list.sort((a, b) => b.netoNotion - a.netoNotion);
    else if (state.monthSort === 'positive') list = list.filter(m => m.netoNotion >= 0).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
    else list.sort((a, b) => b.monthKey.localeCompare(a.monthKey));

    const maxVal = Math.max(1, ...rawAnnual.map(m => Math.max(m.ingresosTotal, m.egresosTotal)));

    const cardsHtml = list.length ? list.map(m => {
      const incW = Math.round((m.ingresosTotal / maxVal) * 100);
      const expW = Math.round((m.egresosTotal / maxVal) * 100);
      const isActive = state.month === m.monthKey;
      const netColor = m.netoNotion >= 0 ? 'text-green' : 'text-red';
      const netSign = m.netoNotion > 0 ? '+' : '';
      const marginPct = m.ingresosTotal > 0 ? Math.round((m.netoNotion / m.ingresosTotal) * 100) : 0;

      const prev = prevByKey[m.monthKey];
      let deltaHtml = '';
      if (prev && (prev.ingresosTotal > 0 || m.ingresosTotal > 0)) {
        const diffIng = m.ingresosTotal - prev.ingresosTotal;
        const dSign = diffIng >= 0 ? '▲ +' : '▼ ';
        const dCls = diffIng >= 0 ? 'text-green' : 'text-red';
        deltaHtml = `<span class="${dCls}" style="font-size:10.5px;font-weight:600">${dSign}${formatCOP(diffIng)} vs ${esc(prev.short || getMonthShort(prev.monthKey))}</span>`;
      }

      const bk = getMonthBreakdown(m);

      return `
        <article class="month-card ${isActive ? 'active' : ''}">
          <div class="month-card-head">
            <div>
              <div class="month-card-title">
                <span>${esc(m.label)}</span>
                <span class="month-badge">${esc(m.status)}</span>
                ${isActive ? '<span class="month-badge current">Activo</span>' : ''}
              </div>
              ${deltaHtml ? `<div style="margin-top:3px">${deltaHtml}</div>` : ''}
            </div>
            <div class="month-card-net">
              <div class="month-card-net-val num ${netColor}">${netSign}${formatCOP(m.netoNotion)}</div>
              <div class="month-card-net-sub num">Margen: ${marginPct}%</div>
            </div>
          </div>

          <div class="month-bars">
            <div class="month-bar-row">
              <div class="bar-track" style="flex:1;height:6px"><div class="bar-fill" style="width:${incW}%;background:var(--green)"></div></div>
              <span class="month-bar-label num text-green">Ing: ${formatCOP(m.ingresosTotal)}</span>
            </div>
            <div class="month-bar-row">
              <div class="bar-track" style="flex:1;height:6px"><div class="bar-fill" style="width:${expW}%;background:var(--red)"></div></div>
              <span class="month-bar-label num text-red">Egr: ${formatCOP(m.egresosTotal)}</span>
            </div>
          </div>

          <div class="month-mini-grid">
            <div class="month-mini-item"><span>Nómina</span><strong class="num">${formatCOP(bk.Nomina)}</strong></div>
            <div class="month-mini-item"><span>Coctelería</span><strong class="num">${formatCOP(bk.Cocteleria)}</strong></div>
            <div class="month-mini-item"><span>Cocina</span><strong class="num">${formatCOP(bk.Cocinas)}</strong></div>
            <div class="month-mini-item"><span>Fijos</span><strong class="num">${formatCOP(bk.Fijos)}</strong></div>
            <div class="month-mini-item"><span>Extras</span><strong class="num">${formatCOP(bk.Extras)}</strong></div>
            <div class="month-mini-item"><span>Aseo</span><strong class="num">${formatCOP(bk.Aseo)}</strong></div>
          </div>

          <div class="month-card-actions">
            <button class="month-btn ${isActive ? 'primary' : ''}" data-pick-month="${esc(m.monthKey)}">${isActive ? '✓ Mes Activo' : 'Abrir Mes'}</button>
            <button class="month-btn" data-inspect-month="${esc(m.monthKey)}">Ver Detalle</button>
          </div>
        </article>
      `;
    }).join('') : `<div class="empty-state">No hay meses que coincidan con este filtro.</div>`;

    return `
      <section class="card">
        <div class="section-head">
          <h3 class="section-title">Meses 2026 (${rawAnnual.length})</h3>
          <span class="section-meta">${globalMargin}% margen global</span>
        </div>

        <div class="annual-kpis">
          <div class="annual-kpi">
            <div class="annual-kpi-label">Ingresos 2026</div>
            <div class="annual-kpi-val num text-green">${formatCOP(totalIng)}</div>
            <div class="annual-kpi-sub">Mejor: ${bestMonth ? `${esc(bestMonth.short)} (${formatCOP(bestMonth.ingresosTotal)})` : '—'}</div>
          </div>
          <div class="annual-kpi">
            <div class="annual-kpi-label">Balance Neto 2026</div>
            <div class="annual-kpi-val num ${totalNet >= 0 ? 'text-green' : 'text-red'}">${totalNet > 0 ? '+' : ''}${formatCOP(totalNet)}</div>
            <div class="annual-kpi-sub">Egresos: ${formatCOP(totalEgr)}</div>
          </div>
        </div>

        <div class="filter-pills" style="margin-bottom:12px">
          <button class="pill ${state.monthSort === 'recent' ? 'active' : ''}" data-month-sort="recent">Recientes</button>
          <button class="pill ${state.monthSort === 'sales' ? 'active' : ''}" data-month-sort="sales">Mayor Venta</button>
          <button class="pill ${state.monthSort === 'profit' ? 'active' : ''}" data-month-sort="profit">Mejor Utilidad</button>
          <button class="pill ${state.monthSort === 'positive' ? 'active' : ''}" data-month-sort="positive">Solo Positivos</button>
        </div>

        <div class="month-cards-list">${cardsHtml}</div>
      </section>
    `;
  }

  function openMonthDetailSheet(monthKey) {
    const m = (db.annual2026 || []).find(x => x.monthKey === monthKey) || {
      monthKey,
      label: getMonthLabel(monthKey),
      status: 'En Curso',
      ingresosTotal: 0,
      egresosTotal: 0,
      nominaTotal: 0,
      netoNotion: 0,
      breakdown: {}
    };
    const bk = getMonthBreakdown(m);
    const margin = m.ingresosTotal > 0 ? Math.round((m.netoNotion / m.ingresosTotal) * 100) : 0;
    const rows = [
      { name: 'Nómina y Propinas', val: bk.Nomina, color: CAT_COLORS.Nomina },
      { name: 'Coctelería y Licores', val: bk.Cocteleria, color: CAT_COLORS.Cocteleria },
      { name: 'Fijos (Renta y Servicios)', val: bk.Fijos, color: CAT_COLORS.Fijos },
      { name: 'Cocina e Insumos', val: bk.Cocinas, color: CAT_COLORS.Cocina },
      { name: 'Extras y Publicidad', val: bk.Extras, color: CAT_COLORS.Extras },
      { name: 'Aseo y Desechables', val: bk.Aseo, color: CAT_COLORS.Aseo }
    ].sort((a, b) => b.val - a.val);

    const bars = rows.map(r => {
      const pct = m.egresosTotal > 0 ? Math.round((r.val / m.egresosTotal) * 100) : 0;
      return `
        <div>
          <div class="bar-row-head">
            <span>${r.name}</span>
            <span class="num"><strong>${formatCOP(r.val)}</strong> <span class="text-dim">(${pct}%)</span></span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${r.color}"></div></div>
        </div>
      `;
    }).join('');

    openSheet(`${m.label} · ${m.status}`, `
      <div class="kpi-grid" style="margin-bottom:14px">
        <div class="kpi-box">
          <div class="kpi-box-label">Ingresos</div>
          <div class="kpi-box-val num text-green">${formatCOP(m.ingresosTotal)}</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-box-label">Egresos</div>
          <div class="kpi-box-val num text-red">${formatCOP(m.egresosTotal)}</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-box-label">Balance Neto</div>
          <div class="kpi-box-val num ${m.netoNotion >= 0 ? 'text-green' : 'text-red'}">${m.netoNotion > 0 ? '+' : ''}${formatCOP(m.netoNotion)}</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-box-label">Margen</div>
          <div class="kpi-box-val num">${margin}%</div>
        </div>
      </div>
      <div class="bar-list" style="margin-bottom:16px">${bars}</div>
      <button class="btn-primary" id="btn-activate-month-sheet">Ver ${esc(m.label)} en toda la App</button>
    `);

    document.getElementById('btn-activate-month-sheet').addEventListener('click', () => {
      state.month = monthKey;
      closeSheet();
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  function renderGastos() {
    let list = filterByMonth(db.expenses || []);
    if (state.expenseCat !== 'ALL') list = list.filter(e => e.cat === state.expenseCat);
    if (state.expenseMethod !== 'ALL') list = list.filter(e => e.metodo === state.expenseMethod);
    if (state.expenseQuery.trim()) {
      const q = state.expenseQuery.toLowerCase();
      list = list.filter(e =>
        (e.proveedor || '').toLowerCase().includes(q) ||
        (e.concepto || '').toLowerCase().includes(q) ||
        (e.cat || '').toLowerCase().includes(q) ||
        (e.date || '').includes(q)
      );
    }
    list = [...list].sort((a, b) => b.date.localeCompare(a.date));

    const total = list.reduce((a, b) => a + (Number(b.valor) || 0), 0);

    const catPills = ['ALL', ...EXPENSE_CATS].map(c => {
      const label = c === 'ALL' ? 'Todos' : c;
      return `<button class="pill ${state.expenseCat === c ? 'active' : ''}" data-exp-cat="${c}">${label}</button>`;
    }).join('');

    const methodPills = ['ALL', ...PAYMENT_METHODS].map(m => {
      const label = m === 'ALL' ? 'Cualquier pago' : m;
      return `<button class="pill pill-subtle ${state.expenseMethod === m ? 'active' : ''}" data-exp-method="${m}">${label}</button>`;
    }).join('');

    const itemsHtml = list.length ? list.map(e => {
      const color = CAT_COLORS[e.cat] || '#a1a1aa';
      return `
        <div class="item-card" data-inspect-expense="${esc(e._id)}">
          <div class="item-left">
            <span class="cat-dot" style="background:${color}"></span>
            <div class="item-info">
              <div class="item-title">${esc(e.proveedor || 'Proveedor Directo')}</div>
              <div class="item-sub">${esc(e.concepto || 'Sin descripción')}</div>
              <div class="item-tags">
                <span class="badge">${esc(e.cat)}</span>
                <span class="badge">${esc(e.metodo)}</span>
                <span class="badge">${esc(e.week || getWeekLabel(e.date))}</span>
              </div>
            </div>
          </div>
          <div class="item-right">
            <div class="item-amount num text-red">-${formatCOP(e.valor)}</div>
            <div class="item-date">${formatDayLabel(e.date)} (${esc(e.date)})</div>
          </div>
        </div>
      `;
    }).join('') : `<div class="empty-state">No hay gastos con este filtro.<br/>Toca <strong>+ Agregar</strong> para registrar uno nuevo.</div>`;

    return `
      <section class="card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div>
          <div class="text-muted" style="font-size:12px">Total gastos mostrados (${list.length})</div>
          <div class="num text-red" style="font-size:23px;font-weight:800">${formatCOP(total)}</div>
        </div>
        <button class="btn btn-primary btn-sm" style="width:auto" data-action="new-expense">+ Agregar</button>
      </section>

      <div class="search-box">
        <span class="search-icon">🔍</span>
        <input id="exp-search" class="search-input" type="search" placeholder="Buscar proveedor, concepto o fecha..." value="${esc(state.expenseQuery)}" />
      </div>

      <div class="pills-scroll">${catPills}</div>
      <div class="pills-scroll">${methodPills}</div>

      <div class="section-head" style="margin-bottom:0">
        <span class="section-meta">${list.length} facturas · toca cualquiera para editar o borrar</span>
      </div>

      <div class="item-list">${itemsHtml}</div>
    `;
  }

  function renderNomina() {
    const days = [...filterByMonth(db.payroll || [])].sort((a, b) => b.date.localeCompare(a.date));
    const totalNomina = days.reduce((a, d) => a + (Number(d.toggleTotal) || 0), 0);
    let totalTips = 0;
    let totalHours = 0;

    const empMap = {};
    days.forEach(d => {
      (d.shifts || []).forEach(s => {
        const name = s.empleado || 'Sin nombre';
        if (!empMap[name]) {
          empMap[name] = { empleado: name, turnos: 0, horas: 0, jornada: 0, propinas: 0 };
        }
        empMap[name].turnos += 1;
        empMap[name].horas += Number(s.horas) || 0;
        empMap[name].jornada += Number(s.jornada) || 0;
        empMap[name].propinas += Number(s.propinas) || 0;
        totalTips += Number(s.propinas) || 0;
        totalHours += Number(s.horas) || 0;
      });
    });

    const empCards = Object.values(empMap)
      .sort((a, b) => (b.jornada + b.propinas) - (a.jornada + a.propinas))
      .map(emp => `
        <div class="item-card" style="cursor:default">
          <div class="item-left">
            <div class="cat-dot" style="background:var(--purple)"></div>
            <div class="item-info">
              <div class="item-title">${esc(emp.empleado)}</div>
              <div class="item-sub">${emp.turnos} turnos · ${emp.horas} horas trabajadas</div>
              <div class="item-tags">
                <span class="badge">Jornadas: ${formatCOP(emp.jornada)}</span>
                <span class="badge badge-green">Propinas: ${formatCOP(emp.propinas)}</span>
              </div>
            </div>
          </div>
          <div class="item-right">
            <div class="item-amount num">${formatCOP(emp.jornada + emp.propinas)}</div>
            <div class="item-date">Total pagado</div>
          </div>
        </div>
      `).join('');

    const daysHtml = days.length ? days.map(d => {
      const shiftsHtml = (d.shifts || []).map((s, idx) => `
        <div class="shift-row">
          <div style="min-width:0;flex:1">
            <div style="font-weight:700;word-break:break-word">${esc(s.empleado)}</div>
            <div class="text-dim" style="font-size:11.5px;word-break:break-word">${esc(s.rol || 'Operación')} · ${s.horas || 0}h · Base ${formatCOP(s.jornada)}${s.propinas ? ` + Propina ${formatCOP(s.propinas)}` : ''}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
            <span class="num" style="font-weight:800">${formatCOP((Number(s.jornada) || 0) + (Number(s.propinas) || 0))}</span>
            <button class="icon-close" style="width:26px;height:26px;font-size:12px" data-del-shift="${esc(d._id)}::${idx}" title="Eliminar turno">✕</button>
          </div>
        </div>
      `).join('');

      return `
        <div class="day-card">
          <div class="day-card-head">
            <div>
              <strong style="font-size:13.5px">${formatDayLabel(d.date)} (${esc(d.date)})</strong>
              <span class="text-dim" style="font-size:11.5px;margin-left:6px">${esc(d.week || '')}</span>
            </div>
            <span class="num text-amber" style="font-weight:800">${formatCOP(d.toggleTotal)}</span>
          </div>
          ${shiftsHtml}
        </div>
      `;
    }).join('') : `<div class="empty-state">No hay turnos registrados en este mes.<br/>Toca <strong>+ Turno</strong> para empezar.</div>`;

    return `
      <section class="card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div>
          <div class="text-muted" style="font-size:12px">Nómina acumulada del periodo</div>
          <div class="num" style="font-size:23px;font-weight:800">${formatCOP(totalNomina)}</div>
        </div>
        <button class="btn btn-primary btn-sm" style="width:auto" data-action="new-payroll">+ Turno</button>
      </section>

      <div class="kpi-3">
        <div class="kpi-mini">
          <div class="kpi-mini-label">Jornadas</div>
          <div class="kpi-mini-val num">${days.length} días</div>
          <div class="kpi-mini-sub">Liquidados</div>
        </div>
        <div class="kpi-mini">
          <div class="kpi-mini-label">Horas Totales</div>
          <div class="kpi-mini-val num">${totalHours} h</div>
          <div class="kpi-mini-sub">En turnos</div>
        </div>
        <div class="kpi-mini">
          <div class="kpi-mini-label">Propinas</div>
          <div class="kpi-mini-val num text-green">${formatCOP(totalTips)}</div>
          <div class="kpi-mini-sub">Repartidas</div>
        </div>
      </div>

      ${empCards ? `
        <section>
          <div class="section-head"><h3 class="section-title">Acumulado por persona</h3></div>
          <div class="item-list">${empCards}</div>
        </section>
      ` : ''}

      <section>
        <div class="section-head">
          <h3 class="section-title">Detalle diario de turnos</h3>
          <span class="section-meta">${days.length} días</span>
        </div>
        <div class="item-list">${daysHtml}</div>
      </section>
    `;
  }

  function renderVentas() {
    const sales = [...filterByMonth(db.dailySales || [])].sort((a, b) => b.date.localeCompare(a.date));
    const total = sales.reduce((a, s) => a + (Number(s.toggleTotal) || 0), 0);
    const efec = sales.reduce((a, s) => a + (Number(s.efectivo) || 0), 0);
    const transf = sales.reduce((a, s) => a + (Number(s.transferencias) || 0), 0);
    const dataf = sales.reduce((a, s) => a + (Number(s.datafono) || 0), 0);
    const cocina = sales.reduce((a, s) => a + (Number(s.cocina) || 0), 0);
    const bebidas = sales.reduce((a, s) => a + (Number(s.bebidas) || 0), 0);
    const mixTotal = cocina + bebidas;
    const bebPct = mixTotal > 0 ? Math.round((bebidas / mixTotal) * 100) : 0;
    const cocPct = mixTotal > 0 ? 100 - bebPct : 0;

    const listHtml = sales.length ? sales.map(s => `
      <div class="item-card" data-inspect-sale="${esc(s._id)}">
        <div class="item-left">
          <div class="cat-dot" style="background:var(--green)"></div>
          <div class="item-info">
            <div class="item-title">${esc(s.dayLabel || formatDayLabel(s.date))} (${esc(s.date)})</div>
            <div class="item-sub">${esc(s.notas || 'Cierre diario Notion')} · ${esc(s.week || '')}</div>
            <div class="item-tags">
              <span class="badge">💵 Efec: ${formatCOP(s.efectivo)}</span>
              <span class="badge badge-blue">📲 Transf: ${formatCOP(s.transferencias)}</span>
              ${s.datafono ? `<span class="badge badge-purple">💳 Datáf: ${formatCOP(s.datafono)}</span>` : ''}
              <span class="badge badge-amber">🍸 Beb: ${formatCOP(s.bebidas)}</span>
              <span class="badge badge-red">🍔 Coc: ${formatCOP(s.cocina)}</span>
            </div>
          </div>
        </div>
        <div class="item-right">
          <div class="item-amount num text-green">${formatCOP(s.toggleTotal)}</div>
          <div class="item-date">Toca para editar</div>
        </div>
      </div>
    `).join('') : `<div class="empty-state">No hay ventas registradas en este mes.<br/>Toca <strong>+ Cierre</strong> para agregar una.</div>`;

    return `
      <section class="card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div>
          <div class="text-muted" style="font-size:12px">Ventas totales (${sales.filter(s => s.toggleTotal > 0).length} cierres)</div>
          <div class="num text-green" style="font-size:23px;font-weight:800">${formatCOP(total)}</div>
        </div>
        <button class="btn btn-primary btn-sm" style="width:auto" data-action="new-sale">+ Cierre</button>
      </section>

      <div class="kpi-3">
        <div class="kpi-mini">
          <div class="kpi-mini-label">💵 Efectivo</div>
          <div class="kpi-mini-val num">${formatCOP(efec)}</div>
        </div>
        <div class="kpi-mini">
          <div class="kpi-mini-label">📲 Transferencias</div>
          <div class="kpi-mini-val num text-amber">${formatCOP(transf)}</div>
        </div>
        <div class="kpi-mini">
          <div class="kpi-mini-label">💳 Datáfono</div>
          <div class="kpi-mini-val num text-blue">${formatCOP(dataf)}</div>
        </div>
      </div>

      ${mixTotal > 0 ? `
        <section class="card">
          <div class="bar-row-head" style="margin-bottom:8px">
            <span style="font-weight:700">🍸 Barra / Bebidas (${bebPct}%)</span>
            <span style="font-weight:700">🍔 Cocina (${cocPct}%)</span>
          </div>
          <div style="display:flex;height:8px;border-radius:999px;overflow:hidden;gap:2px">
            <div style="width:${bebPct}%;background:var(--accent)"></div>
            <div style="width:${cocPct}%;background:var(--red)"></div>
          </div>
          <div style="display:flex;justify-content:space-between;margin-top:6px;font-size:12px;flex-wrap:wrap;gap:6px" class="text-muted num">
            <span>Bebidas: <strong>${formatCOP(bebidas)}</strong></span>
            <span>Cocina: <strong>${formatCOP(cocina)}</strong></span>
          </div>
        </section>
      ` : ''}

      <div class="section-head" style="margin-bottom:0">
        <span class="section-meta">${sales.length} días registrados · todos los valores completos en cada recuadro</span>
      </div>
      <div class="item-list">${listHtml}</div>
    `;
  }

  function renderMas() {
    const seg = `
      <div class="segmented">
        <button class="seg-btn ${state.moreSubtab === 'recetas' ? 'active' : ''}" data-more-tab="recetas">Costeo</button>
        <button class="seg-btn ${state.moreSubtab === 'caja' ? 'active' : ''}" data-more-tab="caja">Caja</button>
        <button class="seg-btn ${state.moreSubtab === 'fijos' ? 'active' : ''}" data-more-tab="fijos">Fijos</button>
        <button class="seg-btn ${state.moreSubtab === 'datos' ? 'active' : ''}" data-more-tab="datos">Datos</button>
      </div>
    `;

    let body = '';
    if (state.moreSubtab === 'recetas') body = renderMasRecetas();
    else if (state.moreSubtab === 'caja') body = renderMasCaja();
    else if (state.moreSubtab === 'fijos') body = renderMasFijos();
    else if (state.moreSubtab === 'datos') body = renderMasDatos();

    return seg + body;
  }

  function renderMasRecetas() {
    const q = state.recipeQuery.toLowerCase().trim();
    const toggle = `
      <div class="pills-scroll">
        <button class="pill ${state.recipeSubtab === 'recetas' ? 'active' : ''}" data-rec-sub="recetas">Recetas (${(db.recipes || []).length})</button>
        <button class="pill ${state.recipeSubtab === 'insumos' ? 'active' : ''}" data-rec-sub="insumos">Insumos (${(db.insumos || []).length})</button>
      </div>
      <div class="search-box">
        <span class="search-icon">🔍</span>
        <input id="rec-search" class="search-input" type="search" placeholder="Buscar receta o insumo..." value="${esc(state.recipeQuery)}" />
      </div>
    `;

    if (state.recipeSubtab === 'insumos') {
      const list = (db.insumos || []).filter(i =>
        !q || i.nombre.toLowerCase().includes(q) || (i.proveedor || '').toLowerCase().includes(q) || (i.categoria || i.cat || '').toLowerCase().includes(q)
      );
      const html = list.map(i => {
        const unitCost = i.cantidad > 0 ? (Number(i.precioCompra) / Number(i.cantidad)) : 0;
        return `
          <div class="item-card" data-edit-insumo="${esc(i.id)}">
            <div class="item-left">
              <div class="cat-dot" style="background:var(--accent)"></div>
              <div class="item-info">
                <div class="item-title">${esc(i.nombre)}</div>
                <div class="item-sub">${esc(i.presentacion)} · ${esc(i.proveedor || 'Proveedor')}</div>
                <div class="item-tags">
                  <span class="badge">${esc(i.categoria || i.cat || 'Insumo')}</span>
                  <span class="badge badge-green">$${unitCost.toFixed(2)} / ${esc(i.unidad)}</span>
                </div>
              </div>
            </div>
            <div class="item-right">
              <div class="item-amount num">${formatCOP(i.precioCompra)}</div>
              <div class="item-date">Toca para editar</div>
            </div>
          </div>
        `;
      }).join('');
      return toggle + `<div class="item-list">${html}</div>`;
    }

    const calcs = (db.recipes || [])
      .map(r => calculateRecipe(r))
      .filter(r => !q || r.nombre.toLowerCase().includes(q) || (r.subcategoria || '').toLowerCase().includes(q));

    const html = calcs.map(r => {
      const badgeCls = r.margenPct >= 65 ? 'badge-green' : r.margenPct >= 45 ? 'badge-amber' : 'badge-red';
      return `
        <div class="item-card" data-inspect-recipe="${esc(r.id)}">
          <div class="item-left">
            <div class="item-info">
              <div class="item-title">${esc(r.nombre)}</div>
              <div class="item-sub">${esc(r.subcategoria)} · ${esc(r.preparacion)}</div>
              <div class="item-tags">
                <span class="badge ${badgeCls}">Margen ${r.margenPct}%</span>
                <span class="badge">Costo MP: ${formatCOP(r.costoTotal)}</span>
                <span class="badge badge-green">Utilidad: +${formatCOP(r.utilidad)}</span>
              </div>
            </div>
          </div>
          <div class="item-right">
            <div class="item-amount num">${formatCOP(r.pvp)}</div>
            <div class="item-date">Ver ficha técnica</div>
          </div>
        </div>
      `;
    }).join('');

    return toggle + `<div class="item-list">${html}</div>`;
  }

  function renderMasCaja() {
    const audits = [...(db.cashAudits || [])].sort((a, b) => b.fecha.localeCompare(a.fecha));
    const lastBold = audits.find(a => /bold/i.test(a.cuenta));
    const lastCash = audits.find(a => /efectivo/i.test(a.cuenta));
    const combined = (lastBold ? Number(lastBold.saldo) : 0) + (lastCash ? Number(lastCash.saldo) : 0);

    const rows = audits.map(a => `
      <div class="item-card" style="cursor:default">
        <div class="item-left">
          <div class="cat-dot" style="background:${/bold/i.test(a.cuenta) ? 'var(--blue)' : 'var(--green)'}"></div>
          <div class="item-info">
            <div class="item-title">${esc(a.cuenta)}</div>
            <div class="item-sub">${esc(a.nota || 'Arqueo verificado en Notion')}</div>
          </div>
        </div>
        <div class="item-right">
          <div class="item-amount num">${formatCOP(a.saldo)}</div>
          <div class="item-date">${formatDayLabel(a.fecha)} (${esc(a.fecha)})</div>
        </div>
      </div>
    `).join('');

    return `
      <section class="card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div>
          <div class="text-muted" style="font-size:12px">Liquidez combinada (último arqueo)</div>
          <div class="num text-green" style="font-size:23px;font-weight:800">${formatCOP(combined)}</div>
        </div>
        <button class="btn btn-primary btn-sm" style="width:auto" data-action="new-audit">+ Arqueo</button>
      </section>
      <div class="item-list">${rows}</div>
    `;
  }

  function renderMasFijos() {
    const fijos = db.fixedCosts || [];
    const totalFijos = fijos.reduce((a, f) => a + (Number(f.valorMensual) || 0), 0);
    const diarioEquilibrio = Math.round(totalFijos / 22);

    const fijosHtml = fijos.map(f => `
      <div class="item-card" data-edit-fixed="${esc(f.id)}">
        <div class="item-left">
          <div class="item-info">
            <div class="item-title">${esc(f.concepto)}</div>
            <div class="item-sub">${esc(f.categoria)} · ${esc(f.nota || '')}</div>
          </div>
        </div>
        <div class="item-right">
          <div class="item-amount num">${formatCOP(f.valorMensual)}</div>
          <div class="item-date">${formatCOP(Math.round(f.valorMensual / 22))} / día</div>
        </div>
      </div>
    `).join('');

    const payouts = db.partnerPayouts || [];
    const totalPayouts = payouts.reduce((a, p) => a + (Number(p.monto) || 0), 0);
    const payoutsHtml = payouts.slice().reverse().map(p => `
      <div class="item-card" style="cursor:default">
        <div class="item-left">
          <div class="cat-dot" style="background:var(--accent)"></div>
          <div class="item-info">
            <div class="item-title">${esc(p.nota)}</div>
            <div class="item-sub">${formatDayLabel(p.fecha)} (${esc(p.fecha)})</div>
          </div>
        </div>
        <div class="item-right">
          <div class="item-amount num text-amber">${formatCOP(p.monto)}</div>
        </div>
      </div>
    `).join('');

    return `
      <section class="card">
        <div class="text-muted" style="font-size:12px">Estructura fija mensual (incl. nómina base)</div>
        <div class="num" style="font-size:23px;font-weight:800;margin:4px 0">${formatCOP(totalFijos)}</div>
        <div class="text-muted" style="font-size:12.5px">Costo fijo por día abierto (22 días/mes): <strong class="text-amber num">${formatCOP(diarioEquilibrio)}</strong></div>
      </section>

      <div class="section-head" style="margin-bottom:0">
        <h3 class="section-title">Costos Fijos Mensuales</h3>
        <span class="section-meta">Toca cualquiera para editar</span>
      </div>
      <div class="item-list">${fijosHtml}</div>

      <div class="section-head" style="margin-top:8px;margin-bottom:0">
        <h3 class="section-title">Reparto de Utilidades (${formatCOP(totalPayouts)})</h3>
        <button class="pill" style="padding:4px 10px;font-size:11px" data-action="new-payout">+ Reparto</button>
      </div>
      <div class="item-list">${payoutsHtml}</div>
    `;
  }

  function renderMasDatos() {
    return `
      <section class="card">
        <h3 class="section-title" style="margin-bottom:6px">Sincronización & Copias de Seguridad</h3>
        <p class="text-muted" style="font-size:13px;margin:0 0 14px">
          Conectado con <strong>Notion (Amante Administración)</strong> y <strong>Telegram (@AmanteGastroBot)</strong>. Todo lo que registres aquí se guarda en tu iPhone y envía alerta en vivo a tu Telegram.
        </p>
        <div class="kpi-3" style="margin-bottom:14px">
          <div class="kpi-mini"><div class="kpi-mini-label">Facturas</div><div class="kpi-mini-val num">${db.expenses.length}</div></div>
          <div class="kpi-mini"><div class="kpi-mini-label">Jornadas</div><div class="kpi-mini-val num">${db.payroll.length}</div></div>
          <div class="kpi-mini"><div class="kpi-mini-label">Cierres</div><div class="kpi-mini-val num">${db.dailySales.length}</div></div>
        </div>
        <div class="form-stack">
          <button class="btn btn-primary" data-action="export-js">⬇ Descargar base actualizada (.js)</button>
          <button class="btn btn-secondary" data-action="export-json">⬇ Descargar respaldo (.json)</button>
          <button class="btn btn-secondary" data-action="export-csv">📊 Exportar gastos a Excel (.csv)</button>
          <button class="btn btn-secondary" data-action="import-file">⬆ Importar archivo .js o .json</button>
          <div class="divider"></div>
          <button class="btn btn-danger" data-action="reset-db">↺ Restaurar datos de Notion (Corte 23 Nov)</button>
        </div>
      </section>
    `;
  }

  // --- Forms / Sheets ---
  function openQuickMenu() {
    openSheet('¿Qué deseas registrar hoy?', `
      <div class="action-menu-grid">
        <button class="action-tile" data-action="new-expense">
          <span style="font-size:22px">🧾</span>
          <strong>Nuevo Gasto</strong>
          <span>Coctelería, cocina, fijos o extras</span>
        </button>
        <button class="action-tile" data-action="new-payroll">
          <span style="font-size:22px">👥</span>
          <strong>Turno / Nómina</strong>
          <span>Horas, jornada y propinas</span>
        </button>
        <button class="action-tile" data-action="new-sale">
          <span style="font-size:22px">💵</span>
          <strong>Cierre de Ventas</strong>
          <span>Efectivo, transf. y datáfono</span>
        </button>
        <button class="action-tile" data-action="new-audit">
          <span style="font-size:22px">🏦</span>
          <strong>Arqueo de Caja</strong>
          <span>Saldo real Bold o Efectivo</span>
        </button>
      </div>
    `, body => {
      body.querySelectorAll('[data-action]').forEach(el => {
        el.addEventListener('click', () => handleAction(el.dataset.action));
      });
    });
  }

  function openExpenseSheet(existing = null) {
    const suppliers = Array.from(new Set((db.expenses || []).map(e => e.proveedor).filter(Boolean))).sort();
    const datalist = `<datalist id="suppliers-list">${suppliers.map(s => `<option value="${esc(s)}">`).join('')}</datalist>`;
    let selCat = existing ? existing.cat : 'Cocteleria';
    let selMethod = existing ? existing.metodo : 'Bold';
    const defDate = existing ? existing.date : (state.selectedDay || todayISO());

    openSheet(existing ? 'Editar gasto' : 'Nuevo gasto', `
      <form id="expense-form" class="form-stack">
        ${datalist}
        <div class="field">
          <label>Valor (COP)</label>
          <input name="valor" class="input input-big num" type="number" inputmode="numeric" required placeholder="0" value="${existing ? existing.valor : ''}" />
        </div>
        <div class="field">
          <label>Categoría</label>
          <div class="choice-grid" id="exp-cat-choices">
            ${EXPENSE_CATS.map(c => `<button type="button" class="choice-chip ${selCat === c ? 'selected' : ''}" data-val="${c}">${c}</button>`).join('')}
          </div>
        </div>
        <div class="field">
          <label>Método de pago</label>
          <div class="choice-grid" id="exp-method-choices">
            ${PAYMENT_METHODS.map(m => `<button type="button" class="choice-chip ${selMethod === m ? 'selected' : ''}" data-val="${m}">${m}</button>`).join('')}
          </div>
        </div>
        <div class="field">
          <label>Proveedor</label>
          <input name="proveedor" class="input" list="suppliers-list" required placeholder="Ej: El Barcino, Hielo Foca, Pechi..." value="${esc(existing?.proveedor || '')}" />
        </div>
        <div class="field">
          <label>Concepto / Descripción</label>
          <input name="concepto" class="input" required placeholder="Ej: Carne y pollo, 1 paca cerveza..." value="${esc(existing?.concepto || '')}" />
        </div>
        <div class="field">
          <label>Fecha</label>
          <input name="date" class="input" type="date" required value="${defDate}" />
        </div>
        <button type="submit" class="btn btn-primary">${existing ? 'Guardar cambios' : 'Guardar gasto'}</button>
        ${existing ? `<button type="button" id="del-expense-btn" class="btn btn-danger">Eliminar gasto</button>` : ''}
      </form>
    `, body => {
      body.querySelectorAll('#exp-cat-choices .choice-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          selCat = btn.dataset.val;
          body.querySelectorAll('#exp-cat-choices .choice-chip').forEach(b => b.classList.toggle('selected', b === btn));
        });
      });
      body.querySelectorAll('#exp-method-choices .choice-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          selMethod = btn.dataset.val;
          body.querySelectorAll('#exp-method-choices .choice-chip').forEach(b => b.classList.toggle('selected', b === btn));
        });
      });

      const form = body.querySelector('#expense-form');
      form.addEventListener('submit', e => {
        e.preventDefault();
        const fd = new FormData(form);
        const date = fd.get('date');
        const month = date.slice(0, 7);
        const valor = Math.round(Number(fd.get('valor')) || 0);
        if (valor <= 0) return showToast('Ingresa un valor mayor a 0');

        const record = {
          _id: existing ? existing._id : `exp_${Date.now()}`,
          date,
          month,
          week: getWeekLabel(date),
          cat: selCat,
          proveedor: String(fd.get('proveedor')).trim(),
          concepto: String(fd.get('concepto')).trim(),
          metodo: selMethod,
          valor
        };

        if (existing) {
          const oldMonth = existing.month;
          const idx = db.expenses.findIndex(x => x._id === existing._id);
          if (idx >= 0) db.expenses[idx] = record;
          if (oldMonth !== month) syncMonthToAnnual(oldMonth);
        } else {
          db.expenses.unshift(record);
        }

        syncMonthToAnnual(month);
        saveDB();
        state.month = month;
        state.selectedDay = date;
        closeSheet();
        render();
        showToast(existing ? 'Gasto actualizado' : 'Gasto guardado');
        notifyTelegram(`🧾 <b>${existing ? 'Gasto Editado' : 'Nuevo Gasto'} (${record.cat} · ${record.date}):</b> ${formatCOP(record.valor)} COP\n• Proveedor: ${record.proveedor}\n• Concepto: ${record.concepto}\n• Pago: ${record.metodo}`);
      });

      const delBtn = body.querySelector('#del-expense-btn');
      if (delBtn && existing) {
        delBtn.addEventListener('click', () => {
          db.expenses = db.expenses.filter(x => x._id !== existing._id);
          syncMonthToAnnual(existing.month);
          saveDB();
          closeSheet();
          render();
          showToast('Gasto eliminado');
        });
      }
    });
  }

  function openPayrollSheet() {
    const roster = (db.staffRoster && db.staffRoster.length) ? db.staffRoster : DEFAULT_ROSTER;
    const defDate = state.selectedDay || todayISO();
    const firstEmp = roster[0];

    openSheet('Registrar turno / nómina', `
      <form id="payroll-form" class="form-stack">
        <div class="field">
          <label>Empleado</label>
          <div class="choice-grid" id="emp-quick-choices">
            ${roster.map((r, i) => `<button type="button" class="choice-chip ${i === 0 ? 'selected' : ''}" data-idx="${i}">${esc(r.nombre.split(' ')[0])}</button>`).join('')}
            <button type="button" class="choice-chip" data-idx="-1">+ Otro</button>
          </div>
        </div>
        <div class="form-row-2">
          <div class="field">
            <label>Nombre completo</label>
            <input name="empleado" id="pf-emp" class="input" required value="${esc(firstEmp.nombre)}" />
          </div>
          <div class="field">
            <label>Rol</label>
            <input name="rol" id="pf-rol" class="input" value="${esc(firstEmp.rol)}" />
          </div>
        </div>
        <div class="form-row-3">
          <div class="field">
            <label>Horas</label>
            <input name="horas" id="pf-horas" class="input num" type="number" step="0.5" inputmode="decimal" value="7" />
          </div>
          <div class="field">
            <label>Jornada (COP)</label>
            <input name="jornada" id="pf-jornada" class="input num" type="number" inputmode="numeric" value="${firstEmp.jornadaBase || 70000}" />
          </div>
          <div class="field">
            <label>Propinas</label>
            <input name="propinas" id="pf-propinas" class="input num" type="number" inputmode="numeric" value="0" />
          </div>
        </div>
        <div class="field">
          <label>Fecha del turno</label>
          <input name="date" class="input" type="date" required value="${defDate}" />
        </div>
        <div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px">
          <span class="text-muted" style="font-size:13px">Total turno</span>
          <strong id="pf-total" class="num text-amber" style="font-size:18px">${formatCOP(firstEmp.jornadaBase || 70000)}</strong>
        </div>
        <button type="submit" class="btn btn-primary">Guardar turno</button>
      </form>
    `, body => {
      const empIn = body.querySelector('#pf-emp');
      const rolIn = body.querySelector('#pf-rol');
      const hrsIn = body.querySelector('#pf-horas');
      const jorIn = body.querySelector('#pf-jornada');
      const propIn = body.querySelector('#pf-propinas');
      const totEl = body.querySelector('#pf-total');
      let activeTarifa = firstEmp.tarifaHora || 0;
      let isFlatBase = /jeydy/i.test(firstEmp.nombre);

      function updatePreview() {
        const total = (Number(jorIn.value) || 0) + (Number(propIn.value) || 0);
        totEl.textContent = formatCOP(total);
      }

      hrsIn.addEventListener('input', () => {
        if (!isFlatBase && activeTarifa > 0) {
          jorIn.value = Math.round((Number(hrsIn.value) || 0) * activeTarifa);
        }
        updatePreview();
      });
      jorIn.addEventListener('input', updatePreview);
      propIn.addEventListener('input', updatePreview);

      body.querySelectorAll('#emp-quick-choices .choice-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          body.querySelectorAll('#emp-quick-choices .choice-chip').forEach(b => b.classList.toggle('selected', b === btn));
          const idx = Number(btn.dataset.idx);
          if (idx >= 0 && roster[idx]) {
            const r = roster[idx];
            empIn.value = r.nombre;
            rolIn.value = r.rol;
            activeTarifa = Number(r.tarifaHora) || 0;
            isFlatBase = /jeydy/i.test(r.nombre);
            hrsIn.value = isFlatBase ? 7 : (r.tarifaHora > 0 ? Math.round(r.jornadaBase / r.tarifaHora) : 7);
            jorIn.value = r.jornadaBase || 0;
          } else {
            empIn.value = '';
            rolIn.value = 'Apoyo';
            activeTarifa = 0;
            isFlatBase = false;
            jorIn.value = 0;
            empIn.focus();
          }
          updatePreview();
        });
      });

      body.querySelector('#payroll-form').addEventListener('submit', e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const date = fd.get('date');
        const month = date.slice(0, 7);
        const shift = {
          empleado: String(fd.get('empleado')).trim(),
          rol: String(fd.get('rol')).trim(),
          horas: Number(fd.get('horas')) || 0,
          jornada: Math.round(Number(fd.get('jornada')) || 0),
          propinas: Math.round(Number(fd.get('propinas')) || 0)
        };

        let day = db.payroll.find(p => p.date === date);
        if (!day) {
          day = {
            _id: `pay_${Date.now()}`,
            date,
            month,
            week: getWeekLabel(date),
            toggleTotal: 0,
            shifts: []
          };
          db.payroll.unshift(day);
        }
        day.shifts.push(shift);
        day.toggleTotal = day.shifts.reduce((a, s) => a + (Number(s.jornada) || 0) + (Number(s.propinas) || 0), 0);

        syncMonthToAnnual(month);
        saveDB();
        state.month = month;
        state.selectedDay = date;
        closeSheet();
        render();
        showToast('Turno guardado en nómina');
        notifyTelegram(`👥 <b>Nuevo Turno Nómina (${date}):</b> ${shift.empleado} (${shift.horas}h)\n• Jornada: ${formatCOP(shift.jornada)} + Propinas: ${formatCOP(shift.propinas)}`);
      });
    });
  }

  function openSaleSheet(existing = null) {
    const defDate = existing ? existing.date : (state.selectedDay || todayISO());
    openSheet(existing ? 'Editar cierre del día' : 'Cierre de ventas del día', `
      <form id="sale-form" class="form-stack">
        <div class="field">
          <label>Fecha</label>
          <input name="date" class="input" type="date" required value="${defDate}" />
        </div>
        <div class="form-row-3">
          <div class="field">
            <label>Efectivo</label>
            <input name="efectivo" id="sf-ef" class="input num" type="number" inputmode="numeric" value="${existing ? existing.efectivo : 0}" />
          </div>
          <div class="field">
            <label>Transf.</label>
            <input name="transferencias" id="sf-tr" class="input num" type="number" inputmode="numeric" value="${existing ? existing.transferencias : 0}" />
          </div>
          <div class="field">
            <label>Datáfono</label>
            <input name="datafono" id="sf-da" class="input num" type="number" inputmode="numeric" value="${existing ? existing.datafono : 0}" />
          </div>
        </div>
        <div class="field">
          <label>Total Venta del Día (se suma automático, puedes ajustarlo)</label>
          <input name="toggleTotal" id="sf-tot" class="input input-big num text-green" type="number" inputmode="numeric" required value="${existing ? existing.toggleTotal : 0}" />
        </div>
        <div class="form-row-2">
          <div class="field">
            <label>Venta Bebidas</label>
            <input name="bebidas" class="input num" type="number" inputmode="numeric" value="${existing ? existing.bebidas : 0}" />
          </div>
          <div class="field">
            <label>Venta Cocina</label>
            <input name="cocina" class="input num" type="number" inputmode="numeric" value="${existing ? existing.cocina : 0}" />
          </div>
        </div>
        <div class="field">
          <label>Notas</label>
          <input name="notas" class="input" placeholder="Ej: Sábado fuerte coctelería..." value="${esc(existing?.notas || '')}" />
        </div>
        <button type="submit" class="btn btn-primary">${existing ? 'Guardar cambios' : 'Guardar cierre'}</button>
        ${existing ? `<button type="button" id="del-sale-btn" class="btn btn-danger">Eliminar cierre</button>` : ''}
      </form>
    `, body => {
      const ef = body.querySelector('#sf-ef');
      const tr = body.querySelector('#sf-tr');
      const da = body.querySelector('#sf-da');
      const tot = body.querySelector('#sf-tot');
      const recalc = () => {
        tot.value = (Number(ef.value) || 0) + (Number(tr.value) || 0) + (Number(da.value) || 0);
      };
      [ef, tr, da].forEach(el => el.addEventListener('input', recalc));

      body.querySelector('#sale-form').addEventListener('submit', e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const date = fd.get('date');
        const month = date.slice(0, 7);
        const rec = {
          _id: existing ? existing._id : `sal_${Date.now()}`,
          date,
          month,
          week: getWeekLabel(date),
          dayLabel: formatDayLabel(date),
          toggleTotal: Math.round(Number(fd.get('toggleTotal')) || 0),
          efectivo: Math.round(Number(fd.get('efectivo')) || 0),
          transferencias: Math.round(Number(fd.get('transferencias')) || 0),
          datafono: Math.round(Number(fd.get('datafono')) || 0),
          cocina: Math.round(Number(fd.get('cocina')) || 0),
          bebidas: Math.round(Number(fd.get('bebidas')) || 0),
          notas: String(fd.get('notas') || '').trim()
        };

        if (existing) {
          const oldMonth = existing.month;
          const idx = db.dailySales.findIndex(x => x._id === existing._id);
          if (idx >= 0) db.dailySales[idx] = rec;
          if (oldMonth !== month) syncMonthToAnnual(oldMonth);
        } else {
          db.dailySales.unshift(rec);
        }
        syncMonthToAnnual(month);
        saveDB();
        state.month = month;
        state.selectedDay = date;
        closeSheet();
        render();
        showToast(existing ? 'Cierre actualizado' : 'Cierre de ventas guardado');
        notifyTelegram(`💵 <b>Cierre de Ventas (${rec.date}):</b> ${formatCOP(rec.toggleTotal)} COP\n• Efectivo: ${formatCOP(rec.efectivo)}\n• Transf: ${formatCOP(rec.transferencias)}\n• Datáfono: ${formatCOP(rec.datafono)}`);
      });

      const delBtn = body.querySelector('#del-sale-btn');
      if (delBtn && existing) {
        delBtn.addEventListener('click', () => {
          db.dailySales = db.dailySales.filter(x => x._id !== existing._id);
          syncMonthToAnnual(existing.month);
          saveDB();
          closeSheet();
          render();
          showToast('Cierre eliminado');
        });
      }
    });
  }

  function openAuditSheet() {
    let cuenta = 'Bold (Banco/Datafono)';
    openSheet('Registrar arqueo de caja', `
      <form id="audit-form" class="form-stack">
        <div class="field">
          <label>Cuenta</label>
          <div class="choice-grid" id="aud-choices">
            <button type="button" class="choice-chip selected" data-val="Bold (Banco/Datafono)">Bold (Banco)</button>
            <button type="button" class="choice-chip" data-val="Efectivo (Sergio)">Efectivo (Sergio)</button>
          </div>
        </div>
        <div class="field">
          <label>Saldo real (COP)</label>
          <input name="saldo" class="input input-big num" type="number" inputmode="numeric" required placeholder="0" />
        </div>
        <div class="field">
          <label>Fecha</label>
          <input name="fecha" class="input" type="date" required value="${todayISO()}" />
        </div>
        <div class="field">
          <label>Nota</label>
          <input name="nota" class="input" placeholder="Ej: Con caja, corte fin de semana..." />
        </div>
        <button type="submit" class="btn btn-primary">Guardar arqueo</button>
      </form>
    `, body => {
      body.querySelectorAll('#aud-choices .choice-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          cuenta = btn.dataset.val;
          body.querySelectorAll('#aud-choices .choice-chip').forEach(b => b.classList.toggle('selected', b === btn));
        });
      });
      body.querySelector('#audit-form').addEventListener('submit', e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const saldo = Math.round(Number(fd.get('saldo')) || 0);
        const fecha = fd.get('fecha');
        db.cashAudits.unshift({
          _id: `aud_${Date.now()}`,
          fecha,
          cuenta,
          saldo,
          nota: String(fd.get('nota') || '').trim()
        });
        saveDB();
        closeSheet();
        render();
        showToast('Arqueo guardado');
        notifyTelegram(`🏦 <b>Nuevo Arqueo Real (${cuenta} · ${fecha}):</b> ${formatCOP(saldo)} COP`);
      });
    });
  }

  function openPayoutSheet() {
    openSheet('Registrar reparto de utilidades', `
      <form id="payout-form" class="form-stack">
        <div class="field">
          <label>Monto (COP)</label>
          <input name="monto" class="input input-big num" type="number" inputmode="numeric" required placeholder="0" />
        </div>
        <div class="field">
          <label>Fecha</label>
          <input name="fecha" class="input" type="date" required value="${todayISO()}" />
        </div>
        <div class="field">
          <label>Detalle / Socios</label>
          <input name="nota" class="input" required placeholder="Ej: Reparto Utilidades #4 (Sebas - Sergio)" />
        </div>
        <button type="submit" class="btn btn-primary">Guardar reparto</button>
      </form>
    `, body => {
      body.querySelector('#payout-form').addEventListener('submit', e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        db.partnerPayouts.push({
          id: String(db.partnerPayouts.length + 1),
          fecha: fd.get('fecha'),
          monto: Math.round(Number(fd.get('monto')) || 0),
          nota: String(fd.get('nota')).trim()
        });
        saveDB();
        closeSheet();
        render();
        showToast('Reparto guardado');
      });
    });
  }

  function openRecipeDetail(recipeId) {
    const rec = db.recipes.find(r => r.id === recipeId);
    if (!rec) return;
    const calc = calculateRecipe(rec);
    const rows = calc.ingredientesDetallados.map(ing => `
      <div class="shift-row" style="padding:10px 0">
        <div>
          <div style="font-weight:700">${esc(ing.nombre)}</div>
          <div class="text-dim" style="font-size:11.5px">${ing.cantidad} ${esc(ing.unidad)} · $${ing.costoUnitario.toFixed(2)}/${esc(ing.unidad)}</div>
        </div>
        <span class="num" style="font-weight:700">${formatCOP(ing.subtotal)}</span>
      </div>
    `).join('');

    openSheet(calc.nombre, `
      <div class="kpi-3" style="margin-bottom:14px">
        <div class="kpi-mini"><div class="kpi-mini-label">PVP Venta</div><div class="kpi-mini-val num">${formatCOP(calc.pvp)}</div></div>
        <div class="kpi-mini"><div class="kpi-mini-label">Costo MP</div><div class="kpi-mini-val num text-red">${formatCOP(calc.costoTotal)}</div></div>
        <div class="kpi-mini"><div class="kpi-mini-label">Margen</div><div class="kpi-mini-val num text-green">${calc.margenPct}%</div></div>
      </div>
      <p class="text-muted" style="font-size:13px;margin:0 0 12px">${esc(calc.preparacion || '')}</p>
      <div class="divider"></div>
      <div class="section-title" style="margin-bottom:6px">Ingredientes de la Ficha Técnica</div>
      <div>${rows}</div>
    `);
  }

  function openEditInsumo(insumoId) {
    const ins = db.insumos.find(i => i.id === insumoId);
    if (!ins) return;
    openSheet('Actualizar precio insumo', `
      <form id="insumo-form" class="form-stack">
        <div class="text-muted" style="font-size:13px">${esc(ins.nombre)} (${esc(ins.presentacion)})</div>
        <div class="field">
          <label>Nuevo precio de compra (COP)</label>
          <input name="precio" class="input input-big num" type="number" inputmode="numeric" required value="${ins.precioCompra}" />
        </div>
        <button type="submit" class="btn btn-primary">Actualizar y recalcular recetas</button>
      </form>
    `, body => {
      body.querySelector('#insumo-form').addEventListener('submit', e => {
        e.preventDefault();
        ins.precioCompra = Math.round(Number(new FormData(e.target).get('precio')) || 0);
        saveDB();
        closeSheet();
        render();
        showToast('Precio actualizado en todas las recetas');
      });
    });
  }

  function openEditFixed(fixedId) {
    const f = db.fixedCosts.find(x => x.id === fixedId);
    if (!f) return;
    openSheet('Editar costo fijo', `
      <form id="fixed-form" class="form-stack">
        <div class="text-muted" style="font-size:13px">${esc(f.concepto)}</div>
        <div class="field">
          <label>Valor mensual (COP)</label>
          <input name="valor" class="input input-big num" type="number" inputmode="numeric" required value="${f.valorMensual}" />
        </div>
        <button type="submit" class="btn btn-primary">Guardar valor</button>
      </form>
    `, body => {
      body.querySelector('#fixed-form').addEventListener('submit', e => {
        e.preventDefault();
        f.valorMensual = Math.round(Number(new FormData(e.target).get('valor')) || 0);
        saveDB();
        closeSheet();
        render();
        showToast('Costo fijo actualizado');
      });
    });
  }

  // --- Export / Import ---
  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportJSON() {
    downloadFile(`amante_backup_${todayISO()}.json`, JSON.stringify(db, null, 2), 'application/json');
    showToast('Respaldo JSON descargado');
  }

  function exportJS() {
    const clean = deepClone(db);
    clean.workspace = { ...(clean.workspace || {}), auditDate: todayISO() };
    const js = `// Exportado desde Amante Administración Móvil (${todayISO()})\nconst AMANTE_ADMINISTRACION_DB = ${JSON.stringify(clean, null, 2)};\nif (typeof window !== 'undefined') { window.AMANTE_ADMINISTRACION_DB = AMANTE_ADMINISTRACION_DB; }\nif (typeof module !== 'undefined' && module.exports) { module.exports = { AMANTE_ADMINISTRACION_DB }; }\n`;
    downloadFile(`base_datos_amante_administracion_${todayISO()}.js`, js, 'application/javascript');
    showToast('Base .js descargada');
  }

  function exportExpensesCSV() {
    const header = ['Fecha', 'Mes', 'Semana', 'Categoria', 'Proveedor', 'Concepto', 'Metodo', 'Valor'];
    const rows = (db.expenses || []).map(e => [
      e.date, e.month, e.week, e.cat, e.proveedor, e.concepto, e.metodo, e.valor
    ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    downloadFile(`gastos_amante_${todayISO()}.csv`, '\uFEFF' + [header.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8');
    showToast('CSV de gastos descargado');
  }

  function handleFileImport(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        let parsed = null;
        if (file.name.endsWith('.json')) {
          parsed = JSON.parse(text);
        } else {
          const fn = new Function(`${text}; return typeof AMANTE_ADMINISTRACION_DB !== 'undefined' ? AMANTE_ADMINISTRACION_DB : null;`);
          parsed = fn();
        }
        if (!parsed || !Array.isArray(parsed.expenses)) {
          throw new Error('Formato inválido');
        }
        db = ensureIds(parsed);
        saveDB();
        render();
        showToast('Base de datos importada');
      } catch (err) {
        showToast('No se pudo leer el archivo');
      }
    };
    reader.readAsText(file);
  }

  function handleAction(action) {
    if (action === 'new-expense') openExpenseSheet();
    else if (action === 'new-payroll') openPayrollSheet();
    else if (action === 'new-sale') openSaleSheet();
    else if (action === 'new-audit') openAuditSheet();
    else if (action === 'new-payout') openPayoutSheet();
    else if (action === 'export-json') exportJSON();
    else if (action === 'export-js') exportJS();
    else if (action === 'export-csv') exportExpensesCSV();
    else if (action === 'import-file') document.getElementById('file-import-input').click();
    else if (action === 'reset-db') {
      if (confirm('¿Restaurar los datos verificados de Notion (Corte 23 Nov)?')) {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem('amante_admin_mobile_db_v1');
        loadDB();
        render();
        showToast('Datos sincronizados con Notion');
      }
    }
  }

  // --- Event Binding ---
  function bindViewEvents() {
    const view = document.getElementById('app-view');

    view.querySelectorAll('[data-action]').forEach(el => {
      el.addEventListener('click', () => handleAction(el.dataset.action));
    });

    view.querySelectorAll('[data-select-day]').forEach(el => {
      el.addEventListener('click', () => {
        state.selectedDay = el.dataset.selectDay;
        if (state.month !== 'ALL') state.month = state.selectedDay.slice(0, 7);
        render();
      });
    });

    view.querySelectorAll('[data-step-day]').forEach(el => {
      el.addEventListener('click', () => {
        const nextDay = shiftISO(state.selectedDay || todayISO(), Number(el.dataset.stepDay));
        state.selectedDay = nextDay;
        if (state.month !== 'ALL') state.month = nextDay.slice(0, 7);
        render();
      });
    });

    const dayPicker = document.getElementById('today-date-picker');
    if (dayPicker) {
      dayPicker.addEventListener('change', e => {
        if (e.target.value) {
          state.selectedDay = e.target.value;
          if (state.month !== 'ALL') state.month = e.target.value.slice(0, 7);
          render();
        }
      });
    }

    view.querySelectorAll('[data-pick-month]').forEach(el => {
      el.addEventListener('click', () => {
        state.month = el.dataset.pickMonth;
        syncDayToMonth(state.month);
        render();
        if (window.scrollY > 120) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    });

    view.querySelectorAll('[data-month-sort]').forEach(el => {
      el.addEventListener('click', () => {
        state.monthSort = el.dataset.monthSort;
        render();
      });
    });

    view.querySelectorAll('[data-inspect-month]').forEach(el => {
      el.addEventListener('click', () => {
        openMonthDetailSheet(el.dataset.inspectMonth);
      });
    });

    view.querySelectorAll('[data-exp-cat]').forEach(el => {
      el.addEventListener('click', () => {
        state.expenseCat = el.dataset.expCat;
        render();
      });
    });

    view.querySelectorAll('[data-exp-method]').forEach(el => {
      el.addEventListener('click', () => {
        state.expenseMethod = el.dataset.expMethod;
        render();
      });
    });

    const expSearch = document.getElementById('exp-search');
    if (expSearch) {
      expSearch.addEventListener('input', e => {
        state.expenseQuery = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const newIn = document.getElementById('exp-search');
        if (newIn) { newIn.focus(); newIn.setSelectionRange(pos, pos); }
      });
    }

    view.querySelectorAll('[data-inspect-expense]').forEach(el => {
      el.addEventListener('click', () => {
        const exp = db.expenses.find(x => x._id === el.dataset.inspectExpense);
        if (exp) openExpenseSheet(exp);
      });
    });

    view.querySelectorAll('[data-del-shift]').forEach(el => {
      el.addEventListener('click', e => {
        e.stopPropagation();
        const [dayId, idxStr] = el.dataset.delShift.split('::');
        const idx = Number(idxStr);
        const day = db.payroll.find(p => p._id === dayId);
        if (!day) return;
        day.shifts.splice(idx, 1);
        if (!day.shifts.length) {
          db.payroll = db.payroll.filter(p => p._id !== dayId);
        } else {
          day.toggleTotal = day.shifts.reduce((a, s) => a + (Number(s.jornada) || 0) + (Number(s.propinas) || 0), 0);
        }
        syncMonthToAnnual(day.month);
        saveDB();
        render();
        showToast('Turno eliminado');
      });
    });

    view.querySelectorAll('[data-inspect-sale]').forEach(el => {
      el.addEventListener('click', () => {
        const s = db.dailySales.find(x => x._id === el.dataset.inspectSale);
        if (s) openSaleSheet(s);
      });
    });

    view.querySelectorAll('[data-more-tab]').forEach(el => {
      el.addEventListener('click', () => {
        state.moreSubtab = el.dataset.moreTab;
        render();
      });
    });

    view.querySelectorAll('[data-rec-sub]').forEach(el => {
      el.addEventListener('click', () => {
        state.recipeSubtab = el.dataset.recSub;
        render();
      });
    });

    const recSearch = document.getElementById('rec-search');
    if (recSearch) {
      recSearch.addEventListener('input', e => {
        state.recipeQuery = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const newIn = document.getElementById('rec-search');
        if (newIn) { newIn.focus(); newIn.setSelectionRange(pos, pos); }
      });
    }

    view.querySelectorAll('[data-inspect-recipe]').forEach(el => {
      el.addEventListener('click', () => openRecipeDetail(el.dataset.inspectRecipe));
    });

    view.querySelectorAll('[data-edit-insumo]').forEach(el => {
      el.addEventListener('click', () => openEditInsumo(el.dataset.editInsumo));
    });

    view.querySelectorAll('[data-edit-fixed]').forEach(el => {
      el.addEventListener('click', () => openEditFixed(el.dataset.editFixed));
    });
  }

  // --- Bootstrap ---
  document.addEventListener('DOMContentLoaded', () => {
    state.selectedDay = todayISO();
    state.month = state.selectedDay.slice(0, 7);
    loadDB();

    document.getElementById('month-selector').addEventListener('change', e => {
      state.month = e.target.value;
      syncDayToMonth(state.month);
      render();
    });

    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.tab;
        render();
        window.scrollTo({ top: 0, behavior: 'instant' });
      });
    });

    document.getElementById('fab-add').addEventListener('click', openQuickMenu);
    document.getElementById('sheet-close').addEventListener('click', closeSheet);
    document.getElementById('sheet-overlay').addEventListener('click', e => {
      if (e.target.id === 'sheet-overlay') closeSheet();
    });

    document.getElementById('file-import-input').addEventListener('change', e => {
      const f = e.target.files?.[0];
      if (f) handleFileImport(f);
      e.target.value = '';
    });

    render();
  });
})();
