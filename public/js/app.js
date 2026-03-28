/* ═══════════════════════════════════════════════════════
   AssetHub — Frontend Application v2
═══════════════════════════════════════════════════════ */
'use strict';

/* ── State ──────────────────────────────────────────── */
let currentUser    = null;
let allAssets      = [];
let allAccessories = [];
let allUsers       = [];
let allEntities    = [];
let allAssetTypes  = [];
let allAccTypes    = [];

let editingAssetId     = null;
let editingAccId       = null;
let editingUserId      = null;

let deleteTarget = null;   // { type, id, name }

const assetFilters = { search: '', type: '', status: '' };
const accFilters   = { search: '', type: '', status: '' };

let statusChartInst = null;
let typeChartInst   = null;

/* ── DOM helpers ─────────────────────────────────────── */
const $ = id => document.getElementById(id);
function esc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* ── API helpers ─────────────────────────────────────── */
async function api(method, url, body) {
  const opts = { method, headers: {} };
  if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  const r = await fetch(url, opts);
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
  return data;
}
const GET    = url       => api('GET',    url);
const POST   = (url, b) => api('POST',   url, b);
const PUT    = (url, b) => api('PUT',    url, b);
const DELETE = url       => api('DELETE', url);

/* ═══════════════════════════════════════════════════════
   AUTH
═══════════════════════════════════════════════════════ */
async function checkAuth() {
  try {
    currentUser = await GET('/api/auth/me');
  } catch {
    window.location.href = '/login';
    return;
  }
  // Show user in sidebar
  $('footerName').textContent  = currentUser.name;
  $('footerRole').textContent  = currentUser.role === 'admin' ? 'Administrator' : 'User';
  $('footerAvatar').textContent = currentUser.name.slice(0, 2).toUpperCase();

  // Show admin-only UI elements
  if (currentUser.role === 'admin') {
    document.body.classList.add('is-admin');
    document.querySelectorAll('.nav-admin-only').forEach(el => el.style.display = 'flex');
    $('importExcelBtn').style.display      = 'inline-flex';
    $('downloadTemplateBtn').style.display = 'inline-flex';
  }
}

$('logoutBtn').addEventListener('click', async () => {
  await POST('/api/auth/logout');
  window.location.href = '/login';
});

/* ═══════════════════════════════════════════════════════
   NAVIGATION
═══════════════════════════════════════════════════════ */
const VIEW_TITLES = {
  dashboard:   'Dashboard',
  assets:      'Assets',
  accessories: 'Accessories',
  labels:      'Labels & Settings'
};

const ADD_BTN_LABELS = {
  dashboard:   'Add Asset',
  assets:      'Add Asset',
  accessories: 'Add Accessory',
  labels:      null
};

function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  $('view-' + name).classList.add('active');
  document.querySelector(`[data-view="${name}"]`)?.classList.add('active');
  $('topbarTitle').textContent = VIEW_TITLES[name] || name;

  const addBtn = $('globalAddBtn');
  if (ADD_BTN_LABELS[name]) {
    addBtn.style.display = '';
    addBtn.innerHTML = `<i data-lucide="plus"></i> ${ADD_BTN_LABELS[name]}`;
    lucide.createIcons({ nodes: [addBtn] });
  } else {
    addBtn.style.display = 'none';
  }

  if (name === 'dashboard')   loadDashboard();
  if (name === 'assets')      loadAssets();
  if (name === 'accessories') loadAccessories();
  if (name === 'labels')      loadLabelsView();

  if (window.innerWidth <= 768) closeSidebar();
}

document.querySelectorAll('.nav-item').forEach(el => {
  el.addEventListener('click', e => { e.preventDefault(); showView(el.dataset.view); });
});

/* Sidebar toggle */
const sidebar = $('sidebar');
const layout  = document.querySelector('.layout');
function closeSidebar() { sidebar.classList.remove('mobile-open'); sidebar.classList.add('collapsed'); layout.classList.add('sidebar-collapsed'); }

$('sidebarToggle').addEventListener('click', () => {
  if (window.innerWidth <= 768) sidebar.classList.toggle('mobile-open');
  else { sidebar.classList.toggle('collapsed'); layout.classList.toggle('sidebar-collapsed'); }
});

/* Global Add */
$('globalAddBtn').addEventListener('click', () => {
  const active = document.querySelector('.nav-item.active')?.dataset?.view;
  if (active === 'accessories') openAddAccessory();
  else { showView('assets'); openAddAsset(); }
});

/* Refresh */
$('refreshBtn').addEventListener('click', async () => {
  const icon = $('refreshBtn').querySelector('i');
  icon.style.transform = 'rotate(360deg)'; icon.style.transition = 'transform .5s ease';
  const view = document.querySelector('.view.active')?.id?.replace('view-', '') || 'dashboard';
  if (view === 'dashboard')   await loadDashboard();
  if (view === 'assets')      await loadAssets();
  if (view === 'accessories') await loadAccessories();
  if (view === 'labels')      await loadLabelsView();
  setTimeout(() => { icon.style.transform = ''; icon.style.transition = ''; }, 600);
  toast('Refreshed', 'info');
});

/* ═══════════════════════════════════════════════════════
   LABELS — load dropdown data
═══════════════════════════════════════════════════════ */
async function loadDropdownData() {
  [allEntities, allAssetTypes, allAccTypes] = await Promise.all([
    GET('/api/labels/entities'),
    GET('/api/labels/asset-types'),
    GET('/api/labels/accessory-types')
  ]);
  populateDropdown('fEntity',    allEntities,   '— Select Entity —');
  populateDropdown('fAssetType', allAssetTypes, '— Select Type —');
  populateDropdown('acEntity',   allEntities,   '— Select Entity —');
  populateDropdown('acItemType', allAccTypes,   '— Select Type —');
  populateFilterDropdown('fType',  allAssetTypes);
  populateFilterDropdown('acType', allAccTypes);
}

