# 🏦 Premium National Bank — Management System

A full-stack bank management system with Node.js + Express backend and a premium dark-gold frontend.

## Features
- 🔐 **Authentication** — JWT-based login system
- 👤 **Client Management** — Add, view, edit, remove clients
- 🏦 **Account Management** — Savings, current, fixed deposit accounts
- 💸 **Transactions** — Deposit, withdraw, transfer funds
- 💳 **Loan Management** — Apply, approve, reject, repay loans with EMI calculator
- 📋 **KYC Verification** — Submit and verify KYC documents
- 📊 **CIBIL Score Check** — Real-time credit score calculation
- 📈 **Dashboard** — Live stats and recent transactions

## Setup

```bash
# Install dependencies
npm install

# Start server
npm start
# OR for development with auto-reload:
npm run dev  # requires: npm install -g nodemon
```

## Access

Open: **http://localhost:3000**

Default login:
- Email: `admin@pnb.com`
- Password: `admin123`

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3 (CSS Variables), Vanilla JS |
| Backend | Node.js, Express.js |
| Storage | In-memory (no database required) |
| Auth | JWT + bcryptjs |

> **Note:** Data is stored in memory and resets on server restart.
> To add MongoDB persistence, connect mongoose and replace the `db` object operations with Mongoose model calls.

## CIBIL Score Factors
- Loan repayment history (+20 per repaid, -50 per default)
- Account age (+2 per month, max +60)
- Transaction activity (+2 per txn, max +40)
- KYC verification bonus (+30)
- Base score: 650 | Range: 300–900
