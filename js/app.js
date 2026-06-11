const STORAGE_KEY = 'stockscan_inventory';
const LOG_KEY = 'stockscan_log';
const LOW_STOCK_THRESHOLD = 10;

const SAMPLE_DATA = [
  { id: 1, upc: '088888888888', name: 'Widget Pro', category: 'Electronics', qty: 45, minStock: 10 },
  { id: 2, upc: '012345678905', name: 'Cable Pack 10ft', category: 'Accessories', qty: 8, minStock: 15 },
  { id: 3, upc: '072140987654', name: 'Mount Bracket', category: 'Hardware', qty: 0, minStock: 5 },
  { id: 4, upc: '085000123456', name: 'Power Adapter 12V', category: 'Electronics', qty: 120, minStock: 20 },
  { id: 5, upc: '036000291452', name: 'Sensor Module', category: 'Components', qty: 15, minStock: 10 },
  { id: 6, upc: '041333424001', name: 'Label Roll (500)', category: 'Supplies', qty: 6, minStock: 10 }
];

function loadInventory() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) return JSON.parse(saved);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(SAMPLE_DATA));
  return [...SAMPLE_DATA];
}

function saveInventory(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function loadLog() {
  return JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
}

function addLog(action, upc, name, qtyChange) {
  const log = loadLog();
  log.unshift({
    action, upc, name, qtyChange,
    time: new Date().toLocaleString()
  });
  localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(0, 20)));
  renderRecentScans();
}

function findByUPC(upc) {
  const clean = upc.replace(/\D/g, '');
  return loadInventory().find(i => i.upc === clean || i.upc === upc);
}

function updateStock(upc, delta) {
  const items = loadInventory();
  const idx = items.findIndex(i => i.upc === upc.replace(/\D/g, '') || i.upc === upc);
  if (idx === -1) return null;

  items[idx].qty = Math.max(0, items[idx].qty + delta);
  saveInventory(items);
  const action = delta > 0 ? 'Stock In' : 'Stock Out';
  addLog(action, items[idx].upc, items[idx].name, delta);
  refreshUI();
  return items[idx];
}

function addItem(data) {
  const items = loadInventory();
  const upc = data.upc.replace(/\D/g, '');
  if (items.some(i => i.upc === upc)) {
    showToast('UPC already exists in inventory');
    return false;
  }
  const newItem = {
    id: Date.now(),
    upc,
    name: data.name,
    category: data.category || 'General',
    qty: parseInt(data.qty, 10) || 0,
    minStock: parseInt(data.minStock, 10) || 10
  };
  items.push(newItem);
  saveInventory(items);
  addLog('Added', upc, newItem.name, newItem.qty);
  refreshUI();
  showToast(`Added: ${newItem.name}`);
  return true;
}

function deleteItem(id) {
  const items = loadInventory().filter(i => i.id !== id);
  saveInventory(items);
  refreshUI();
  showToast('Item removed');
}

function getStats(items) {
  const totalItems = items.length;
  const totalUnits = items.reduce((s, i) => s + i.qty, 0);
  const lowStock = items.filter(i => i.qty > 0 && i.qty <= i.minStock).length;
  const outOfStock = items.filter(i => i.qty === 0).length;
  return { totalItems, totalUnits, lowStock, outOfStock };
}

function stockClass(item) {
  if (item.qty === 0) return 'stock-out';
  if (item.qty <= item.minStock) return 'stock-low';
  return 'stock-ok';
}

function stockLabel(item) {
  if (item.qty === 0) return 'Out of stock';
  if (item.qty <= item.minStock) return 'Low stock';
  return 'In stock';
}

function refreshUI() {
  const items = loadInventory();
  const stats = getStats(items);
  document.getElementById('stat-items').textContent = stats.totalItems;
  document.getElementById('stat-units').textContent = stats.totalUnits.toLocaleString();
  document.getElementById('stat-low').textContent = stats.lowStock;
  document.getElementById('stat-out').textContent = stats.outOfStock;
  renderTable(items);
}