function populateDropdown(id, items, placeholder) {
  const sel = $(id);
  if (!sel) return;
  const cur = sel.value;
  // For entity dropdowns, filter to user's allowed entities (non-admin)
  const allowed = (id === 'fEntity' || id === 'acEntity')
    ? (currentUser?.role === 'admin' ? items : items.filter(e => currentUser?.entities?.includes(e)))
    : items;
  sel.innerHTML = `<option value="">${placeholder}</option>` +
    allowed.map(v => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
}

function populateFilterDropdown(id, items) {
  const sel = $(id);
  if (!sel) return;
  const cur = sel.value;
  sel.innerHTML = `<option value="">All Types</option>` +
    items.map(v => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
}

/* ═══════════════════════════════════════════════════════
   DASHBOARD
═══════════════════════════════════════════════════════ */
async function loadDashboard() {
  try {
    const [as, acs] = await Promise.all([GET('/api/assets/stats'), GET('/api/accessories/stats')]);
    $('sTotal').textContent    = as.total;
    $('sAssigned').textContent = as.assigned;
    $('sStock').textContent    = as.stock;
    $('sRepair').textContent   = as.repair;
    $('sScrap').textContent    = as.scrap;
    $('asTotal').textContent    = acs.total;
    $('asAssigned').textContent = acs.assigned;
    $('asStock').textContent    = acs.stock;
    $('asRepair').textContent   = acs.repair;
    $('asScrap').textContent    = acs.scrap;
    $('navBadge').textContent    = as.total;
    $('navBadgeAcc').textContent = acs.total;
    renderStatusChart(as.byStatus);
    renderTypeChart(as.byType);
  } catch { toast('Failed to load dashboard', 'error'); }
}

const STATUS_COLORS = { 'Assigned':'#10B981','Stock':'#6366F1','Need to Repair':'#F59E0B','Scrap':'#EF4444' };

function renderStatusChart(byStatus) {
  const wrap = document.querySelector('.chart-wrap');
  if (!byStatus?.length) { wrap.innerHTML = emptyChart(); $('statusLegend').innerHTML = ''; return; }
  wrap.innerHTML = '<canvas id="statusChart"></canvas>';
  const labels = byStatus.map(r => r.status), data = byStatus.map(r => r.count);
  const colors = labels.map(l => STATUS_COLORS[l] || '#94A3B8');
  if (statusChartInst) statusChartInst.destroy();
  statusChartInst = new Chart($('statusChart'), {
    type: 'doughnut',
    data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 0, hoverOffset: 8 }] },
    options: { cutout:'68%', plugins:{ legend:{display:false}, tooltip:{callbacks:{label:ctx=>` ${ctx.label}: ${ctx.parsed}`}}}, animation:{animateScale:true} }
  });
  $('statusLegend').innerHTML = labels.map((l,i) => `
    <div class="legend-item">
      <span class="legend-dot" style="background:${colors[i]}"></span>
      <span>${l}</span><strong style="margin-left:auto;color:var(--text)">${data[i]}</strong>
    </div>`).join('');
}

function renderTypeChart(byType) {
  const wrap = document.querySelector('.chart-wrap-bar');
  if (!byType?.length) { wrap.innerHTML = emptyChart(); return; }
  wrap.innerHTML = '<canvas id="typeChart"></canvas>';
  if (typeChartInst) typeChartInst.destroy();
  typeChartInst = new Chart($('typeChart'), {
    type: 'bar',
    data: { labels: byType.map(r=>r.type), datasets: [{ label:'Count', data: byType.map(r=>r.count), backgroundColor:'#6366F1', borderRadius:6, borderSkipped:false, hoverBackgroundColor:'#4F46E5' }] },
    options: { responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false}}, scales:{ x:{grid:{display:false},ticks:{font:{size:11},color:'#94A3B8'}}, y:{grid:{color:'#F1F5F9'},ticks:{font:{size:11},color:'#94A3B8',stepSize:1},beginAtZero:true} } }
  });
}

function emptyChart() { return `<div class="chart-empty"><i data-lucide="bar-chart-2"></i><p>No data yet</p></div>`; }

/* ═══════════════════════════════════════════════════════
   ASSETS
═══════════════════════════════════════════════════════ */
async function loadAssets() {
  try {
    allAssets = await GET('/api/assets?' + new URLSearchParams(assetFilters).toString());
    renderAssetsTable(allAssets);
  } catch { toast('Failed to load assets', 'error'); }
}

function renderAssetsTable(assets) {
  $('recordPill').textContent = `${assets.length} record${assets.length !== 1 ? 's' : ''}`;
  if (!assets.length) {
    $('tableBody').innerHTML = `<tr><td colspan="11"><div class="empty-state"><div class="empty-icon"><i data-lucide="inbox"></i></div><h4>No assets found</h4><p>Add an asset or adjust filters.</p></div></td></tr>`;
    $('tableFooter').textContent = '';
    lucide.createIcons(); return;
  }
  $('tableBody').innerHTML = assets.map((a,i) => `
    <tr>
      <td class="td-num">${i+1}</td>
      <td class="td-entity">${esc(a.entity)}</td>
      <td>${a.emp_code ? esc(a.emp_code) : '<span style="color:var(--text-light)">—</span>'}</td>
      <td class="td-user">${esc(a.username)}</td>
      <td class="td-desig">${esc(a.designation)}</td>
      <td><span class="type-chip">${esc(a.asset_type)}</span></td>
      <td>${a.asset_tag ? `<span class="td-tag">${esc(a.asset_tag)}</span>` : '<span style="color:var(--text-light)">—</span>'}</td>
      <td>${statusBadge(a.status)}</td>
      <td class="td-remarks">${a.remarks ? esc(a.remarks) : '<span style="color:var(--text-light)">—</span>'}</td>
      <td>${prevUsersCell(a.previous_users)}</td>
      <td><div class="actions">
        <button class="btn-tbl btn-tbl-edit" onclick="openEditAsset(${a.id})"><i data-lucide="pencil"></i> Edit</button>
        <button class="btn-tbl btn-tbl-handover" title="Download Handover Form" onclick="downloadHandover(${a.id})"><i data-lucide="file-down"></i></button>
        ${currentUser?.role === 'admin' ? `<button class="btn-tbl btn-tbl-delete" onclick="confirmDelete('asset',${a.id},'${esc(a.asset_tag||a.username)}')"><i data-lucide="trash-2"></i></button>` : ''}
      </div></td>
    </tr>`).join('');
  $('tableFooter').innerHTML = `<span>Showing <strong>${assets.length}</strong> asset${assets.length!==1?'s':''}</span><span>Last updated: ${new Date().toLocaleTimeString()}</span>`;
  lucide.createIcons();
}

function statusBadge(s) {
  const map = { 'Assigned':'assigned','Stock':'stock','Need to Repair':'repair','Scrap':'scrap' };
  return `<span class="badge badge-${map[s]||'stock'}">${esc(s)}</span>`;
}

function prevUsersCell(users) {
  if (!users || !users.length) return '<span style="color:var(--text-light)">—</span>';
  return `<div class="prev-chips">${users.map(u=>`<span class="prev-chip">${esc(u)}</span>`).join('')}</div>`;
}

