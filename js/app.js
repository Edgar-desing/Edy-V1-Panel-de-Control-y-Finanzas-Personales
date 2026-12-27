/* EDY V1 — Vanilla JS */
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const KEY = 'civicData', money = n => new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(Number(n)||0), dateFmt = d => new Date(d||Date.now()).toLocaleDateString('es-MX',{day:'2-digit',month:'short',year:'numeric'});

// Seguridad PIN
const authPIN = '100430';
if (sessionStorage.getItem('edy_auth') === 'true') {
    $('#pin-screen').classList.add('hidden');
}
$('#pin-submit').onclick = () => {
    if ($('#pin-input').value === authPIN) {
        $('#pin-screen').classList.add('hidden');
        sessionStorage.setItem('edy_auth', 'true');
    } else {
        $('#pin-error').classList.remove('hidden');
        $('#pin-input').value = '';
    }
};
$('#pin-input').addEventListener('keydown', e => { if (e.key === 'Enter') $('#pin-submit').click(); });

function load() {
    try {
        const d = JSON.parse(localStorage.getItem(KEY));
        return {
            inventario: Array.isArray(d?.inventario) ? d.inventario : [],
            metas: Array.isArray(d?.metas) ? d.metas : [],
            cuentas: Array.isArray(d?.cuentas) ? d.cuentas : [],
            efectivo: Math.max(0, Number(d?.efectivo) || 0),
            reservado: Math.max(0, Number(d?.reservado) || 0),
            movimientos: Array.isArray(d?.movimientos) ? d.movimientos : []
        };
    } catch {
        return { inventario: [], metas: [], cuentas: [], efectivo: 0, reservado: 0, movimientos: [] };
    }
}

let data = load(), modalCallback = null, toastTimer;
function save(msg) { localStorage.setItem(KEY, JSON.stringify(data)); render(); if(msg) toast(msg); }
function toast(msg) { const e=$('#toast'); e.textContent=msg; e.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>e.classList.remove('show'),2400); }

// Generador de Movimientos (Ahora guarda la huella de la acción "payload" para poder deshacerla)
function movement(tipo, descripcion, monto, payload = null) {
    data.movimientos.unshift({ id: Date.now()+Math.random(), tipo, descripcion, monto: Number(monto), fecha: new Date().toISOString(), payload });
}

