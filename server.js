const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'PremiumNationalBank_SecretKey_2024';

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ─── IN-MEMORY DATABASE ────────────────────────────────────────────────────
const db = {
  users: [],       // bank staff / admins
  clients: [],     // bank customers
  accounts: [],    // bank accounts
  transactions: [], // all transactions
  loans: [],       // loan records
  kyc: []          // KYC records
};

// Seed admin user
(async () => {
  const hash = await bcrypt.hash('admin123', 10);
  db.users.push({
    id: uuidv4(),
    name: 'Super Admin',
    email: 'admin@pnb.com',
    password: hash,
    role: 'admin',
    createdAt: new Date()
  });
  console.log('✅ Admin seeded: admin@pnb.com / admin123');
})();

// ─── AUTH MIDDLEWARE ────────────────────────────────────────────────────────
function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

// ─── HELPERS ───────────────────────────────────────────────────────────────
function generateAccountNumber() {
  return 'PNB' + Date.now().toString().slice(-10);
}

function calculateCIBIL(client, loans, transactions) {
  let score = 650;
  const clientLoans = loans.filter(l => l.clientId === client.id);
  const clientTxns = transactions.filter(t => t.clientId === client.id);

  // Loan repayment history
  const repaid = clientLoans.filter(l => l.status === 'repaid').length;
  const defaulted = clientLoans.filter(l => l.status === 'defaulted').length;
  score += repaid * 20;
  score -= defaulted * 50;

  // Account age
  const ageMonths = Math.floor((Date.now() - new Date(client.createdAt)) / (1000 * 60 * 60 * 24 * 30));
  score += Math.min(ageMonths * 2, 60);

  // Transaction activity
  score += Math.min(clientTxns.length * 2, 40);

  // KYC verified bonus
  if (client.kycVerified) score += 30;

  return Math.min(Math.max(score, 300), 900);
}