/* Previous users dynamic rows */
function renderPrevUserRows(containerId, users) {
  const el = $(containerId);
  el.innerHTML = (users || []).map((u, i) => `
    <div class="prev-user-row" id="pur-${containerId}-${i}">
      <input type="text" value="${esc(u)}" placeholder="Enter username" />
      <button type="button" class="btn-remove-prev" onclick="removePrevUserRow('${containerId}',${i})"><i data-lucide="x"></i></button>
    </div>`).join('');
  lucide.createIcons();
}

function addPrevUserRow(which) {
  const containerId = which === 'asset' ? 'prevUsersAsset' : 'prevUsersAcc';
  const el = $(containerId);
  const idx = el.children.length;
  const div = document.createElement('div');
  div.className = 'prev-user-row';
  div.id = `pur-${containerId}-${idx}`;
  div.innerHTML = `<input type="text" placeholder="Enter username" /><button type="button" class="btn-remove-prev" onclick="this.parentElement.remove()"><i data-lucide="x"></i></button>`;
  el.appendChild(div);
  lucide.createIcons({ nodes: [div] });
  div.querySelector('input').focus();
}

function removePrevUserRow(containerId, idx) {
  const row = document.getElementById(`pur-${containerId}-${idx}`);
  if (row) row.remove();
}

function collectPrevUsers(containerId) {
  return [...$(containerId).querySelectorAll('input')]
    .map(i => i.value.trim()).filter(Boolean);
}

/* Asset filters */
$('fSearch').addEventListener('input',  e => { assetFilters.search = e.target.value; loadAssets(); });
$('fType').addEventListener('change',   e => { assetFilters.type   = e.target.value; loadAssets(); });
$('fStatus').addEventListener('change', e => { assetFilters.status = e.target.value; loadAssets(); });
$('clearFilters').addEventListener('click', () => {
  assetFilters.search = assetFilters.type = assetFilters.status = '';
  $('fSearch').value = $('fType').value = $('fStatus').value = '';
  loadAssets();
});

/* Asset modal */
function openAddAsset() {
  editingAssetId = null;
  $('assetForm').reset();
  renderPrevUserRows('prevUsersAsset', []);
  $('modalTitle').textContent = 'Add New Asset';
  $('modalSub').textContent   = 'Fill in the details to register a new asset.';
  $('modalHeaderIcon').innerHTML = '<i data-lucide="package-plus"></i>';
  $('formSubmit').innerHTML   = '<i data-lucide="save"></i> Save Asset';
  $('modalBackdrop').classList.add('open');
  setTimeout(() => { lucide.createIcons(); $('fEntity').focus(); }, 30);
}

function openEditAsset(id) {
  const a = allAssets.find(x => x.id === id); if (!a) return;
  editingAssetId = id;
  $('fEntity').value      = a.entity;
  $('fEmpCode').value     = a.emp_code || '';
  $('fUsername').value    = a.username;
  $('fDesignation').value = a.designation;
  $('fAssetType').value   = a.asset_type;
  $('fAssetTag').value    = a.asset_tag || '';
  $('fModalStatus').value = a.status;
  $('fRemarks').value     = a.remarks || '';
  renderPrevUserRows('prevUsersAsset', a.previous_users || []);
  $('modalTitle').textContent = 'Edit Asset';
  $('modalSub').textContent   = `Editing: ${a.asset_tag || a.username}`;
  $('modalHeaderIcon').innerHTML = '<i data-lucide="pencil"></i>';
  $('formSubmit').innerHTML   = '<i data-lucide="save"></i> Update Asset';
  $('modalBackdrop').classList.add('open');
  setTimeout(() => { lucide.createIcons(); $('fEntity').focus(); }, 30);
}

function closeAssetModal() { $('modalBackdrop').classList.remove('open'); editingAssetId = null; }
$('modalClose').addEventListener('click', closeAssetModal);
$('formCancel').addEventListener('click', closeAssetModal);
$('modalBackdrop').addEventListener('click', e => { if (e.target === $('modalBackdrop')) closeAssetModal(); });

$('assetForm').addEventListener('submit', async e => {
  e.preventDefault();
  const entity      = $('fEntity').value;
  const username    = $('fUsername').value.trim();
  const designation = $('fDesignation').value.trim();
  const asset_type  = $('fAssetType').value;
  if (!entity || !username || !designation || !asset_type) { toast('Fill all required fields', 'error'); return; }

  const btn = $('formSubmit'); btn.disabled = true;
  const data = { entity, emp_code: $('fEmpCode').value.trim(), username, designation, asset_type, asset_tag: $('fAssetTag').value.trim(), status: $('fModalStatus').value, remarks: $('fRemarks').value.trim(), previous_users: collectPrevUsers('prevUsersAsset') };
  try {
    if (editingAssetId) { await PUT(`/api/assets/${editingAssetId}`, data); toast('Asset updated', 'success'); }
    else                { await POST('/api/assets', data);                  toast('Asset added', 'success');   }
    closeAssetModal(); await loadAssets(); await loadDashboard();
  } catch (err) { toast(err.message, 'error'); }
  finally { btn.disabled = false; btn.innerHTML = `<i data-lucide="save"></i> ${editingAssetId?'Update':'Save'} Asset`; lucide.createIcons(); }
});

$('addAssetBtn').addEventListener('click', openAddAsset);

/* ═══════════════════════════════════════════════════════
   ACCESSORIES
═══════════════════════════════════════════════════════ */
async function loadAccessories() {
  try {
    allAccessories = await GET('/api/accessories?' + new URLSearchParams(accFilters).toString());
    renderAccessoriesTable(allAccessories);
  } catch { toast('Failed to load accessories', 'error'); }
}