function renderTable(items, filter = '') {
  const tbody = document.getElementById('inventory-body');
  const q = filter.toLowerCase();
  const filtered = items.filter(i =>
    i.name.toLowerCase().includes(q) ||
    i.upc.includes(q) ||
    i.category.toLowerCase().includes(q)
  );

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No items found</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(item => `
    <tr>
      <td class="upc-cell">${item.upc}</td>
      <td><strong>${item.name}</strong></td>
      <td>${item.category}</td>
      <td>
        <span class="stock-badge ${stockClass(item)}">${item.qty} · ${stockLabel(item)}</span>
      </td>
      <td>${item.minStock}</td>
      <td>
        <div class="row-actions">
          <button class="btn btn-sm btn-success" onclick="quickAdjust('${item.upc}', 1)">+1</button>
          <button class="btn btn-sm btn-danger" onclick="quickAdjust('${item.upc}', -1)">−1</button>
          <button class="btn btn-sm btn-outline" onclick="deleteItem(${item.id})">Delete</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function quickAdjust(upc, delta) {
  const item = updateStock(upc, delta);
  if (item) showToast(`${item.name}: ${item.qty} in stock`);
}

function handleScan(upc) {
  const clean = upc.replace(/\D/g, '');
  const resultEl = document.getElementById('scan-result');
  const item = findByUPC(clean);

  resultEl.classList.add('show');

  if (item) {
    resultEl.classList.remove('not-found');
    resultEl.innerHTML = `
      <h3>✓ Item Found</h3>
      <p><strong>${item.name}</strong></p>
      <p class="upc">UPC: ${item.upc}</p>
      <p>Current stock: <strong>${item.qty}</strong> units</p>
      <div class="stock-actions">
        <button class="btn btn-success" onclick="scanAdjust('${item.upc}', 1)">+ Stock In</button>
        <button class="btn btn-danger" onclick="scanAdjust('${item.upc}', -1)">− Stock Out</button>
        <button class="btn btn-primary" onclick="scanAdjust('${item.upc}', 5)">+ Add 5</button>
      </div>
    `;
  } else {
    resultEl.classList.add('not-found');
    resultEl.innerHTML = `
      <h3>UPC Not in Inventory</h3>
      <p class="upc">Scanned: ${clean}</p>
      <p>This UPC is not registered. Add it as a new item?</p>
      <div class="stock-actions">
        <button class="btn btn-primary" onclick="openAddModal('${clean}')">+ Add New Item</button>
      </div>
    `;
  }
}

function scanAdjust(upc, delta) {
  const item = updateStock(upc, delta);
  if (item) {
    showToast(`${delta > 0 ? '+' : ''}${delta} → ${item.name}: ${item.qty} units`);
    handleScan(upc);
  }
}

function renderRecentScans() {
  const el = document.getElementById('recent-scans-list');
  if (!el) return;
  const log = loadLog();
  if (!log.length) {
    el.innerHTML = '<p style="color:var(--muted);font-size:0.85rem;">No scans yet</p>';
    return;
  }
  el.innerHTML = log.slice(0, 8).map(l => `
    <div class="recent-item">
      <span>${l.action}: <strong>${l.name}</strong></span>
      <span>${l.qtyChange > 0 ? '+' : ''}${l.qtyChange} · ${l.time.split(',')[1] || l.time}</span>
    </div>
  `).join('');
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2800);
}

function openAddModal(upc = '') {
  document.getElementById('add-upc').value = upc;
  document.getElementById('modal-add').classList.add('open');
}

function closeModal() {
  document.getElementById('modal-add').classList.remove('open');
  document.getElementById('add-form').reset();
}

function resetDemo() {
  if (confirm('Reset to sample inventory data?')) {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LOG_KEY);
    loadInventory();
    refreshUI();
    renderRecentScans();
    showToast('Demo data restored');
  }
}

// Tabs
document.addEventListener('DOMContentLoaded', () => {
  refreshUI();
  renderRecentScans();

  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(tab.dataset.tab).classList.add('active');
      if (tab.dataset.tab === 'scan-panel') initScanner();
      else stopScanner();
    });
  });

  document.getElementById('search-input').addEventListener('input', e => {
    renderTable(loadInventory(), e.target.value);
  });

  document.getElementById('manual-upc').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const val = e.target.value.trim();
      if (val) { handleScan(val); e.target.value = ''; }
    }
  });

  document.getElementById('manual-submit').addEventListener('click', () => {
    const val = document.getElementById('manual-upc').value.trim();
    if (val) { handleScan(val); document.getElementById('manual-upc').value = ''; }
  });

  document.getElementById('add-form').addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    if (addItem(Object.fromEntries(fd))) closeModal();
  });

  document.getElementById('modal-add').addEventListener('click', e => {
    if (e.target.id === 'modal-add') closeModal();
  });

  // Demo UPC quick buttons
  document.querySelectorAll('[data-demo-upc]').forEach(btn => {
    btn.addEventListener('click', () => handleScan(btn.dataset.demoUpc));
  });
});

let html5QrCode = null;
let scannerRunning = false;

function initScanner() {
  if (scannerRunning || typeof Html5Qrcode === 'undefined') return;

  html5QrCode = new Html5Qrcode('reader');
  const config = { fps: 10, qrbox: { width: 280, height: 120 }, formatsToSupport: [
    Html5QrcodeSupportedFormats.UPC_A,
    Html5QrcodeSupportedFormats.UPC_E,
    Html5QrcodeSupportedFormats.EAN_13,
    Html5QrcodeSupportedFormats.CODE_128
  ]};

  html5QrCode.start(
    { facingMode: 'environment' },
    config,
    decoded => {
      if (decoded) {
        handleScan(decoded);
        html5QrCode.pause(true);
        setTimeout(() => html5QrCode.resume(), 2000);
      }
    },
    () => {}
  ).then(() => {
    scannerRunning = true;
    document.getElementById('scanner-status').textContent = 'Camera active — point at UPC barcode';
  }).catch(() => {
    document.getElementById('scanner-status').textContent = 'Camera unavailable — use manual UPC entry or demo buttons below';
    document.getElementById('reader').innerHTML = '<div style="padding:40px;text-align:center;color:#94a3b8;">📷 Camera not available<br><small>Use manual entry or demo UPC buttons</small></div>';
  });
}

function stopScanner() {
  if (html5QrCode && scannerRunning) {
    html5QrCode.stop().catch(() => {});
    scannerRunning = false;
  }
}
