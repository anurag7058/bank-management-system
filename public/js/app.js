/* ═══════════════════════════════════════════════════
   PREMIUM NATIONAL BANK — Frontend Application
   ═══════════════════════════════════════════════════ */

const API = '';
let token = localStorage.getItem('pnb_token');
let currentUser = JSON.parse(localStorage.getItem('pnb_user') || 'null');
let allClients = [], allAccounts = [], allTransactions = [];

// ─── INIT ─────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  if (token && currentUser) {
    showApp();
  }
  updateDate();
  setInterval(updateDate, 60000);
});

function updateDate() {
  const el = document.getElementById('topbar-date');
  if (el) el.textContent = new Date().toLocaleDateString('en-IN', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
}

// ─── AUTH ─────────────────────────────────────────
async function handleLogin() {
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  const err = document.getElementById('login-error');

  if (!email || !password) { showError(err, 'Please fill all fields'); return; }

  try {
    const res = await fetch(`${API}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) { showError(err, data.error || 'Login failed'); return; }

    token = data.token;
    currentUser = data.user;
    localStorage.setItem('pnb_token', token);
    localStorage.setItem('pnb_user', JSON.stringify(currentUser));
    showApp();
  } catch (e) {
    showError(err, 'Connection error. Is the server running?');
  }
}

document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && document.getElementById('login-page').classList.contains('active')) {
    handleLogin();
  }
});

function showApp() {
  document.getElementById('login-page').classList.remove('active');
  document.getElementById('login-page').classList.add('hidden');
  document.getElementById('app-page').classList.remove('hidden');
  document.getElementById('app-page').classList.add('active');

  document.getElementById('sidebar-user-name').textContent = currentUser?.name || 'User';
  document.getElementById('sidebar-user-role').textContent = currentUser?.role || 'Staff';
  document.getElementById('user-avatar').textContent = (currentUser?.name || 'U')[0].toUpperCase();

  showPage('dashboard');
}

function handleLogout() {
  token = null; currentUser = null;
  localStorage.removeItem('pnb_token');
  localStorage.removeItem('pnb_user');
  document.getElementById('app-page').classList.add('hidden');
  document.getElementById('app-page').classList.remove('active');
  document.getElementById('login-page').classList.add('active');
  document.getElementById('login-page').classList.remove('hidden');
  toast('Logged out successfully', 'info');
}

function togglePassword() {
  const inp = document.getElementById('login-password');
  inp.type = inp.type === 'password' ? 'text' : 'password';
}

// ─── NAVIGATION ───────────────────────────────────
const pageTitles = {
  dashboard: 'Dashboard', clients: 'Client Management',
  accounts: 'Account Management', transactions: 'Transactions',
  loans: 'Loan Management', kyc: 'KYC Verification', cibil: 'CIBIL Score Check'
};

function showPage(page) {
  document.querySelectorAll('.content-page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const pageEl = document.getElementById(`page-${page}`);
  if (pageEl) pageEl.classList.add('active');

  const navEl = document.querySelector(`[data-page="${page}"]`);
  if (navEl) navEl.classList.add('active');

  document.getElementById('page-title').textContent = pageTitles[page] || page;
  document.getElementById('breadcrumb').textContent = `Home / ${pageTitles[page] || page}`;

  // Load page data
  if (page === 'dashboard') loadDashboard();
  if (page === 'clients') loadClients();
  if (page === 'accounts') loadAccounts();
  if (page === 'transactions') loadTransactionPage();
  if (page === 'loans') loadLoanPage();
  if (page === 'kyc') loadKYCPage();
  if (page === 'cibil') loadCIBILPage();
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('collapsed');
}

// ─── API HELPERS ──────────────────────────────────
async function apiFetch(url, options = {}) {
  const res = await fetch(`${API}${url}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...(options.headers || {})
    }
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'API error');
  return data;
}

// ─── DASHBOARD ────────────────────────────────────
async function loadDashboard() {
  try {
    const stats = await apiFetch('/api/dashboard/stats');
    document.getElementById('stat-clients').textContent = stats.totalClients;
    document.getElementById('stat-accounts').textContent = stats.totalAccounts;
    document.getElementById('stat-balance').textContent = formatCurrency(stats.totalBalance);
    document.getElementById('stat-loans').textContent = stats.activeLoans;
    document.getElementById('stat-transactions').textContent = stats.totalTransactions;
    document.getElementById('stat-kyc').textContent = stats.pendingKYC;
    document.getElementById('fo-deposits').textContent = formatCurrency(stats.totalDeposits);
    document.getElementById('fo-withdrawals').textContent = formatCurrency(stats.totalWithdrawals);
    document.getElementById('fo-pending-loans').textContent = stats.pendingLoans;

    const notif = stats.pendingKYC + stats.pendingLoans;
    document.getElementById('notif-badge').textContent = notif;

    // Recent transactions
    const txns = await apiFetch('/api/transactions');
    const recent = txns.slice(0, 8);
    const rtEl = document.getElementById('recent-transactions');
    if (recent.length === 0) {
      rtEl.innerHTML = '<div class="empty-state">No transactions yet</div>';
    } else {
      rtEl.innerHTML = `<div class="recent-txn-list">${recent.map(t => `
        <div class="recent-txn-item">
          <div class="rtxn-left">
            <div class="rtxn-dot ${t.type}"></div>
            <div>
              <div class="rtxn-desc">${t.description}</div>
              <div class="rtxn-date">${t.client?.name || 'Unknown'} • ${formatDate(t.createdAt)}</div>
            </div>
          </div>
          <div class="rtxn-amount ${t.type === 'credit' ? 'txn-credit' : 'txn-debit'}">
            ${t.type === 'credit' ? '+' : '-'}${formatCurrency(t.amount)}
          </div>
        </div>
      `).join('')}</div>`;
    }
  } catch (e) { console.error(e); }
}

// ─── CLIENTS ──────────────────────────────────────
async function loadClients() {
  try {
    allClients = await apiFetch('/api/clients');
    renderClients(allClients);
  } catch (e) { toast(e.message, 'error'); }
}

function renderClients(clients) {
  const tbody = document.getElementById('clients-tbody');
  if (!clients.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No clients found</td></tr>'; return;
  }
  tbody.innerHTML = clients.map(c => `
    <tr>
      <td>
        <div style="font-weight:500">${c.name}</div>
        <div style="font-size:11px;color:var(--text-secondary)">${c.email} · ${c.phone}</div>
      </td>
      <td>${c.phone}</td>
      <td>${c.accounts?.length || 0} account(s)</td>
      <td><span class="status-badge ${c.kycVerified ? 'badge-verified' : 'badge-pending'}">${c.kycVerified ? 'Verified' : 'Pending'}</span></td>
      <td><span class="font-mono">${c.cibilScore || '—'}</span></td>
      <td><span class="status-badge badge-${c.status}">${c.status}</span></td>
      <td style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn-sm btn-view" onclick="viewClient('${c.id}')">View</button>
        <button class="btn-sm btn-approve" onclick="editClient('${c.id}')">Edit</button>
        ${c.status === 'active' ? `<button class="btn-sm btn-reject" onclick="removeClient('${c.id}')">Remove</button>` : ''}
      </td>
    </tr>
  `).join('');
}

function filterClients() {
  const q = document.getElementById('client-search').value.toLowerCase();
  const filtered = allClients.filter(c =>
    c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || c.phone.includes(q)
  );
  renderClients(filtered);
}

function openAddClientModal() {
  openModal('Add New Client', `
    <div class="form-row">
      <div class="form-group"><label>Full Name</label><input id="m-name" class="form-input" placeholder="John Doe"/></div>
      <div class="form-group"><label>Email</label><input id="m-email" type="email" class="form-input" placeholder="john@email.com"/></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label>Phone</label><input id="m-phone" class="form-input" placeholder="+91 9876543210"/></div>
      <div class="form-group"><label>Date of Birth</label><input id="m-dob" type="date" class="form-input"/></div>
    </div>
    <div class="form-group"><label>Address</label><input id="m-address" class="form-input" placeholder="Full address"/></div>
    <div class="form-row">
      <div class="form-group"><label>Aadhar Number</label><input id="m-aadhar" class="form-input" placeholder="1234 5678 9012" maxlength="14"/></div>
      <div class="form-group"><label>PAN Number</label><input id="m-pan" class="form-input" placeholder="ABCDE1234F" maxlength="10"/></div>
    </div>
    <button class="btn-primary btn-full" onclick="submitAddClient()">Add Client</button>
  `);
}

async function submitAddClient() {
  const data = {
    name: document.getElementById('m-name').value,
    email: document.getElementById('m-email').value,
    phone: document.getElementById('m-phone').value,
    dob: document.getElementById('m-dob').value,
    address: document.getElementById('m-address').value,
    aadhar: document.getElementById('m-aadhar').value,
    pan: document.getElementById('m-pan').value
  };
  if (!data.name || !data.email || !data.phone) { toast('Fill required fields', 'error'); return; }
  try {
    await apiFetch('/api/clients', { method: 'POST', body: JSON.stringify(data) });
    toast('Client added successfully!', 'success');
    closeModal(); loadClients();
  } catch (e) { toast(e.message, 'error'); }
}

async function viewClient(id) {
  try {
    const c = await apiFetch(`/api/clients/${id}`);
    openModal(`Client: ${c.name}`, `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">
        <div><div class="form-group"><label>Name</label><div style="font-size:15px;font-weight:500">${c.name}</div></div></div>
        <div><div class="form-group"><label>Email</label><div>${c.email}</div></div></div>
        <div><div class="form-group"><label>Phone</label><div>${c.phone}</div></div></div>
        <div><div class="form-group"><label>Date of Birth</label><div>${c.dob || '—'}</div></div></div>
        <div><div class="form-group"><label>Aadhar</label><div class="font-mono">${c.aadhar || '—'}</div></div></div>
        <div><div class="form-group"><label>PAN</label><div class="font-mono">${c.pan || '—'}</div></div></div>
      </div>
      <div style="display:flex;gap:12px;margin-bottom:20px">
        <div style="flex:1;background:var(--gold-dim);border:1px solid var(--border);border-radius:8px;padding:16px;text-align:center">
          <div style="font-size:11px;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.1em;margin-bottom:6px">CIBIL Score</div>
          <div style="font-family:var(--font-display);font-size:2rem;color:var(--gold)">${c.cibilScore}</div>
        </div>
        <div style="flex:1;background:var(--bg-input);border:1px solid var(--border-subtle);border-radius:8px;padding:16px;text-align:center">
          <div style="font-size:11px;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.1em;margin-bottom:6px">Accounts</div>
          <div style="font-family:var(--font-display);font-size:2rem">${c.accounts?.length || 0}</div>
        </div>
        <div style="flex:1;background:var(--bg-input);border:1px solid var(--border-subtle);border-radius:8px;padding:16px;text-align:center">
          <div style="font-size:11px;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.1em;margin-bottom:6px">Loans</div>
          <div style="font-family:var(--font-display);font-size:2rem">${c.loans?.length || 0}</div>
        </div>
      </div>
      <div class="form-group"><label>Accounts</label>
        ${c.accounts?.length ? c.accounts.map(a => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px;background:var(--bg-input);border-radius:6px;margin-bottom:6px">
            <span class="account-num">${a.accountNumber}</span>
            <span style="font-size:12px;text-transform:capitalize;color:var(--text-secondary)">${a.type}</span>
            <span class="font-mono text-gold">${formatCurrency(a.balance)}</span>
            <span class="status-badge badge-${a.status}">${a.status}</span>
          </div>`).join('') : '<div style="color:var(--text-secondary);font-size:13px">No accounts</div>'}
      </div>
    `);
  } catch (e) { toast(e.message, 'error'); }
}

async function editClient(id) {
  const c = allClients.find(x => x.id === id);
  if (!c) return;
  openModal('Edit Client', `
    <div class="form-row">
      <div class="form-group"><label>Full Name</label><input id="e-name" class="form-input" value="${c.name}"/></div>
      <div class="form-group"><label>Phone</label><input id="e-phone" class="form-input" value="${c.phone}"/></div>
    </div>
    <div class="form-group"><label>Address</label><input id="e-address" class="form-input" value="${c.address || ''}"/></div>
    <button class="btn-primary btn-full" onclick="submitEditClient('${id}')">Save Changes</button>
  `);
}

async function submitEditClient(id) {
  try {
    await apiFetch(`/api/clients/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: document.getElementById('e-name').value,
        phone: document.getElementById('e-phone').value,
        address: document.getElementById('e-address').value
      })
    });
    toast('Client updated!', 'success');
    closeModal(); loadClients();
  } catch (e) { toast(e.message, 'error'); }
}