function renderAccessoriesTable(items) {
  $('acRecordPill').textContent = `${items.length} record${items.length !== 1 ? 's' : ''}`;
  if (!items.length) {
    $('acTableBody').innerHTML = `<tr><td colspan="9"><div class="empty-state"><div class="empty-icon"><i data-lucide="inbox"></i></div><h4>No accessories found</h4><p>Add an accessory or adjust filters.</p></div></td></tr>`;
    $('acTableFooter').textContent = '';
    lucide.createIcons(); return;
  }
  $('acTableBody').innerHTML = items.map((a,i) => `
    <tr>
      <td class="td-num">${i+1}</td>
      <td class="td-entity">${esc(a.entity)}</td>
      <td class="td-user">${esc(a.username)}</td>
      <td class="td-desig">${esc(a.designation)}</td>
      <td><span class="type-chip">${esc(a.item_type)}</span></td>
      <td>${a.item_tag ? `<span class="td-tag">${esc(a.item_tag)}</span>` : '<span style="color:var(--text-light)">—</span>'}</td>
      <td>${statusBadge(a.status)}</td>
      <td class="td-remarks">${a.remarks ? esc(a.remarks) : '<span style="color:var(--text-light)">—</span>'}</td>
      <td><div class="actions">
        <button class="btn-tbl btn-tbl-edit" onclick="openEditAccessory(${a.id})"><i data-lucide="pencil"></i> Edit</button>
        ${currentUser?.role === 'admin' ? `<button class="btn-tbl btn-tbl-delete" onclick="confirmDelete('accessory',${a.id},'${esc(a.item_tag||a.username)}')"><i data-lucide="trash-2"></i></button>` : ''}
      </div></td>
    </tr>`).join('');
  $('acTableFooter').innerHTML = `<span>Showing <strong>${items.length}</strong> accessor${items.length!==1?'ies':'y'}</span><span>Last updated: ${new Date().toLocaleTimeString()}</span>`;
  lucide.createIcons();
}

$('acSearch').addEventListener('input',   e => { accFilters.search = e.target.value; loadAccessories(); });
$('acType').addEventListener('change',    e => { accFilters.type   = e.target.value; loadAccessories(); });
$('acStatus').addEventListener('change',  e => { accFilters.status = e.target.value; loadAccessories(); });
$('acClearFilters').addEventListener('click', () => {
  accFilters.search = accFilters.type = accFilters.status = '';
  $('acSearch').value = $('acType').value = $('acStatus').value = '';
  loadAccessories();
});

function openAddAccessory() {
  editingAccId = null;
  $('accessoryForm').reset();
  $('acModalTitle').textContent = 'Add Accessory';
  $('acModalSub').textContent   = 'Fill in the accessory details.';
  $('acModalHeaderIcon').innerHTML = '<i data-lucide="cpu"></i>';
  $('acFormSubmit').innerHTML   = '<i data-lucide="save"></i> Save Accessory';
  $('acModalBackdrop').classList.add('open');
  setTimeout(() => { lucide.createIcons(); $('acEntity').focus(); }, 30);
}

function openEditAccessory(id) {
  const a = allAccessories.find(x => x.id === id); if (!a) return;
  editingAccId = id;
  $('acEntity').value       = a.entity;
  $('acUsername').value     = a.username;
  $('acDesignation').value  = a.designation;
  $('acItemType').value     = a.item_type;
  $('acItemTag').value      = a.item_tag || '';
  $('acModalStatus').value  = a.status;
  $('acRemarks').value      = a.remarks || '';
  $('acModalTitle').textContent = 'Edit Accessory';
  $('acModalSub').textContent   = `Editing: ${a.item_tag || a.username}`;
  $('acModalHeaderIcon').innerHTML = '<i data-lucide="pencil"></i>';
  $('acFormSubmit').innerHTML   = '<i data-lucide="save"></i> Update Accessory';
  $('acModalBackdrop').classList.add('open');
  setTimeout(() => { lucide.createIcons(); $('acEntity').focus(); }, 30);
}

function closeAccModal() { $('acModalBackdrop').classList.remove('open'); editingAccId = null; }
$('acModalClose').addEventListener('click',  closeAccModal);
$('acFormCancel').addEventListener('click',  closeAccModal);
$('acModalBackdrop').addEventListener('click', e => { if (e.target === $('acModalBackdrop')) closeAccModal(); });

$('accessoryForm').addEventListener('submit', async e => {
  e.preventDefault();
  const entity      = $('acEntity').value;
  const username    = $('acUsername').value.trim();
  const designation = $('acDesignation').value.trim();
  const item_type   = $('acItemType').value;
  if (!entity || !username || !designation || !item_type) { toast('Fill all required fields', 'error'); return; }

  const btn = $('acFormSubmit'); btn.disabled = true;
  const data = { entity, username, designation, item_type, item_tag: $('acItemTag').value.trim(), status: $('acModalStatus').value, remarks: $('acRemarks').value.trim() };
  try {
    if (editingAccId) { await PUT(`/api/accessories/${editingAccId}`, data); toast('Accessory updated', 'success'); }
    else              { await POST('/api/accessories', data);                toast('Accessory added', 'success');   }
    closeAccModal(); await loadAccessories(); await loadDashboard();
  } catch (err) { toast(err.message, 'error'); }
  finally { btn.disabled = false; btn.innerHTML = `<i data-lucide="save"></i> ${editingAccId?'Update':'Save'} Accessory`; lucide.createIcons(); }
});

$('addAccessoryBtn').addEventListener('click', openAddAccessory);

/* ═══════════════════════════════════════════════════════
   LABELS VIEW
═══════════════════════════════════════════════════════ */
async function loadLabelsView() {
  await loadDropdownData();
  renderLabelList('entitiesList',  allEntities,   'entities',       'entity');
  renderLabelList('assetTypesList', allAssetTypes, 'asset-types',   'asset type');
  renderLabelList('accTypesList',  allAccTypes,   'accessory-types','accessory type');
  await loadUsers();
}

/* Tab switching */
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    $('tab-' + tab).classList.add('active');
  });
});

function renderLabelList(containerId, items, apiSlug, label) {
  const el = $(containerId);
  if (!items.length) {
    el.innerHTML = `<p style="color:var(--text-light);font-size:.85rem;padding:8px 0;">No ${label}s yet. Add one above.</p>`;
    return;
  }
  el.innerHTML = items.map(name => `
    <div class="label-item">
      <span class="label-name">${esc(name)}</span>
      <div class="label-actions">
        <button class="btn-icon-sm btn-icon-edit" onclick="openRenameLabel('${apiSlug}','${esc(name)}','${esc(label)}')"><i data-lucide="pencil"></i></button>
        <button class="btn-icon-sm btn-icon-del"  onclick="confirmDelete('label-${apiSlug}',null,'${esc(name)}')"><i data-lucide="trash-2"></i></button>
      </div>
    </div>`).join('');
  lucide.createIcons();
}

/* Add label inline */
function setupAddLabel(inputId, btnId, apiSlug, listId, stateArr, label) {
  $(btnId).addEventListener('click', async () => {
    const val = $(inputId).value.trim();
    if (!val) { toast(`Enter a ${label} name`, 'error'); return; }
    try {
      const updated = await POST(`/api/labels/${apiSlug}`, { name: val });
      $(inputId).value = '';
      if (apiSlug === 'entities')        allEntities   = updated;
      if (apiSlug === 'asset-types')     allAssetTypes = updated;
      if (apiSlug === 'accessory-types') allAccTypes   = updated;
      renderLabelList(listId, updated, apiSlug, label);
      await loadDropdownData();
      toast(`${label} added`, 'success');
    } catch (err) { toast(err.message, 'error'); }
  });
  $(inputId).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $(btnId).click(); } });
}