const stockValue = () => data.inventario.reduce((s, p) => s + (+p.costo||0) * (+p.stock||0), 0);
const bankValue = () => data.cuentas.reduce((s, c) => s + (+c.saldo||0), 0);
const profit = () => data.inventario.reduce((s, p) => s + ((+p.precio||0) - (+p.costo||0)) * (+p.vendidos||0), 0);
const sales = () => data.inventario.reduce((s, p) => s + (+p.precio||0) * (+p.vendidos||0), 0);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function go(id) {
    if (!$('#' + id)) return;
    $$('.view-section').forEach(x => x.classList.toggle('active', x.id === id));
    $$('.nav-item').forEach(x => x.classList.toggle('active', x.dataset.view === id));
    $('#page-label').textContent = ({ dashboard: 'RESUMEN', inventario: 'INVENTARIO', finanzas: 'FINANZAS', metas: 'MIS METAS', cuentas: 'CUENTAS', movimientos: 'MOVIMIENTOS' })[id];
    $('#sidebar').classList.remove('open');
    
    // El Hero Header solo se muestra si estamos en el Resumen (Dashboard)
    let hero = $('#main-hero');
    if (hero) hero.style.display = (id === 'dashboard') ? 'flex' : 'none';
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

$$('[data-view]').forEach(b => b.addEventListener('click', () => go(b.dataset.view)));
$$('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
$('#menu-btn').onclick = () => $('#sidebar').classList.toggle('open');

// Inventario
function resetProduct() { $('#form-inventario').reset(); $('#inv-id').value=''; $('#product-form-title').textContent='Agregar producto'; $('#product-submit').textContent='GUARDAR PRODUCTO ↗'; $('#cancel-edit').classList.add('hidden'); }
$('#cancel-edit').onclick = resetProduct;

$('#form-inventario').addEventListener('submit', e => {
    e.preventDefault();
    let id = $('#inv-id').value, nombre = $('#inv-nombre').value.trim(), categoria = $('#inv-categoria').value.trim()||'General', costo = Number($('#inv-costo').value), precio = Number($('#inv-precio').value), cantidad = Number($('#inv-stock').value);
    if (!nombre || costo <= 0 || precio <= 0 || !Number.isInteger(cantidad) || cantidad < 0) return toast('Revisa los datos del producto.');
    if (id) {
        let p = data.inventario.find(x => String(x.id) === id);
        if (!p) return;
        let diff = cantidad - (+p.stock || 0), cost = diff * costo;
        if (diff > 0 && cost > data.efectivo) return toast('No hay efectivo suficiente para aumentar el stock.');
        
        if (diff > 0) { data.efectivo -= cost; movement('compra', `Stock adicional: ${nombre} × ${diff}`, cost, { action: 'inv_buy', id: p.id, q: diff, cost }); }
        else if (diff < 0) { let refund = Math.abs(diff) * (+p.costo || costo); data.efectivo += refund; movement('ajuste', `Ajuste de stock: ${nombre}`, refund, { action: 'inv_adj', id: p.id, diff: Math.abs(diff), refund }); }
        
        Object.assign(p, { nombre, categoria, costo, precio, stock: cantidad });
        resetProduct(); save('Producto actualizado.');
    } else {
        let newId = Date.now();
        data.inventario.push({ id: newId, nombre, categoria, costo, precio, stock: cantidad, vendidos: 0 });
        movement('registro', `Alta de producto: ${nombre}`, 0, { action: 'inv_create', id: newId });
        $('#form-inventario').reset(); save('Producto agregado.');
    }
});

function editProduct(id) {
    let p = data.inventario.find(x => String(x.id) === String(id));
    if (!p) return;
    $('#inv-id').value = p.id; $('#inv-nombre').value = p.nombre; $('#inv-categoria').value = p.categoria; $('#inv-costo').value = p.costo; $('#inv-precio').value = p.precio; $('#inv-stock').value = p.stock;
    $('#product-form-title').textContent = 'Editar producto'; $('#product-submit').textContent = 'GUARDAR CAMBIOS ↗';
    $('#cancel-edit').classList.remove('hidden'); $('#form-inventario').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function sell(id, q) { let p = data.inventario.find(x => String(x.id) === String(id)); if (!p || q < 1 || q > p.stock) return toast('Stock insuficiente.'); p.stock -= q; p.vendidos = (+p.vendidos||0) + q; let amount = p.precio * q; data.efectivo += amount; movement('venta', `Venta: ${p.nombre} × ${q}`, amount, { action: 'inv_sell', id: p.id, q, amount }); save('Venta registrada.'); }
function restock(id, q) { let p = data.inventario.find(x => String(x.id) === String(id)); if (!p || q < 1) return; let cost = p.costo * q; if (cost > data.efectivo) return toast(`Necesitas ${money(cost)} en efectivo.`); p.stock += q; data.efectivo -= cost; movement('compra', `Compra stock: ${p.nombre} × ${q}`, cost, { action: 'inv_buy', id: p.id, q, cost }); save('Compra registrada.'); }

$('#tabla-inventario').addEventListener('click', e => {
    let b = e.target.closest('[data-action]'); if (!b) return;
    let id = b.dataset.id, act = b.dataset.action;
    if (act === 'sell') modal('Registrar venta', '¿Cuántas piezas vendiste? Entrará al efectivo.', 'Piezas', 1, n => sell(id, n));
    if (act === 'stock') modal('Agregar mercancía', 'Se descontará del efectivo disponible.', 'Piezas', 1, n => restock(id, n));
    if (act === 'edit') editProduct(id);
    if (act === 'delete') {
        let p = data.inventario.find(x => String(x.id) === id);
        if (p && confirm(`¿Eliminar ${p.nombre}? El efectivo y el historial no cambian.`)) { data.inventario = data.inventario.filter(x => String(x.id) !== id); save('Producto eliminado.'); }
    }
});
$('#inventory-search').addEventListener('input', renderInventory);

// Finanzas
$('#form-finanzas').addEventListener('submit', e => {
    e.preventDefault();
    let tipo = $('#fin-tipo').value, monto = Number($('#fin-monto').value), desc = $('#fin-desc').value.trim();
    if (!desc || monto <= 0) return toast('Datos inválidos.');
    if (tipo === 'gasto' && monto > data.efectivo) return toast('Efectivo insuficiente.');
    data.efectivo += tipo === 'ingreso' ? monto : -monto;
    movement(tipo, `(Efectivo) ${desc}`, monto, { action: 'fin_mov', type: tipo, amount: monto });
    $('#form-finanzas').reset(); save('Movimiento en efectivo registrado.');
});

// Cuentas Bancarias
$('#form-cuentas').addEventListener('submit', e => {
    e.preventDefault();
    let nombre = $('#cuenta-nombre').value.trim(), saldo = Number($('#cuenta-saldo').value);
    if (!nombre || isNaN(saldo) || saldo < 0) return toast('Ingresa nombre y saldo válido.');
    let newId = Date.now();
    data.cuentas.push({ id: newId, nombre, saldo });
    movement('ingreso', `Alta cuenta bancaria: ${nombre}`, saldo, { action: 'cuenta_create', id: newId });
    $('#form-cuentas').reset(); save('Cuenta guardada.');
});
function transferBank(id, n, type) {
    let c = data.cuentas.find(x => String(x.id) === String(id));
    if(!c || n <= 0) return;
    if (type === 'withdraw' && n > c.saldo) return toast('Saldo insuficiente en el banco.');
    c.saldo += type === 'deposit' ? n : -n;
    movement(type === 'deposit' ? 'ingreso' : 'gasto', `${type === 'deposit' ? 'Depósito a' : 'Retiro de'} ${c.nombre}`, n, { action: 'bank_mov', id: c.id, type, amount: n });
    save(type === 'deposit' ? 'Depósito exitoso.' : 'Retiro exitoso.');
}
$('#lista-cuentas').addEventListener('click', e => {
    let b = e.target.closest('[data-action]'); if (!b) return;
    let id = b.dataset.id;
    if (b.dataset.action === 'deposit') modal('Depositar a cuenta', 'Suma dinero representativo a este banco.', 'Monto $', .01, n => transferBank(id, n, 'deposit'), '.01');
    if (b.dataset.action === 'withdraw') modal('Retirar de cuenta', 'Resta dinero representativo de este banco.', 'Monto $', .01, n => transferBank(id, n, 'withdraw'), '.01');
    if (b.dataset.action === 'delete') {
        let c = data.cuentas.find(x => String(x.id) === id);
        if (c && confirm(`¿Eliminar ${c.nombre} con ${money(c.saldo)}?`)) {
            data.cuentas = data.cuentas.filter(x => String(x.id) !== id);
            save('Cuenta eliminada.');
        }
    }
});

// Metas
$('#form-metas').addEventListener('submit', e => {
    e.preventDefault();
    let nombre = $('#meta-nombre').value.trim(), objetivo = Number($('#meta-objetivo').value);
    if (!nombre || objetivo <= 0) return toast('Datos inválidos.');
    let newId = Date.now();
    data.metas.push({ id: newId, nombre, objetivo, aportado: 0 });
    movement('registro', `Meta creada: ${nombre}`, 0, { action: 'meta_create', id: newId });
    $('#form-metas').reset(); save('Meta creada.');
});
function contribute(id, n, source) {
    let g = data.metas.find(x => String(x.id) === String(id));
    if (!g || n <= 0) return;
    let payload = { action: 'meta_aporte', metaId: id, amount: n, source: source };
    
    if (source === 'efectivo') {
        if (n > data.efectivo) return toast('Efectivo insuficiente.');
        data.efectivo -= n;
    } else if (source && source.startsWith('bank_')) {
        let bId = source.split('_')[1];
        let c = data.cuentas.find(x => String(x.id) === String(bId));
        if (!c || n > c.saldo) return toast('Saldo en el banco insuficiente.');
        c.saldo -= n;
        payload.bankId = bId;
    } // Si es externo, no descuenta nada
    
    g.aportado = (+g.aportado||0) + n;
    data.reservado += n;
    movement('aporte', `Aportación a ${g.nombre}`, n, payload); 
    save('Aportación registrada.');
}
function withdraw(id, n) {
    let g = data.metas.find(x => String(x.id) === String(id));
    if (!g || n <= 0) return; if (n > g.aportado) return toast('Excede lo aportado.');
    g.aportado -= n; data.reservado = Math.max(0, data.reservado - n); data.efectivo += n; // Por defecto retira hacia Efectivo
    movement('retiro', `Retiro de meta: ${g.nombre}`, n, { action: 'meta_retiro', metaId: g.id, amount: n }); 
    save('Dinero devuelto a efectivo.');
}
$('#lista-metas').addEventListener('click', e => {
    let b = e.target.closest('[data-action]'); if (!b) return; let id = b.dataset.id;
    if (b.dataset.action === 'contribute') {
        // Generar lista de opciones de origen de fondos
        let opts = [
            { value: 'efectivo', text: `Efectivo (${money(data.efectivo)})` },
            { value: 'externo', text: 'Movimiento Externo (Dinero nuevo)' },
            ...data.cuentas.map(c => ({ value: `bank_${c.id}`, text: `${c.nombre} (${money(c.saldo)})` }))
        ];
        modal('Aportar a tu meta', 'Selecciona de dónde tomarás el dinero para esta meta.', 'Monto $', .01, (n, src) => contribute(id, n, src), '.01', opts);
    }
    if (b.dataset.action === 'withdraw') modal('Retirar de tu meta', 'El dinero regresará a tu EFECTIVO disponible.', 'Monto $', .01, n => withdraw(id, n), '.01');
    if (b.dataset.action === 'delete') {
        let g = data.metas.find(x => String(x.id) === id);
        if (g && confirm(`¿Eliminar ${g.nombre}? Su ahorro regresa a efectivo.`)) {
            let amount = +g.aportado||0; data.efectivo += amount; data.reservado = Math.max(0, data.reservado - amount);
            data.metas = data.metas.filter(x => String(x.id) !== id);
            movement('retiro', `Cierre de meta: ${g.nombre}`, amount); save('Meta eliminada.');
        }
    }
});

// Modales
function modal(title, desc, label, min, callback, step='1', options = null) {
    modalCallback = callback; 
    $('#modal-title').textContent = title; $('#modal-description').textContent = desc; 
    $('#modal-label').textContent = label; $('#modal-value').min = min; $('#modal-value').step = step; $('#modal-value').value = '';
    
    // Configurar Selector de Opciones si existen (Para Metas)
    let selCont = $('#modal-select-container'), sel = $('#modal-select');
    if (options) {
        sel.innerHTML = options.map(o => `<option value="${o.value}">${o.text}</option>`).join('');
        selCont.classList.remove('hidden');
    } else {
        selCont.classList.add('hidden');
    }

    $('#modal-backdrop').classList.remove('hidden'); $('#modal-value').focus();
}
function closeModal() { $('#modal-backdrop').classList.add('hidden'); modalCallback = null; }
$('#modal-close').onclick = closeModal; $('#modal-cancel').onclick = closeModal;
$('#modal-backdrop').addEventListener('click', e => { if (e.target.id === 'modal-backdrop') closeModal(); });
$('#modal-confirm').onclick = () => {
    let n = Number($('#modal-value').value);
    if (!Number.isFinite(n) || n < Number($('#modal-value').min)) return toast('Ingresa una cantidad válida.');
    let cb = modalCallback;
    let opt = !$('#modal-select-container').classList.contains('hidden') ? $('#modal-select').value : null;
    closeModal(); if (cb) cb(n, opt);
};
$('#modal-value').addEventListener('keydown', e => { if (e.key === 'Enter') $('#modal-confirm').click(); });

// Función Global para Deshacer un Movimiento
window.undoMovement = function(movId) {
    let idx = data.movimientos.findIndex(x => String(x.id) === String(movId));
    if (idx === -1) return;
    let m = data.movimientos[idx];
    let p = m.payload;

    if (!confirm(`¿Estás seguro de deshacer: "${m.descripcion}"?`)) return;
    if (!p) return toast('Este es un movimiento antiguo sin soporte para deshacer.');

    try {
        if (p.action === 'inv_create') {
            data.inventario = data.inventario.filter(x => x.id !== p.id);
        } else if (p.action === 'inv_buy') {
            let it = data.inventario.find(x => x.id === p.id);
            if (it) it.stock -= p.q;
            data.efectivo += p.cost;
        } else if (p.action === 'inv_adj') {
            let it = data.inventario.find(x => x.id === p.id);
            if (it) it.stock += p.diff;
            data.efectivo -= p.refund;
        } else if (p.action === 'inv_sell') {
            let it = data.inventario.find(x => x.id === p.id);
            if (it) { it.stock += p.q; it.vendidos -= p.q; }
            data.efectivo -= p.amount;
        } else if (p.action === 'fin_mov') {
            data.efectivo += (p.type === 'ingreso' ? -p.amount : p.amount);
        } else if (p.action === 'cuenta_create') {
            data.cuentas = data.cuentas.filter(x => x.id !== p.id);
        } else if (p.action === 'bank_mov') {
            let c = data.cuentas.find(x => x.id === p.id);
            if (c) c.saldo += (p.type === 'deposit' ? -p.amount : p.amount);
        } else if (p.action === 'meta_create') {
            data.metas = data.metas.filter(x => x.id !== p.id);
        } else if (p.action === 'meta_aporte') {
            let g = data.metas.find(x => x.id === p.metaId);
            if (g) g.aportado -= p.amount;
            data.reservado = Math.max(0, data.reservado - p.amount);
            
            if (p.source === 'efectivo') data.efectivo += p.amount;
            else if (p.source && p.source.startsWith('bank_')) {
                let c = data.cuentas.find(x => String(x.id) === String(p.bankId));
                if (c) c.saldo += p.amount;
            }
        } else if (p.action === 'meta_retiro') {
            let g = data.metas.find(x => x.id === p.metaId);
            if (g) g.aportado += p.amount;
            data.reservado += p.amount;
            data.efectivo -= p.amount;
        }
    } catch (e) { return toast('Hubo un error al deshacer.'); }

    data.movimientos.splice(idx, 1);
    save('Movimiento deshecho. Valores revertidos.');
};


// Renders
function renderInventory() {
    let q = $('#inventory-search').value.toLowerCase();
    let list = data.inventario.filter(p => (p.nombre + ' ' + (p.categoria||'')).toLowerCase().includes(q));
    $('#tabla-inventario').innerHTML = list.map(p => {
        let margin = p.precio > 0 ? (p.precio - p.costo) / p.precio * 100 : 0;
        return `<tr><td><b class="product-name">${esc(p.nombre)}</b><small class="product-category">${esc(p.categoria||'General')}</small></td><td>${+p.stock||0}</td><td>${+p.vendidos||0}</td><td>${money(p.costo)}</td><td>${money(p.precio)}</td><td class="profit-cell">${money(p.precio - p.costo)} <small>(${margin.toFixed(1)}%)</small></td><td><div class="action-group"><button class="mini-btn gold" data-action="sell" data-id="${p.id}" ${p.stock <= 0 ? 'disabled' : ''}>Vender</button><button class="mini-btn" data-action="stock" data-id="${p.id}">+ Stock</button><button class="mini-btn" data-action="edit" data-id="${p.id}">Editar</button><button class="mini-btn danger" data-action="delete" data-id="${p.id}">×</button></div></td></tr>`;
    }).join('');
    $('#inventory-empty').classList.toggle('hidden', list.length > 0);
    $('#inventory-count').textContent = data.inventario.length; $('#inventory-units').textContent = data.inventario.reduce((s, p) => s + (+p.stock||0), 0);
    $('#inventory-value').textContent = money(stockValue()); $('#inventory-sales').textContent = money(sales());
}
function renderAccounts() {
    $('#bank-total').textContent = money(bankValue());
    $('#accounts-empty').classList.toggle('hidden', data.cuentas.length > 0);
    $('#lista-cuentas').innerHTML = data.cuentas.map(c => `
        <article class="account-card">
            <div class="account-head"><h3>${esc(c.nombre)}</h3></div>
            <div class="account-balance"><strong>${money(c.saldo)}</strong><span>SALDO ACTUAL</span></div>
            <div class="goal-actions">
                <button class="btn btn-gold" data-action="deposit" data-id="${c.id}">＋ DEPOSITAR</button>
                <button class="btn btn-quiet" data-action="withdraw" data-id="${c.id}">RETIRAR</button>
                <button class="mini-btn danger" data-action="delete" data-id="${c.id}">×</button>
            </div>
        </article>
    `).join('');
}
function renderGoals() {
    $('#goals-count').textContent = data.metas.length; $('#goals-empty').classList.toggle('hidden', data.metas.length > 0);
    $('#lista-metas').innerHTML = data.metas.map(g => {
        let a = +g.aportado||0, t = +g.objetivo||0, p = t ? Math.min(100, a / t * 100) : 0;
        return `<article class="goal-card"><div class="goal-head"><div><div class="eyebrow">META PERSONAL</div><h3>${esc(g.nombre)}</h3></div><strong class="goal-percent">${p.toFixed(1)}%</strong></div><div class="goal-numbers"><div><strong>${money(a)}</strong><span>AHORRADO</span></div><div style="text-align:right"><strong>${money(t)}</strong><span>OBJETIVO</span></div></div><div class="progress-track"><div class="progress-fill" style="width:${p}%"></div></div><p class="goal-remaining">Faltan ${money(Math.max(0, t - a))} para completar esta meta.</p><div class="goal-actions"><button class="btn btn-gold" data-action="contribute" data-id="${g.id}">＋ APORTAR</button><button class="btn btn-quiet" data-action="withdraw" data-id="${g.id}">RETIRAR</button><button class="mini-btn danger" data-action="delete" data-id="${g.id}">×</button></div></article>`;
    }).join('');
    $('#dashboard-goals').innerHTML = data.metas.slice(0, 3).map(g => {
        let a = +g.aportado||0, t = +g.objetivo||0, p = t ? Math.min(100, a / t * 100) : 0;
        return `<div><div class="compact-goal-top"><b>${esc(g.nombre)}</b><span>${p.toFixed(1)}%</span></div><div class="progress-track"><div class="progress-fill" style="width:${p}%"></div></div><div class="compact-goal-sub"><span>${money(a)} reunidos</span><span>${money(Math.max(0, t - a))} restantes</span></div></div>`;
    }).join('') || '<div class="empty-state">Crea una meta para visualizar tu avance.</div>';
}
const inTypes = ['venta', 'ingreso', 'retiro', 'ajuste'];
function amountText(m) { return `${inTypes.includes(m.tipo) ? '+' : ['compra', 'gasto', 'aporte'].includes(m.tipo) ? '−' : ''}${money(m.monto)}`; }
function renderMovements() {
    let filter = $('#movement-filter').value, arr = data.movimientos.filter(m => filter === 'todos' || m.tipo === filter);
    
    // Aquí se agregó la columna para Deshacer
    $('#tabla-movimientos').innerHTML = arr.map(m => `<tr><td>${dateFmt(m.fecha)}</td><td>${esc(m.tipo).toUpperCase()}</td><td>${esc(m.descripcion)}</td><td class="${inTypes.includes(m.tipo) ? 'amount-in' : 'amount-out'}">${amountText(m)}</td><td><button class="mini-btn danger" data-action="undo" data-id="${m.id}">Deshacer</button></td></tr>`).join('');
    
    $('#movements-empty').classList.toggle('hidden', arr.length > 0);
    $('#dashboard-movements').innerHTML = data.movimientos.slice(0, 5).map(m => `<div class="movement-row"><span class="movement-icon">${({ venta: '↗', compra: '▤', ingreso: '+', gasto: '−', aporte: '◎', retiro: '↙' }[m.tipo] || '•')}</span><div class="movement-info"><strong>${esc(m.descripcion)}</strong><small>${dateFmt(m.fecha)} · ${esc(m.tipo)}</small></div><span class="movement-amount ${inTypes.includes(m.tipo) ? 'amount-in' : 'amount-out'}">${amountText(m)}</span></div>`).join('') || '<div class="empty-state">Todavía no hay movimientos.</div>';
}

// Evento click de la tabla de movimientos para deshacer
$('#tabla-movimientos').addEventListener('click', e => {
    let b = e.target.closest('[data-action="undo"]');
    if(b) undoMovement(b.dataset.id);
});

$('#movement-filter').onchange = renderMovements;

function render() {
    $('#dash-cash').textContent = money(data.efectivo); 
    $('#dash-stock').textContent = money(stockValue());
    $('#dash-bank').textContent = money(bankValue()); 
    $('#dash-reserved').textContent = money(data.reservado);
    $('#fin-cash').textContent = money(data.efectivo); 
    $('#fin-reserved').textContent = money(data.reservado);
    $('#fin-bank').textContent = money(bankValue());
    renderInventory(); renderAccounts(); renderGoals(); renderMovements();
}

$('#today-label').textContent = new Date().toLocaleDateString('es-MX', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();
go('dashboard'); // Llama el render inicial de vistas
render();