async function removeClient(id) {
  if (!confirm('Remove this client? Their accounts will be closed.')) return;
  try {
    await apiFetch(`/api/clients/${id}`, { method: 'DELETE' });
    toast('Client removed', 'info');
    loadClients();
  } catch (e) { toast(e.message, 'error'); }
}

// ─── ACCOUNTS ─────────────────────────────────────
async function loadAccounts() {
  try {
    allAccounts = await apiFetch('/api/accounts');
    renderAccounts(allAccounts);
  } catch (e) { toast(e.message, 'error'); }
}

function renderAccounts(accounts) {
  const tbody = document.getElementById('accounts-tbody');
  if (!accounts.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No accounts found</td></tr>'; return;
  }
  tbody.innerHTML = accounts.map(a => `
    <tr>
      <td><span class="account-num">${a.accountNumber}</span></td>
      <td>${a.client?.name || 'Unknown'}<div style="font-size:11px;color:var(--text-secondary)">${a.client?.email || ''}</div></td>
      <td style="text-transform:capitalize">${a.type}</td>
      <td class="font-mono text-gold">${formatCurrency(a.balance)}</td>
      <td><span class="status-badge badge-${a.status}">${a.status}</span></td>
      <td><button class="btn-sm btn-view" onclick="viewAccountTxns('${a.id}','${a.accountNumber}')">Transactions</button></td>
    </tr>
  `).join('');
}