setupAddLabel('newEntityInput',   'addEntityBtn',   'entities',        'entitiesList',  allEntities,   'entity');
setupAddLabel('newAssetTypeInput','addAssetTypeBtn', 'asset-types',    'assetTypesList', allAssetTypes, 'asset type');
setupAddLabel('newAccTypeInput',  'addAccTypeBtn',   'accessory-types','accTypesList',  allAccTypes,   'accessory type');

/* Rename label modal */
let renameTarget = null;
function openRenameLabel(apiSlug, oldName, label) {
  renameTarget = { apiSlug, oldName };
  $('labelModalTitle').textContent = `Rename ${label}`;
  $('labelInput').value = oldName;
  $('labelModalBackdrop').classList.add('open');
  setTimeout(() => $('labelInput').focus(), 30);
}
function closeLabelModal() { $('labelModalBackdrop').classList.remove('open'); renameTarget = null; }
$('labelModalClose').addEventListener('click',  closeLabelModal);
$('labelFormCancel').addEventListener('click',  closeLabelModal);
$('labelModalBackdrop').addEventListener('click', e => { if (e.target === $('labelModalBackdrop')) closeLabelModal(); });

$('labelFormSubmit').addEventListener('click', async () => {
  if (!renameTarget) return;
  const newName = $('labelInput').value.trim();
  if (!newName) { toast('Enter a name', 'error'); return; }
  try {
    const updated = await PUT(`/api/labels/${renameTarget.apiSlug}/${encodeURIComponent(renameTarget.oldName)}`, { name: newName });
    const slug = renameTarget.apiSlug;
    if (slug === 'entities')        { allEntities   = updated; renderLabelList('entitiesList',   updated, slug, 'entity'); }
    if (slug === 'asset-types')     { allAssetTypes = updated; renderLabelList('assetTypesList', updated, slug, 'asset type'); }
    if (slug === 'accessory-types') { allAccTypes   = updated; renderLabelList('accTypesList',   updated, slug, 'accessory type'); }
    await loadDropdownData();
    closeLabelModal();
    toast('Renamed', 'success');
  } catch (err) { toast(err.message, 'error'); }
});

/* ═══════════════════════════════════════════════════════
   USERS
═══════════════════════════════════════════════════════ */
async function loadUsers() {
  try {
    allUsers = await GET('/api/users');
    renderUsersTable(allUsers);
  } catch { }
}

function renderUsersTable(users) {
  const tbody = $('usersTableBody');
  if (!users.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:30px;color:var(--text-light);">No users found</td></tr>`;
    return;
  }
  tbody.innerHTML = users.map((u, i) => `
    <tr>
      <td class="td-num">${i+1}</td>
      <td class="td-entity">${esc(u.name)}</td>
      <td class="td-user">${esc(u.username)}</td>
      <td><span class="role-badge role-${u.role}">${u.role}</span></td>
      <td>
        ${u.role === 'admin'
          ? '<span style="color:var(--text-muted);font-size:.8rem;">All entities</span>'
          : u.entities?.length
            ? `<div class="entity-chips">${u.entities.map(e=>`<span class="entity-chip">${esc(e)}</span>`).join('')}</div>`
            : '<span style="color:var(--c-scrap);font-size:.8rem;">No access</span>'
        }
      </td>
      <td><span class="${u.active ? 'status-active' : 'status-inactive'}">${u.active ? '● Active' : '● Inactive'}</span></td>
      <td><div class="actions">
        <button class="btn-tbl btn-tbl-edit" onclick="openEditUser(${u.id})"><i data-lucide="pencil"></i> Edit</button>
        ${u.id !== currentUser?.id
          ? `<button class="btn-tbl btn-tbl-delete" onclick="confirmDelete('user',${u.id},'${esc(u.username)}')"><i data-lucide="trash-2"></i></button>`
          : ''}
      </div></td>
    </tr>`).join('');
  lucide.createIcons();
}

function openAddUser() {
  editingUserId = null;
  $('userForm').reset();
  $('uActive').checked = true;
  $('userModalTitle').textContent = 'Add User';
  $('userModalSub').textContent   = 'Create a new login account.';
  $('uPasswordLabel').innerHTML   = 'Password <span class="req">*</span>';
  $('uPassword').required         = true;
  $('uActiveField').style.display = 'none';
  buildEntityCheckboxes([]);
  toggleRoleField($('uRole').value);
  $('userModalBackdrop').classList.add('open');
  setTimeout(() => { lucide.createIcons(); $('uName').focus(); }, 30);
}

function openEditUser(id) {
  const u = allUsers.find(x => x.id === id); if (!u) return;
  editingUserId = id;
  $('uName').value     = u.name;
  $('uUsername').value = u.username;
  $('uPassword').value = '';
  $('uRole').value     = u.role;
  $('uActive').checked = u.active;
  $('userModalTitle').textContent = 'Edit User';
  $('userModalSub').textContent   = `Editing: ${u.username}`;
  $('uPasswordLabel').innerHTML   = 'Password <span style="color:var(--text-muted);font-weight:400;">(leave blank to keep)</span>';
  $('uPassword').required         = false;
  $('uActiveField').style.display = '';
  buildEntityCheckboxes(u.entities || []);
  toggleRoleField(u.role);
  $('userModalBackdrop').classList.add('open');
  setTimeout(() => { lucide.createIcons(); $('uName').focus(); }, 30);
}

function buildEntityCheckboxes(selected) {
  const container = $('uEntitiesCheckboxes');
  if (!allEntities.length) {
    container.innerHTML = '<span style="color:var(--text-muted);font-size:.82rem;">No entities defined yet. Add them in the Entities tab.</span>';
    return;
  }
  container.innerHTML = allEntities.map(e => `
    <label>
      <input type="checkbox" value="${esc(e)}" ${selected.includes(e) ? 'checked' : ''}/>
      ${esc(e)}
    </label>`).join('');
}

function toggleRoleField(role) {
  $('uEntitiesField').style.display = role === 'admin' ? 'none' : '';
}

$('uRole').addEventListener('change', e => toggleRoleField(e.target.value));