// ─── AUTH ROUTES ───────────────────────────────────────────────────────────
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const user = db.users.find(u => u.email === email);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

  const token = jwt.sign({ id: user.id, email: user.email, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '8h' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.post('/api/auth/register', authMiddleware, async (req, res) => {
  const { name, email, password, role } = req.body;
  if (db.users.find(u => u.email === email)) return res.status(400).json({ error: 'Email already exists' });
  const hash = await bcrypt.hash(password, 10);
  const user = { id: uuidv4(), name, email, password: hash, role: role || 'staff', createdAt: new Date() };
  db.users.push(user);
  res.json({ message: 'Staff created', user: { id: user.id, name, email, role: user.role } });
});

// ─── CLIENT ROUTES ─────────────────────────────────────────────────────────
app.get('/api/clients', authMiddleware, (req, res) => {
  const clients = db.clients.map(c => ({
    ...c,
    accounts: db.accounts.filter(a => a.clientId === c.id),
    cibilScore: calculateCIBIL(c, db.loans, db.transactions)
  }));
  res.json(clients);
});

app.get('/api/clients/:id', authMiddleware, (req, res) => {
  const client = db.clients.find(c => c.id === req.params.id);
  if (!client) return res.status(404).json({ error: 'Client not found' });
  const accounts = db.accounts.filter(a => a.clientId === client.id);
  const loans = db.loans.filter(l => l.clientId === client.id);
  const transactions = db.transactions.filter(t => t.clientId === client.id);
  const kyc = db.kyc.find(k => k.clientId === client.id);
  const cibilScore = calculateCIBIL(client, db.loans, db.transactions);
  res.json({ ...client, accounts, loans, transactions, kyc, cibilScore });
});

app.post('/api/clients', authMiddleware, async (req, res) => {
  const { name, email, phone, dob, address, aadhar, pan } = req.body;
  if (db.clients.find(c => c.email === email)) return res.status(400).json({ error: 'Client email exists' });

  const client = {
    id: uuidv4(), name, email, phone, dob, address, aadhar, pan,
    kycVerified: false, status: 'active', createdAt: new Date()
  };
  db.clients.push(client);

  // Auto-create savings account
  const account = {
    id: uuidv4(),
    clientId: client.id,
    accountNumber: generateAccountNumber(),
    type: 'savings',
    balance: 0,
    status: 'active',
    createdAt: new Date()
  };
  db.accounts.push(account);

  res.json({ message: 'Client added', client, account });
});

app.put('/api/clients/:id', authMiddleware, (req, res) => {
  const idx = db.clients.findIndex(c => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  db.clients[idx] = { ...db.clients[idx], ...req.body, id: req.params.id };
  res.json({ message: 'Client updated', client: db.clients[idx] });
});

app.delete('/api/clients/:id', authMiddleware, (req, res) => {
  const idx = db.clients.findIndex(c => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  db.clients[idx].status = 'closed';
  db.accounts.filter(a => a.clientId === req.params.id).forEach(a => a.status = 'closed');
  res.json({ message: 'Client removed' });
});

// ─── ACCOUNT ROUTES ────────────────────────────────────────────────────────
app.get('/api/accounts', authMiddleware, (req, res) => {
  const accounts = db.accounts.map(a => ({
    ...a,
    client: db.clients.find(c => c.id === a.clientId)
  }));
  res.json(accounts);
});

app.post('/api/accounts', authMiddleware, (req, res) => {
  const { clientId, type } = req.body;
  const client = db.clients.find(c => c.id === clientId);
  if (!client) return res.status(404).json({ error: 'Client not found' });
  const account = {
    id: uuidv4(), clientId, accountNumber: generateAccountNumber(),
    type, balance: 0, status: 'active', createdAt: new Date()
  };
  db.accounts.push(account);
  res.json({ message: 'Account created', account });
});

// ─── TRANSACTION ROUTES ────────────────────────────────────────────────────
app.get('/api/transactions', authMiddleware, (req, res) => {
  const txns = db.transactions.map(t => ({
    ...t,
    account: db.accounts.find(a => a.id === t.accountId),
    client: db.clients.find(c => c.id === t.clientId)
  })).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(txns);
});

app.get('/api/transactions/account/:accountId', authMiddleware, (req, res) => {
  const txns = db.transactions.filter(t => t.accountId === req.params.accountId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(txns);
});

app.post('/api/transactions/deposit', authMiddleware, (req, res) => {
  const { accountId, amount, description } = req.body;
  const account = db.accounts.find(a => a.id === accountId);
  if (!account) return res.status(404).json({ error: 'Account not found' });
  if (account.status !== 'active') return res.status(400).json({ error: 'Account not active' });

  account.balance += parseFloat(amount);
  const txn = {
    id: uuidv4(), accountId, clientId: account.clientId,
    type: 'credit', amount: parseFloat(amount),
    balanceAfter: account.balance,
    description: description || 'Cash Deposit',
    createdAt: new Date()
  };
  db.transactions.push(txn);
  res.json({ message: 'Deposit successful', transaction: txn, balance: account.balance });
});

app.post('/api/transactions/withdraw', authMiddleware, (req, res) => {
  const { accountId, amount, description } = req.body;
  const account = db.accounts.find(a => a.id === accountId);
  if (!account) return res.status(404).json({ error: 'Account not found' });
  if (account.status !== 'active') return res.status(400).json({ error: 'Account not active' });
  if (account.balance < parseFloat(amount)) return res.status(400).json({ error: 'Insufficient balance' });

  account.balance -= parseFloat(amount);
  const txn = {
    id: uuidv4(), accountId, clientId: account.clientId,
    type: 'debit', amount: parseFloat(amount),
    balanceAfter: account.balance,
    description: description || 'Cash Withdrawal',
    createdAt: new Date()
  };
  db.transactions.push(txn);
  res.json({ message: 'Withdrawal successful', transaction: txn, balance: account.balance });
});

app.post('/api/transactions/transfer', authMiddleware, (req, res) => {
  const { fromAccountId, toAccountNumber, amount, description } = req.body;
  const fromAccount = db.accounts.find(a => a.id === fromAccountId);
  const toAccount = db.accounts.find(a => a.accountNumber === toAccountNumber);

  if (!fromAccount || !toAccount) return res.status(404).json({ error: 'Account not found' });
  if (fromAccount.balance < parseFloat(amount)) return res.status(400).json({ error: 'Insufficient balance' });

  fromAccount.balance -= parseFloat(amount);
  toAccount.balance += parseFloat(amount);

  const debitTxn = {
    id: uuidv4(), accountId: fromAccountId, clientId: fromAccount.clientId,
    type: 'debit', amount: parseFloat(amount), balanceAfter: fromAccount.balance,
    description: `Transfer to ${toAccountNumber}`, createdAt: new Date()
  };
  const creditTxn = {
    id: uuidv4(), accountId: toAccount.id, clientId: toAccount.clientId,
    type: 'credit', amount: parseFloat(amount), balanceAfter: toAccount.balance,
    description: `Transfer from ${fromAccount.accountNumber}`, createdAt: new Date()
  };
  db.transactions.push(debitTxn, creditTxn);
  res.json({ message: 'Transfer successful' });
});

// ─── LOAN ROUTES ───────────────────────────────────────────────────────────
app.get('/api/loans', authMiddleware, (req, res) => {
  const loans = db.loans.map(l => ({
    ...l,
    client: db.clients.find(c => c.id === l.clientId)
  }));
  res.json(loans);
});

app.post('/api/loans', authMiddleware, (req, res) => {
  const { clientId, amount, type, interestRate, tenureMonths, purpose } = req.body;
  const client = db.clients.find(c => c.id === clientId);
  if (!client) return res.status(404).json({ error: 'Client not found' });

  const cibil = calculateCIBIL(client, db.loans, db.transactions);
  if (cibil < 500) return res.status(400).json({ error: `CIBIL score ${cibil} too low (min 500)` });

  const principal = parseFloat(amount);
  const rate = parseFloat(interestRate) / 100 / 12;
  const tenure = parseInt(tenureMonths);
  const emi = principal * rate * Math.pow(1 + rate, tenure) / (Math.pow(1 + rate, tenure) - 1);

  const loan = {
    id: uuidv4(), clientId, amount: principal, type,
    interestRate: parseFloat(interestRate), tenureMonths: tenure,
    emi: Math.round(emi * 100) / 100,
    totalPayable: Math.round(emi * tenure * 100) / 100,
    purpose, status: 'pending',
    disbursedAt: null, createdAt: new Date()
  };
  db.loans.push(loan);
  res.json({ message: 'Loan application submitted', loan, cibilScore: cibil });
});

app.put('/api/loans/:id/approve', authMiddleware, (req, res) => {
  const loan = db.loans.find(l => l.id === req.params.id);
  if (!loan) return res.status(404).json({ error: 'Loan not found' });

  loan.status = 'approved';
  loan.disbursedAt = new Date();

  // Credit loan amount to client's first active account
  const account = db.accounts.find(a => a.clientId === loan.clientId && a.status === 'active');
  if (account) {
    account.balance += loan.amount;
    db.transactions.push({
      id: uuidv4(), accountId: account.id, clientId: loan.clientId,
      type: 'credit', amount: loan.amount, balanceAfter: account.balance,
      description: `Loan Disbursement - ${loan.type}`, createdAt: new Date()
    });
  }
  res.json({ message: 'Loan approved and disbursed', loan });
});

app.put('/api/loans/:id/reject', authMiddleware, (req, res) => {
  const loan = db.loans.find(l => l.id === req.params.id);
  if (!loan) return res.status(404).json({ error: 'Loan not found' });
  loan.status = 'rejected';
  res.json({ message: 'Loan rejected', loan });
});

app.put('/api/loans/:id/repay', authMiddleware, (req, res) => {
  const loan = db.loans.find(l => l.id === req.params.id);
  if (!loan) return res.status(404).json({ error: 'Loan not found' });
  loan.status = 'repaid';
  res.json({ message: 'Loan marked as repaid', loan });
});

// ─── KYC ROUTES ────────────────────────────────────────────────────────────
app.get('/api/kyc', authMiddleware, (req, res) => {
  const kycs = db.kyc.map(k => ({
    ...k, client: db.clients.find(c => c.id === k.clientId)
  }));
  res.json(kycs);
});

app.post('/api/kyc', authMiddleware, (req, res) => {
  const { clientId, aadharNumber, panNumber, dob, address, incomeSource, annualIncome } = req.body;
  const client = db.clients.find(c => c.id === clientId);
  if (!client) return res.status(404).json({ error: 'Client not found' });

  const existing = db.kyc.find(k => k.clientId === clientId);
  if (existing) {
    Object.assign(existing, { aadharNumber, panNumber, dob, address, incomeSource, annualIncome, status: 'pending', updatedAt: new Date() });
    return res.json({ message: 'KYC updated', kyc: existing });
  }

  const kyc = {
    id: uuidv4(), clientId, aadharNumber, panNumber, dob,
    address, incomeSource, annualIncome,
    status: 'pending', createdAt: new Date()
  };
  db.kyc.push(kyc);
  res.json({ message: 'KYC submitted', kyc });
});

app.put('/api/kyc/:id/verify', authMiddleware, (req, res) => {
  const kyc = db.kyc.find(k => k.id === req.params.id);
  if (!kyc) return res.status(404).json({ error: 'KYC not found' });
  kyc.status = 'verified';
  kyc.verifiedAt = new Date();
  const client = db.clients.find(c => c.id === kyc.clientId);
  if (client) client.kycVerified = true;
  res.json({ message: 'KYC verified', kyc });
});

app.put('/api/kyc/:id/reject', authMiddleware, (req, res) => {
  const kyc = db.kyc.find(k => k.id === req.params.id);
  if (!kyc) return res.status(404).json({ error: 'KYC not found' });
  kyc.status = 'rejected';
  res.json({ message: 'KYC rejected', kyc });
});

// ─── CIBIL ROUTE ───────────────────────────────────────────────────────────
app.get('/api/cibil/:clientId', authMiddleware, (req, res) => {
  const client = db.clients.find(c => c.id === req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Client not found' });
  const score = calculateCIBIL(client, db.loans, db.transactions);
  const loans = db.loans.filter(l => l.clientId === client.id);
  const txns = db.transactions.filter(t => t.clientId === client.id);
  let rating = score >= 750 ? 'Excellent' : score >= 650 ? 'Good' : score >= 550 ? 'Fair' : 'Poor';
  res.json({ clientId: client.id, name: client.name, score, rating, loans: loans.length, transactions: txns.length, kycVerified: client.kycVerified });
});

// ─── DASHBOARD STATS ───────────────────────────────────────────────────────
app.get('/api/dashboard/stats', authMiddleware, (req, res) => {
  const totalDeposits = db.transactions.filter(t => t.type === 'credit').reduce((s, t) => s + t.amount, 0);
  const totalWithdrawals = db.transactions.filter(t => t.type === 'debit').reduce((s, t) => s + t.amount, 0);
  const totalBalance = db.accounts.reduce((s, a) => s + a.balance, 0);
  const activeLoans = db.loans.filter(l => l.status === 'approved').length;
  const pendingKYC = db.kyc.filter(k => k.status === 'pending').length;

  res.json({
    totalClients: db.clients.filter(c => c.status === 'active').length,
    totalAccounts: db.accounts.filter(a => a.status === 'active').length,
    totalBalance, totalDeposits, totalWithdrawals,
    totalTransactions: db.transactions.length,
    activeLoans, pendingKYC,
    pendingLoans: db.loans.filter(l => l.status === 'pending').length
  });
});

// ─── SERVE FRONTEND ────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🏦 Premium National Bank running on http://localhost:${PORT}`);
});