function filterAccounts() {
  const q = document.getElementById('account-search').value.toLowerCase();
  const filtered = allAccounts.filter(a =>
    a.accountNumber.toLowerCase().includes(q) ||
    (a.client?.name || '').toLowerCase().includes(q)
  );
  renderAccounts(filtered);
}

function openAddAccountModal() {
  openModal('Open New Account', `
    <div class="form-group">
      <label>Client</label>
      <select id="na-client" class="form-input">
        <option value="">-- Select Client --</option>
        ${allClients.filter(c => c.status === 'active').map(c => `<option value="${c.id}">${c.name} (${c.email})</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label>Account Type</label>
      <select id="na-type" class="form-input">
        <option value="savings">Savings Account</option>
        <option value="current">Current Account</option>
        <option value="fixed deposit">Fixed Deposit</option>
      </select>
    </div>
    <button class="btn-primary btn-full" onclick="submitAddAccount()">Open Account</button>
  `);
}

async function submitAddAccount() {
  const clientId = document.getElementById('na-client').value;
  const type = document.getElementById('na-type').value;
  if (!clientId) { toast('Select a client', 'error'); return; }
  try {
    await apiFetch('/api/accounts', { method: 'POST', body: JSON.stringify({ clientId, type }) });
    toast('Account opened!', 'success');
    closeModal(); loadAccounts();
  } catch (e) { toast(e.message, 'error'); }
}

async function viewAccountTxns(accountId, accNum) {
  try {
    const txns = await apiFetch(`/api/transactions/account/${accountId}`);
    openModal(`Transactions: ${accNum}`, `
      <table class="data-table" style="font-size:12px">
        <thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>Balance After</th><th>Description</th></tr></thead>
        <tbody>
          ${txns.length ? txns.map(t => `
            <tr>
              <td>${formatDate(t.createdAt)}</td>
              <td><span class="status-badge ${t.type === 'credit' ? 'badge-approved' : 'badge-rejected'}">${t.type}</span></td>
              <td class="${t.type === 'credit' ? 'txn-credit' : 'txn-debit'}">${t.type === 'credit' ? '+' : '-'}${formatCurrency(t.amount)}</td>
              <td class="font-mono">${formatCurrency(t.balanceAfter)}</td>
              <td>${t.description}</td>
            </tr>`).join('') : '<tr><td colspan="5" class="empty-state">No transactions</td></tr>'}
        </tbody>
      </table>
    `);
  } catch (e) { toast(e.message, 'error'); }
}

// ─── TRANSACTIONS ─────────────────────────────────
async function loadTransactionPage() {
  try {
    allAccounts = await apiFetch('/api/accounts');
    const activeAccounts = allAccounts.filter(a => a.status === 'active');

    const populateSelect = (id) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      sel.innerHTML = '<option value="">-- Select Account --</option>' +
        activeAccounts.map(a => `<option value="${a.id}">${a.accountNumber} — ${a.client?.name || ''} (${formatCurrency(a.balance)})</option>`).join('');
    };
    populateSelect('dep-account');
    populateSelect('wd-account');
    populateSelect('tr-from');

    const filterSel = document.getElementById('txn-filter-account');
    if (filterSel) {
      filterSel.innerHTML = '<option value="">All Accounts</option>' +
        activeAccounts.map(a => `<option value="${a.id}">${a.accountNumber}</option>`).join('');
    }
    loadAllTransactions();
  } catch (e) { toast(e.message, 'error'); }
}

async function loadAllTransactions() {
  try {
    const txns = await apiFetch('/api/transactions');
    const filter = document.getElementById('txn-filter-account')?.value;
    const filtered = filter ? txns.filter(t => t.accountId === filter) : txns;
    const tbody = document.getElementById('txn-tbody');
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No transactions</td></tr>'; return;
    }
    tbody.innerHTML = filtered.map(t => `
      <tr>
        <td style="font-size:11px;color:var(--text-secondary)">${formatDate(t.createdAt)}</td>
        <td><span class="account-num" style="font-size:11px">${t.account?.accountNumber || '—'}</span></td>
        <td style="font-size:12px">${t.client?.name || '—'}</td>
        <td><span class="status-badge ${t.type === 'credit' ? 'badge-approved' : 'badge-rejected'}">${t.type}</span></td>
        <td class="${t.type === 'credit' ? 'txn-credit' : 'txn-debit'}">${t.type === 'credit' ? '+' : '-'}${formatCurrency(t.amount)}</td>
        <td class="font-mono" style="font-size:12px">${formatCurrency(t.balanceAfter)}</td>
        <td style="font-size:12px;color:var(--text-secondary)">${t.description}</td>
      </tr>
    `).join('');
  } catch (e) { toast(e.message, 'error'); }
}

function switchTab(tab) {
  document.querySelectorAll('#page-transactions .tab-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  document.querySelectorAll('#page-transactions .tab-content').forEach(tc => {
    tc.classList.toggle('active', tc.id === `tab-${tab}`);
  });
}

async function doDeposit() {
  const accountId = document.getElementById('dep-account').value;
  const amount = document.getElementById('dep-amount').value;
  const description = document.getElementById('dep-desc').value;
  if (!accountId || !amount || amount <= 0) { toast('Fill all fields correctly', 'error'); return; }
  try {
    const res = await apiFetch('/api/transactions/deposit', {
      method: 'POST', body: JSON.stringify({ accountId, amount, description })
    });
    toast(`Deposited ${formatCurrency(amount)} successfully!`, 'success');
    document.getElementById('dep-amount').value = '';
    document.getElementById('dep-desc').value = '';
    loadTransactionPage();
  } catch (e) { toast(e.message, 'error'); }
}

async function doWithdraw() {
  const accountId = document.getElementById('wd-account').value;
  const amount = document.getElementById('wd-amount').value;
  const description = document.getElementById('wd-desc').value;
  if (!accountId || !amount || amount <= 0) { toast('Fill all fields correctly', 'error'); return; }
  try {
    await apiFetch('/api/transactions/withdraw', {
      method: 'POST', body: JSON.stringify({ accountId, amount, description })
    });
    toast(`Withdrawn ${formatCurrency(amount)} successfully!`, 'success');
    document.getElementById('wd-amount').value = '';
    loadTransactionPage();
  } catch (e) { toast(e.message, 'error'); }
}

async function doTransfer() {
  const fromAccountId = document.getElementById('tr-from').value;
  const toAccountNumber = document.getElementById('tr-to').value;
  const amount = document.getElementById('tr-amount').value;
  const description = document.getElementById('tr-desc').value;
  if (!fromAccountId || !toAccountNumber || !amount) { toast('Fill all fields', 'error'); return; }
  try {
    await apiFetch('/api/transactions/transfer', {
      method: 'POST', body: JSON.stringify({ fromAccountId, toAccountNumber, amount, description })
    });
    toast('Transfer successful!', 'success');
    document.getElementById('tr-to').value = '';
    document.getElementById('tr-amount').value = '';
    loadTransactionPage();
  } catch (e) { toast(e.message, 'error'); }
}

// ─── LOANS ────────────────────────────────────────
async function loadLoanPage() {
  try {
    allClients = await apiFetch('/api/clients');
    const sel = document.getElementById('loan-client');
    if (sel) {
      sel.innerHTML = '<option value="">-- Select Client --</option>' +
        allClients.filter(c => c.status === 'active').map(c => `<option value="${c.id}">${c.name} (CIBIL: ${c.cibilScore})</option>`).join('');
    }
  } catch (e) { }
}

function switchLoanTab(tab) {
  document.querySelectorAll('#page-loans .tab-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  document.querySelectorAll('#page-loans .tab-content').forEach(tc => {
    tc.classList.toggle('active', tc.id === `tab-${tab}`);
  });
}

function calcEMI() {
  const p = parseFloat(document.getElementById('loan-amount').value);
  const r = parseFloat(document.getElementById('loan-rate').value) / 100 / 12;
  const n = parseInt(document.getElementById('loan-tenure').value);
  const preview = document.getElementById('emi-preview');
  if (!p || !r || !n) { preview.style.display = 'none'; return; }
  const emi = p * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);
  const total = emi * n;
  preview.style.display = 'flex';
  document.getElementById('emi-val').textContent = formatCurrency(emi);
  document.getElementById('emi-total').textContent = formatCurrency(total);
  document.getElementById('emi-interest').textContent = formatCurrency(total - p);
}

async function applyLoan() {
  const clientId = document.getElementById('loan-client').value;
  const type = document.getElementById('loan-type').value;
  const amount = document.getElementById('loan-amount').value;
  const interestRate = document.getElementById('loan-rate').value;
  const tenureMonths = document.getElementById('loan-tenure').value;
  const purpose = document.getElementById('loan-purpose').value;
  if (!clientId || !amount || !interestRate || !tenureMonths) { toast('Fill all fields', 'error'); return; }
  try {
    const res = await apiFetch('/api/loans', {
      method: 'POST',
      body: JSON.stringify({ clientId, type, amount, interestRate, tenureMonths, purpose })
    });
    toast(`Loan application submitted! CIBIL: ${res.cibilScore}`, 'success');
    document.getElementById('loan-amount').value = '';
    document.getElementById('loan-purpose').value = '';
    document.getElementById('emi-preview').style.display = 'none';
  } catch (e) { toast(e.message, 'error'); }
}

async function loadLoans() {
  try {
    const loans = await apiFetch('/api/loans');
    const tbody = document.getElementById('loans-tbody');
    if (!loans.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="empty-state">No loans</td></tr>'; return;
    }
    tbody.innerHTML = loans.map(l => `
      <tr>
        <td>${l.client?.name || '—'}</td>
        <td style="text-transform:capitalize">${l.type}</td>
        <td class="font-mono">${formatCurrency(l.amount)}</td>
        <td class="font-mono">${formatCurrency(l.emi)}/mo</td>
        <td>${l.interestRate}%</td>
        <td>${l.tenureMonths} mo</td>
        <td><span class="status-badge badge-${l.status}">${l.status}</span></td>
        <td style="display:flex;gap:4px;flex-wrap:wrap">
          ${l.status === 'pending' ? `
            <button class="btn-sm btn-approve" onclick="approveLoan('${l.id}')">Approve</button>
            <button class="btn-sm btn-reject" onclick="rejectLoan('${l.id}')">Reject</button>
          ` : ''}
          ${l.status === 'approved' ? `<button class="btn-sm btn-repay" onclick="repayLoan('${l.id}')">Mark Repaid</button>` : ''}
        </td>
      </tr>
    `).join('');
  } catch (e) { toast(e.message, 'error'); }
}

async function approveLoan(id) {
  try {
    await apiFetch(`/api/loans/${id}/approve`, { method: 'PUT' });
    toast('Loan approved and disbursed!', 'success'); loadLoans();
  } catch (e) { toast(e.message, 'error'); }
}
async function rejectLoan(id) {
  try {
    await apiFetch(`/api/loans/${id}/reject`, { method: 'PUT' });
    toast('Loan rejected', 'info'); loadLoans();
  } catch (e) { toast(e.message, 'error'); }
}
async function repayLoan(id) {
  try {
    await apiFetch(`/api/loans/${id}/repay`, { method: 'PUT' });
    toast('Loan marked as repaid!', 'success'); loadLoans();
  } catch (e) { toast(e.message, 'error'); }
}

// ─── KYC ──────────────────────────────────────────
async function loadKYCPage() {
  try {
    allClients = await apiFetch('/api/clients');
    const sel = document.getElementById('kyc-client');
    if (sel) {
      sel.innerHTML = '<option value="">-- Select Client --</option>' +
        allClients.filter(c => c.status === 'active').map(c =>
          `<option value="${c.id}">${c.name} (KYC: ${c.kycVerified ? 'Verified' : 'Pending'})</option>`
        ).join('');
    }
  } catch (e) { }
}

function switchKYCTab(tab) {
  document.querySelectorAll('#page-kyc .tab-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  document.querySelectorAll('#page-kyc .tab-content').forEach(tc => {
    tc.classList.toggle('active', tc.id === `tab-${tab}`);
  });
}

async function submitKYC() {
  const data = {
    clientId: document.getElementById('kyc-client').value,
    dob: document.getElementById('kyc-dob').value,
    aadharNumber: document.getElementById('kyc-aadhar').value,
    panNumber: document.getElementById('kyc-pan').value,
    address: document.getElementById('kyc-address').value,
    incomeSource: document.getElementById('kyc-income-source').value,
    annualIncome: document.getElementById('kyc-income').value
  };
  if (!data.clientId || !data.aadharNumber || !data.panNumber) { toast('Fill required fields', 'error'); return; }
  try {
    await apiFetch('/api/kyc', { method: 'POST', body: JSON.stringify(data) });
    toast('KYC submitted for verification!', 'success');
    document.getElementById('kyc-aadhar').value = '';
    document.getElementById('kyc-pan').value = '';
  } catch (e) { toast(e.message, 'error'); }
}

async function loadKYCList() {
  try {
    const kycs = await apiFetch('/api/kyc');
    const tbody = document.getElementById('kyc-tbody');
    if (!kycs.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No KYC records</td></tr>'; return;
    }
    tbody.innerHTML = kycs.map(k => `
      <tr>
        <td>${k.client?.name || '—'}</td>
        <td class="font-mono" style="font-size:12px">${k.aadharNumber}</td>
        <td class="font-mono" style="font-size:12px">${k.panNumber}</td>
        <td>${formatCurrency(k.annualIncome)}/yr</td>
        <td><span class="status-badge badge-${k.status}">${k.status}</span></td>
        <td style="display:flex;gap:4px">
          ${k.status === 'pending' ? `
            <button class="btn-sm btn-verify" onclick="verifyKYC('${k.id}')">Verify</button>
            <button class="btn-sm btn-reject" onclick="rejectKYC('${k.id}')">Reject</button>
          ` : `<span style="color:var(--text-secondary);font-size:12px">${k.status === 'verified' ? '✓ Verified' : '✗ Rejected'}</span>`}
        </td>
      </tr>
    `).join('');
  } catch (e) { toast(e.message, 'error'); }
}

async function verifyKYC(id) {
  try {
    await apiFetch(`/api/kyc/${id}/verify`, { method: 'PUT' });
    toast('KYC Verified!', 'success'); loadKYCList();
  } catch (e) { toast(e.message, 'error'); }
}
async function rejectKYC(id) {
  try {
    await apiFetch(`/api/kyc/${id}/reject`, { method: 'PUT' });
    toast('KYC Rejected', 'info'); loadKYCList();
  } catch (e) { toast(e.message, 'error'); }
}

// ─── CIBIL ────────────────────────────────────────
async function loadCIBILPage() {
  try {
    allClients = await apiFetch('/api/clients');
    const sel = document.getElementById('cibil-client');
    if (sel) {
      sel.innerHTML = '<option value="">-- Select Client --</option>' +
        allClients.filter(c => c.status === 'active').map(c => `<option value="${c.id}">${c.name}</option>`).join('');
    }
  } catch (e) { }
}

async function checkCIBIL() {
  const clientId = document.getElementById('cibil-client').value;
  if (!clientId) { toast('Select a client', 'error'); return; }
  try {
    const data = await apiFetch(`/api/cibil/${clientId}`);
    const result = document.getElementById('cibil-result');
    result.classList.remove('hidden');

    document.getElementById('cibil-num').textContent = data.score;
    document.getElementById('cibil-client-name').textContent = data.name;
    document.getElementById('cibil-rating').textContent = `${data.rating} Credit`;
    document.getElementById('cibil-loans').textContent = data.loans;
    document.getElementById('cibil-txns').textContent = data.transactions;
    document.getElementById('cibil-kyc').textContent = data.kycVerified ? '✓ Verified' : '✗ Pending';

    // Animate score ring
    const circle = document.getElementById('cibil-circle');
    const circumference = 2 * Math.PI * 80;
    const pct = (data.score - 300) / (900 - 300);
    const offset = circumference * (1 - pct);

    // Color based on score
    let color = data.score >= 750 ? '#c9a84c' : data.score >= 650 ? '#2da866' : data.score >= 550 ? '#c98a2c' : '#c94040';
    circle.style.stroke = color;
    document.getElementById('cibil-num').style.color = color;

    setTimeout(() => { circle.style.strokeDashoffset = offset; }, 100);
  } catch (e) { toast(e.message, 'error'); }
}

// ─── MODAL ────────────────────────────────────────
function openModal(title, bodyHTML) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHTML;
  document.getElementById('modal-overlay').classList.remove('hidden');
}
function closeModal() {
  document.getElementById('modal-overlay').classList.add('hidden');
}

// ─── TOAST ────────────────────────────────────────
function toast(message, type = 'info') {
  const icons = { success: '✓', error: '✗', info: '◈' };
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="toast-icon">${icons[type] || '◈'}</span><span>${message}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.classList.add('toast-out');
    setTimeout(() => el.remove(), 300);
  }, 3500);
}

// ─── HELPERS ──────────────────────────────────────
function formatCurrency(n) {
  const num = parseFloat(n) || 0;
  return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(d) {
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function showError(el, msg) {
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 4000);
}