function closeUserModal() { $('userModalBackdrop').classList.remove('open'); editingUserId = null; }
$('userModalClose').addEventListener('click',  closeUserModal);
$('userFormCancel').addEventListener('click',  closeUserModal);
$('userModalBackdrop').addEventListener('click', e => { if (e.target === $('userModalBackdrop')) closeUserModal(); });

$('addUserBtn').addEventListener('click', openAddUser);

$('userForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name     = $('uName').value.trim();
  const username = $('uUsername').value.trim();
  const password = $('uPassword').value;
  const role     = $('uRole').value;
  const active   = $('uActive').checked;

  if (!name || !username) { toast('Name and username are required', 'error'); return; }
  if (!editingUserId && !password) { toast('Password is required', 'error'); return; }
  if (password && password.length < 6) { toast('Password must be at least 6 characters', 'error'); return; }

  const entities = role === 'admin' ? [] :
    [...$('uEntitiesCheckboxes').querySelectorAll('input[type=checkbox]:checked')].map(c => c.value);

  const data = { name, username, role, entities, active };
  if (password) data.password = password;

  const btn = $('userFormSubmit'); btn.disabled = true;
  try {
    if (editingUserId) { await PUT(`/api/users/${editingUserId}`, data); toast('User updated', 'success'); }
    else               { await POST('/api/users', data);                 toast('User created', 'success'); }
    closeUserModal(); await loadUsers();
  } catch (err) { toast(err.message, 'error'); }
  finally { btn.disabled = false; btn.innerHTML = '<i data-lucide="save"></i> Save User'; lucide.createIcons(); }
});

/* ═══════════════════════════════════════════════════════
   DELETE CONFIRM
═══════════════════════════════════════════════════════ */
function confirmDelete(type, id, name) {
  deleteTarget = { type, id, name };
  $('deleteTitle').textContent = type === 'user' ? 'Delete User?' : type.startsWith('label') ? 'Remove Label?' : `Delete ${type.charAt(0).toUpperCase()+type.slice(1)}?`;
  $('deleteSub').textContent   = `"${name}" will be permanently removed.`;
  $('deleteBackdrop').classList.add('open');
  lucide.createIcons();
}

function closeDeleteModal() { $('deleteBackdrop').classList.remove('open'); deleteTarget = null; }
$('deleteCancelBtn').addEventListener('click', closeDeleteModal);
$('deleteBackdrop').addEventListener('click', e => { if (e.target === $('deleteBackdrop')) closeDeleteModal(); });

$('deleteConfirmBtn').addEventListener('click', async () => {
  if (!deleteTarget) return;
  const { type, id, name } = deleteTarget;
  try {
    if (type === 'asset')     { await DELETE(`/api/assets/${id}`);      toast('Asset deleted','error');     await loadAssets(); await loadDashboard(); }
    if (type === 'accessory') { await DELETE(`/api/accessories/${id}`); toast('Accessory deleted','error'); await loadAccessories(); await loadDashboard(); }
    if (type === 'user')      { await DELETE(`/api/users/${id}`);       toast('User deleted','error');      await loadUsers(); }
    if (type.startsWith('label-')) {
      const slug = type.replace('label-', '');
      const updated = await DELETE(`/api/labels/${slug}/${encodeURIComponent(name)}`);
      if (slug === 'entities')        { allEntities   = await GET('/api/labels/entities');        renderLabelList('entitiesList',   allEntities,   slug, 'entity'); }
      if (slug === 'asset-types')     { allAssetTypes = await GET('/api/labels/asset-types');     renderLabelList('assetTypesList', allAssetTypes, slug, 'asset type'); }
      if (slug === 'accessory-types') { allAccTypes   = await GET('/api/labels/accessory-types'); renderLabelList('accTypesList',   allAccTypes,   slug, 'accessory type'); }
      await loadDropdownData();
      toast('Removed', 'info');
    }
    closeDeleteModal();
  } catch (err) { toast(err.message, 'error'); }
});

/* ═══════════════════════════════════════════════════════
   EXCEL IMPORT
═══════════════════════════════════════════════════════ */
let importRows = [];

$('importExcelBtn').addEventListener('click', () => $('excelFileInput').click());

$('excelFileInput').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';  // reset so same file can be re-selected

  const reader = new FileReader();
  reader.onload = evt => {
    try {
      const wb   = XLSX.read(evt.target.result, { type: 'array' });
      const ws   = wb.Sheets[wb.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json(ws, { defval: '' });

      if (!data.length) { toast('No data found in file', 'error'); return; }

      importRows = data;
      showImportPreview(data);
    } catch (err) {
      toast('Failed to read file: ' + err.message, 'error');
    }
  };
  reader.readAsArrayBuffer(file);
});

function showImportPreview(rows) {
  const COLS = ['Entity/Department','Emp. Code','Username','Designation','Asset Type','Asset Tag','Status','Remarks','Previous Users'];
  const MAP  = {
    'Entity/Department': r => r.entity || r.Entity || r['Entity/Department'] || '',
    'Emp. Code':         r => r.emp_code || r['Emp. Code'] || r.EmpCode || '',
    'Username':          r => r.username    || r.Username    || '',
    'Designation':       r => r.designation || r.Designation || '',
    'Asset Type':        r => r.asset_type  || r['Asset Type'] || r.AssetType || '',
    'Asset Tag':         r => r.asset_tag   || r['Asset Tag']  || r.AssetTag  || '',
    'Status':            r => r.status      || r.Status        || 'Stock',
    'Remarks':           r => r.remarks     || r.Remarks       || '',
    'Previous Users':    r => r.previous_users || r['Previous Users'] || r.PreviousUsers || ''
  };

  // Validate rows
  const valid   = rows.filter(r => MAP['Entity/Department'](r) && MAP['Username'](r) && MAP['Designation'](r) && MAP['Asset Type'](r));
  const invalid = rows.length - valid.length;

  $('importModalSub').textContent = `${rows.length} rows found in file`;
  $('importInfo').innerHTML = `
    <div style="display:flex;gap:12px;flex-wrap:wrap;">
      <span style="background:#D1FAE5;color:#065F46;padding:4px 12px;border-radius:20px;font-size:.8rem;font-weight:600;">✓ ${valid.length} valid rows</span>
      ${invalid ? `<span style="background:#FEE2E2;color:#991B1B;padding:4px 12px;border-radius:20px;font-size:.8rem;font-weight:600;">✗ ${invalid} rows missing required fields (will be skipped)</span>` : ''}
    </div>`;

  // Preview table (all rows, max 100)
  $('importPreviewHead').innerHTML = `<tr>${COLS.map(c=>`<th>${c}</th>`).join('')}</tr>`;
  const preview = rows.slice(0, 100);
  $('importPreviewBody').innerHTML = preview.map(r => {
    const missing = !MAP['Entity/Department'](r) || !MAP['Username'](r) || !MAP['Designation'](r) || !MAP['Asset Type'](r);
    return `<tr style="${missing ? 'background:#FFF7F7;' : ''}">
      ${COLS.map(c => `<td style="padding:8px 12px;border-bottom:1px solid var(--border);">${esc(String(MAP[c](r)))}</td>`).join('')}
    </tr>`;
  }).join('');

  if (rows.length > 100) {
    $('importErrors').innerHTML = `<p style="color:var(--text-muted);font-size:.8rem;">Showing first 100 of ${rows.length} rows in preview. All rows will be imported.</p>`;
  } else {
    $('importErrors').innerHTML = '';
  }

  $('importConfirmBtn').innerHTML = `<i data-lucide="check"></i> Import ${valid.length} Records`;
  $('importModalBackdrop').classList.add('open');
  lucide.createIcons();
}

function closeImportModal() { $('importModalBackdrop').classList.remove('open'); importRows = []; }
$('importModalClose').addEventListener('click',  closeImportModal);
$('importCancelBtn').addEventListener('click',   closeImportModal);
$('importModalBackdrop').addEventListener('click', e => { if (e.target === $('importModalBackdrop')) closeImportModal(); });

$('importConfirmBtn').addEventListener('click', async () => {
  if (!importRows.length) return;
  const btn = $('importConfirmBtn');
  btn.disabled = true;
  btn.innerHTML = '<i data-lucide="loader"></i> Importing…';
  lucide.createIcons();
  try {
    const result = await POST('/api/assets/bulk', { records: importRows });
    closeImportModal();
    toast(`Imported ${result.inserted} records${result.errors.length ? `, ${result.errors.length} skipped` : ''}`, result.errors.length ? 'info' : 'success');
    await loadAssets();
    await loadDashboard();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i data-lucide="check"></i> Import All';
    lucide.createIcons();
  }
});

/* ── Export ── */
$('exportAssetsBtn').addEventListener('click', () => exportToExcel(allAssets, 'assets'));

async function downloadHandover(id) {
  try {
    const res = await fetch(`/api/assets/${id}`);
    if (!res.ok) { const e = await res.json(); toast(e.error || 'Failed', 'error'); return; }
    const a = await res.json();

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const W = 210, M = 14;

    const brand  = [75,  41, 130];   // Neuberg purple  #4B2982
    const gold   = [200, 146, 10];   // Neuberg gold    #C8920A
    const dark   = [15,  23,  42];
    const muted  = [100, 116, 139];
    const light  = [248, 245, 252];

    // ── Header ───────────────────────────────────────────────
    // Full-width purple band
    doc.setFillColor(...brand);
    doc.rect(0, 0, W, 30, 'F');

    // Logo — small, fitted on the left inside dark pill
    try {
      const img = new Image(); img.src = '/neuberg_logo.png';
      await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; });
      doc.setFillColor(60, 58, 72);
      doc.roundedRect(M, 5, 44, 20, 2, 2, 'F');
      doc.addImage(img, 'PNG', M + 1, 6, 42, 18);
    } catch (_) {}


    // Gold accent line under header
    doc.setDrawColor(...gold);
    doc.setLineWidth(0.8);
    doc.line(0, 30, W, 30);

    // "ASSET HANDOVER FORM" title band
    doc.setFillColor(245, 240, 255);
    doc.rect(0, 30.8, W, 8, 'F');
    doc.setTextColor(...brand);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('ASSET HANDOVER FORM', W/2, 36.2, { align: 'center' });

    // ── Employee Details ─────────────────────────────────────
    let y = 44;
    doc.setFillColor(...light);
    doc.roundedRect(M, y, W - M*2, 34, 2, 2, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.4);
    doc.roundedRect(M, y, W - M*2, 34, 2, 2, 'S');

    // Section label
    doc.setFillColor(...brand);
    doc.roundedRect(M, y, 42, 6, 1, 1, 'F');
    doc.setTextColor(255,255,255);
    doc.setFont('helvetica','bold');
    doc.setFontSize(7);
    doc.text('EMPLOYEE DETAILS', M + 3, y + 4.2);

    const today = new Date();
    const dateStr = `${String(today.getDate()).padStart(2,'0')}/${String(today.getMonth()+1).padStart(2,'0')}/${today.getFullYear()}`;

    const L = M + 5, R = W/2 + 5;
    const lw = 32, rw = 30;  // label widths

    function detailRow(lbl1, val1, lbl2, val2, ry) {
      doc.setFont('helvetica','bold'); doc.setFontSize(7.5); doc.setTextColor(...muted);
      doc.text(lbl1 + ' :', L, ry);
      doc.setFont('helvetica','normal'); doc.setTextColor(...dark);
      doc.text(val1 || '—', L + lw, ry);
      if (lbl2) {
        doc.setFont('helvetica','bold'); doc.setTextColor(...muted);
        doc.text(lbl2 + ' :', R, ry);
        doc.setFont('helvetica','normal'); doc.setTextColor(...dark);
        doc.text(val2 || '—', R + rw, ry);
      }
    }

    detailRow('Employee Name', a.username,    'Designation',    a.designation, y + 13);
    detailRow('Employee Code', a.emp_code,    'Handover Date',  dateStr,       y + 21);
    detailRow('Entity / Dept', a.entity,      '',               '',            y + 29);

    // ── Intro line ───────────────────────────────────────────
    y += 40;
    doc.setFont('helvetica','italic'); doc.setFontSize(8); doc.setTextColor(...muted);
    doc.text('Please find the assets handed over to you to support you in carrying out your assignment in the most proficient manner.', M, y);

    // ── Asset Table ──────────────────────────────────────────
    y += 5;
    doc.autoTable({
      startY: y,
      head: [['S.No', 'Asset Details', 'Asset Code / Tag', 'Qty', 'Serial Number', 'Remarks']],
      body: [
        ['1', a.asset_type || '', a.asset_tag || '', '1', a.asset_tag || '', a.remarks || ''],
        ['2', '', '', '', '', ''],
        ['3', '', '', '', '', ''],
      ],
      theme: 'grid',
      headStyles: {
        fillColor: brand, textColor: [255,255,255],
        fontSize: 8, fontStyle: 'bold', halign: 'center', cellPadding: 3
      },
      bodyStyles: { fontSize: 8, textColor: dark, cellPadding: 3 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 14 },
        2: { cellWidth: 40 },
        3: { halign: 'center', cellWidth: 12 },
        4: { cellWidth: 38 },
      },
      margin: { left: M, right: M },
    });

    y = doc.lastAutoTable.finalY + 8;

    // ── Acknowledgement ──────────────────────────────────────
    doc.setFillColor(255, 248, 248);
    doc.setDrawColor(...brand);
    doc.setLineWidth(0.4);
    doc.roundedRect(M, y, W - M*2, 36, 2, 2, 'FD');

    doc.setFillColor(...brand);
    doc.roundedRect(M, y, 78, 6, 1, 1, 'F');
    doc.setTextColor(255,255,255);
    doc.setFont('helvetica','bold'); doc.setFontSize(7);
    doc.text('ACKNOWLEDGEMENT AND DECLARATION BY EMPLOYEE', M + 3, y + 4.2);

    doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.setTextColor(...muted);
    const ack = 'I, Ms/Mr. ........................................................ hereby acknowledge that I have received the above mentioned assets in good condition. I understand that these assets belong to the company and are under my possession for carrying out my office work. I hereby assure that I will take care of the assets to the best possible extent and understand that if any damage or loss occurs, the company reserves the right to repair or replace the assets and the cost will be deducted from my salary or on final settlement.';
    doc.text(doc.splitTextToSize(ack, W - M*2 - 8), M + 4, y + 12);

    y += 42;

    // ── Signature Section ────────────────────────────────────
    const sigs = ['HR Department', 'Finance Department', 'IT Department', 'Approved By'];
    const bw   = (W - M*2) / 4;
    sigs.forEach((lbl, i) => {
      const bx = M + i * bw;
      doc.setDrawColor(226, 232, 240); doc.setLineWidth(0.3);
      doc.setFillColor(248, 250, 252);
      doc.rect(bx, y, bw, 22, 'FD');
      doc.setFont('helvetica','bold'); doc.setFontSize(7); doc.setTextColor(...muted);
      doc.text(lbl, bx + bw/2, y + 18, { align: 'center' });
    });

    y += 28;
    doc.setDrawColor(...brand); doc.setLineWidth(0.6);
    doc.line(W/2 + 5, y, W - M, y);
    doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.setTextColor(...muted);
    doc.text('Employee Signature', W - M, y + 4, { align: 'right' });

    // ── Footer ───────────────────────────────────────────────
    doc.setDrawColor(...gold);
    doc.setLineWidth(0.8);
    doc.line(0, 284, W, 284);
    doc.setFillColor(...brand);
    doc.rect(0, 284.8, W, 12.2, 'F');
    doc.setTextColor(...gold);
    doc.setFont('helvetica','bold'); doc.setFontSize(7.5);
    doc.text('NEUBERG DIAGNOSTICS', W/2, 290, { align: 'center' });
    doc.setTextColor(220, 210, 240);
    doc.setFont('helvetica','normal'); doc.setFontSize(6.5);
    doc.text('India  •  South Africa  •  UAE  •  USA', W/2, 294, { align: 'center' });

    const fname = `Handover_${(a.username||'asset').replace(/\s+/g,'_')}_${a.asset_tag||a.id}.pdf`;
    doc.save(fname);
    toast('Handover form downloaded', 'success');
  } catch (err) { toast('PDF generation failed: ' + err.message, 'error'); }
}
$('exportAccBtn').addEventListener('click',    () => exportToExcel(allAccessories, 'accessories'));

function exportToExcel(data, type) {
  if (!data.length) { toast('No data to export', 'error'); return; }

  const isAsset = type === 'assets';
  const rows = data.map(r => {
    const row = { 'Entity/Department': r.entity || '' };
    if (isAsset) row['Emp. Code'] = r.emp_code || '';
    row['Username']    = r.username    || '';
    row['Designation'] = r.designation || '';
    row[isAsset ? 'Asset Type' : 'Item Type'] = isAsset ? (r.asset_type || '') : (r.item_type || '');
    row[isAsset ? 'Asset Tag'  : 'Item Tag']  = isAsset ? (r.asset_tag  || '') : (r.item_tag  || '');
    row['Status']   = r.status || '';
    row['Remarks']  = r.remarks || '';
    if (isAsset) row['Previous Users'] = (r.previous_users || []).join(', ');
    row['Created At'] = r.created_at || '';
    row['Updated At'] = r.updated_at || '';
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = isAsset
    ? [22, 12, 15, 20, 15, 15, 12, 22, 25, 18, 18].map(w => ({ wch: w }))
    : [22, 15, 20, 15, 15, 12, 22, 18, 18].map(w => ({ wch: w }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, isAsset ? 'Assets' : 'Accessories');
  const date = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `AssetHub_${isAsset ? 'Assets' : 'Accessories'}_${date}.xlsx`);
  toast(`Exported ${data.length} records`, 'success');
}

/* Template download */
$('downloadTemplateBtn').addEventListener('click', () => {
  const ws = XLSX.utils.aoa_to_sheet([
    ['Entity/Department','Emp. Code','Username','Designation','Asset Type','Asset Tag','Status','Remarks','Previous Users'],
    ['IT Department','EMP-001','john.doe','Software Engineer','Laptop','LT-2024-001','Assigned','',''],
    ['Finance Dept','EMP-002','jane.smith','Accountant','Desktop','DT-2024-002','Stock','','old.user1, old.user2']
  ]);
  ws['!cols'] = [20,12,15,20,15,15,12,20,25].map(w => ({ wch: w }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Assets');
  XLSX.writeFile(wb, 'AssetHub_Import_Template.xlsx');
});

/* ═══════════════════════════════════════════════════════
   TOAST
═══════════════════════════════════════════════════════ */
function toast(msg, type = 'success') {
  const icons = { success:'check-circle', error:'x-circle', info:'info' };
  const stack = $('toastStack');
  const el = document.createElement('div');
  el.className = `toast t-${type === 'error' ? 'error' : type === 'info' ? 'info' : 'success'}`;
  el.innerHTML = `<i data-lucide="${icons[type]||'check-circle'}"></i> ${esc(msg)}`;
  stack.appendChild(el);
  lucide.createIcons({ nodes: [el] });
  setTimeout(() => el.remove(), 3500);
}

/* ═══════════════════════════════════════════════════════
   KEYBOARD SHORTCUTS
═══════════════════════════════════════════════════════ */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeAssetModal(); closeAccModal(); closeDeleteModal();
    closeUserModal(); closeLabelModal();
  }
});

/* ═══════════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════════ */
(async function init() {
  await checkAuth();
  lucide.createIcons();
  await loadDropdownData();
  await loadDashboard();
})();
