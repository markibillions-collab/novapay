import { useState, useEffect } from "react";
import { db } from "./firebase";

import {
  doc,
  setDoc,
  getDoc,
  collection,
  getDocs,
} from "firebase/firestore";

const BANK_NAME = "NovaPay";

const COLORS = {
  bg: "#0a0e1a",
  card: "#111827",
  cardBorder: "#1f2937",
  accent: "#00e5ff",
  accentDim: "#0891b2",
  green: "#10b981",
  red: "#ef4444",
  gold: "#f59e0b",
  text: "#f1f5f9",
  muted: "#64748b",
  surface: "#1e293b",
};

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2,
  }).format(amount);
}

function generateUserId() {
  return "user_" + Math.random().toString(36).substr(2, 8);
}

function generateTxId() {
  return "TX" + Date.now().toString(36).toUpperCase();
}

async function loadAllAccounts() {
  const snapshot = await getDocs(
    collection(db, "accounts")
  );

  const accounts = {};

  snapshot.forEach((docSnap) => {
    accounts[docSnap.id] = docSnap.data();
  });

  return accounts;
}

async function saveAccount(account) {
  await setDoc(
    doc(db, "accounts", account.id),
    account
  );
}

async function loadTransactions(userId) {
  const txDoc = await getDoc(
    doc(db, "transactions", userId)
  );

  if (txDoc.exists()) {
    return txDoc.data().txs || [];
  }

  return [];
}

async function saveTransactions(userId, txs) {
  await setDoc(
    doc(db, "transactions", userId),
    {
      txs: txs.slice(0, 50),
    }
  );
}

export default function NovaPay() {
  const [screen, setScreen] = useState("login"); // login | register | dashboard | send | transactions
  const [myAccount, setMyAccount] = useState(null);
  const [allAccounts, setAllAccounts] = useState({});
  const [transactions, setTransactions] = useState([]);
  const [loginUsername, setLoginUsername] = useState("");
  const [registerUsername, setRegisterUsername] = useState("");
  const [sendTo, setSendTo] = useState("");
  const [sendAmount, setSendAmount] = useState("");
  const [sendNote, setSendNote] = useState("");
  const [toast, setToast] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [investment, setInvestment] = useState("");
  const [cryptoAmount, setCryptoAmount] = useState("");
  const [vipLevel, setVipLevel] = useState("Bronze");
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const showToast = (msg, type = "info") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Poll for balance updates
  useEffect(() => {
    if (!myAccount) return;
    const interval = setInterval(async () => {
      try {
        const r = await window.storage.get("account:" + myAccount.id, true);
        if (r) {
          const updated = JSON.parse(r.value);
          if (updated.balance !== myAccount.balance) {
            setMyAccount(updated);
            const txs = await loadTransactions(myAccount.id);
            setTransactions(txs);
            showToast("💸 Your balance was updated!", "success");
          }
        }
      } catch {}
    }, 3000);
    return () => clearInterval(interval);
  }, [myAccount]);

  useEffect(() => {
    if (screen === "dashboard" && myAccount) {
      loadTransactions(myAccount.id).then(setTransactions);
      loadAllAccounts().then(setAllAccounts);
    }
  }, [screen, refreshKey]);

  const upgradeVIP = () => {
  if (!myAccount) return;

  if (myAccount.balance >= 10000000) {
    setVipLevel("Diamond");
  } else if (myAccount.balance >= 5000000) {
    setVipLevel("Gold");
  } else if (myAccount.balance >= 2000000) {
    setVipLevel("Silver");
  } else {
    setVipLevel("Bronze");
  }
};

  const handleRegister = async () => {
    const name = registerUsername.trim();
    if (!name || name.length < 3) return showToast("Username must be 3+ chars", "error");
    setLoading(true);
    const accounts = await loadAllAccounts();
    const exists = Object.values(accounts).find(
      (a) => a.username.toLowerCase() === name.toLowerCase()
    );
    if (exists) {
      setLoading(false);
      return showToast("Username already taken!", "error");
    }
    const newAcc = {
      id: generateUserId(),
      username: name,
      balance: 10000,
      createdAt: Date.now(),
    };
    await saveAccount(newAcc);
    const welcomeTx = {
      id: generateTxId(),
      type: "credit",
      amount: 10000,
      from: "NovaPay",
      to: newAcc.id,
      note: "Welcome bonus 🎉",
      timestamp: Date.now(),
    };
    await saveTransactions(newAcc.id, [welcomeTx]);
    setMyAccount(newAcc);
    setTransactions([welcomeTx]);
    setLoading(false);
    setScreen("dashboard");
    showToast("Account created! You got $10,000 to start 🎉", "success");
  };

  const handleLogin = async () => {
    const name = loginUsername.trim();
    if (!name) return showToast("Enter a username", "error");
    setLoading(true);
    const accounts = await loadAllAccounts();
    const found = Object.values(accounts).find(
      (a) => a.username.toLowerCase() === name.toLowerCase()
    );
    setLoading(false);
    if (!found) return showToast("Account not found. Register first!", "error");
    setMyAccount(found);
    const txs = await loadTransactions(found.id);
    setTransactions(txs);
    setAllAccounts(accounts);
    setScreen("dashboard");
    showToast("Welcome back, " + found.username + "! 👋", "success");
  };

  const handleSend = async () => {
    const toName = sendTo.trim();
    const amount = parseFloat(sendAmount);
    if (!toName) return showToast("Enter a recipient", "error");
    if (!amount || amount <= 0) return showToast("Enter a valid amount", "error");
    if (amount > myAccount.balance) return showToast("Insufficient funds!", "error");
    if (toName.toLowerCase() === myAccount.username.toLowerCase())
      return showToast("Can't send to yourself!", "error");

    setLoading(true);
    const accounts = await loadAllAccounts();
    const recipient = Object.values(accounts).find(
      (a) => a.username.toLowerCase() === toName.toLowerCase()
    );
    if (!recipient) {
      setLoading(false);
      return showToast("Recipient not found!", "error");
    }

    const txId = generateTxId();
    const now = Date.now();

    // Update sender
    const updatedSender = { ...myAccount, balance: myAccount.balance - amount };
    await saveAccount(updatedSender);
    const senderTx = {
      id: txId,
      type: "debit",
      amount,
      from: myAccount.id,
      fromName: myAccount.username,
      to: recipient.id,
      toName: recipient.username,
      note: sendNote || "",
      timestamp: now,
    };
    const senderTxs = await loadTransactions(myAccount.id);
    await saveTransactions(myAccount.id, [senderTx, ...senderTxs]);

    // Update recipient
    const updatedRecipient = { ...recipient, balance: recipient.balance + amount };
    await saveAccount(updatedRecipient);
    const recipientTx = {
      id: txId,
      type: "credit",
      amount,
      from: myAccount.id,
      fromName: myAccount.username,
      to: recipient.id,
      toName: recipient.username,
      note: sendNote || "",
      timestamp: now,
    };
    const recipientTxs = await loadTransactions(recipient.id);
    await saveTransactions(recipient.id, [recipientTx, ...recipientTxs]);

    setMyAccount(updatedSender);
    setTransactions([senderTx, ...senderTxs]);
    setSendTo("");
    setSendAmount("");
    setSendNote("");
    setLoading(false);
    setScreen("dashboard");
    setReceipt({
  recipient: recipient.username,
  amount,
  note: sendNote || "No note",
  txId,
  date: new Date(now).toLocaleString(),
});

showToast(`Sent ${formatCurrency(amount)} to ${recipient.username}! ✅`, "success");
  };

  const handleClaimReward = async () => {
  const reward = 50000;

  const updatedAccount = {
    ...myAccount,
    balance: myAccount.balance + reward,
  };

  await saveAccount(updatedAccount);

  const rewardTx = {
    id: generateTxId(),
    type: "credit",
    amount: reward,
    from: "NovaPay Rewards",
    to: myAccount.id,
    note: "Daily Reward 🎁",
    timestamp: Date.now(),
  };

  const txs = await loadTransactions(myAccount.id);

  await saveTransactions(myAccount.id, [rewardTx, ...txs]);

  setMyAccount(updatedAccount);
  setTransactions([rewardTx, ...txs]);

  showToast("Reward claimed successfully 🎉", "success");
};

const handleInvestment = async () => {
  const amount = parseFloat(investment);

  if (!amount || amount <= 0) {
    return showToast("Enter investment amount", "error");
  }

  if (amount > myAccount.balance) {
    return showToast("Insufficient balance", "error");
  }

  const profit = amount * 1.5;

  const updatedAccount = {
    ...myAccount,
    balance: myAccount.balance - amount + profit,
  };

  await saveAccount(updatedAccount);

  setMyAccount(updatedAccount);

  showToast(
    `Investment successful. Profit: ${formatCurrency(
      profit - amount
    )}`,
    "success"
  );

  setInvestment("");
};

const handleLoan = async () => {
  const loanAmount = 500000;

  const updatedAccount = {
    ...myAccount,
    balance: myAccount.balance + loanAmount,
  };

  await saveAccount(updatedAccount);

  setMyAccount(updatedAccount);

  showToast(
    `${formatCurrency(
      loanAmount
    )} loan approved 💳`,
    "success"
  );
};

const handleCryptoTrade = async () => {
  const amount = parseFloat(cryptoAmount);

  if (!amount || amount <= 0) {
    return showToast("Enter amount", "error");
  }

  if (amount > myAccount.balance) {
    return showToast("Insufficient funds", "error");
  }

  const randomMultiplier =
  Math.random() * 2 + 0.5;

const randomProfit =
  amount * randomMultiplier;

const updatedAccount = {
  ...myAccount,
  balance:
    myAccount.balance -
    amount +
    amount +
    randomProfit,
};

  await saveAccount(updatedAccount);

  setMyAccount(updatedAccount);

  showToast(
    `Crypto trade profit: ${formatCurrency(
      randomProfit
    )}`,
    "success"
  );

  setCryptoAmount("");
};

  const styles = {
    app: {
      minHeight: "100vh",
      background: COLORS.bg,
      color: COLORS.text,
      fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      padding: "0 16px 40px",
      position: "relative",
      overflow: "hidden",
    },
    glow: {
      position: "fixed",
      top: "-200px",
      left: "50%",
      transform: "translateX(-50%)",
      width: "600px",
      height: "400px",
      background: "radial-gradient(ellipse, rgba(0,229,255,0.08) 0%, transparent 70%)",
      pointerEvents: "none",
      zIndex: 0,
    },
    header: {
      width: "100%",
      maxWidth: "480px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      padding: "24px 0 16px",
      zIndex: 1,
    },
    logo: {
      fontSize: "22px",
      fontWeight: "800",
      letterSpacing: "-0.5px",
      color: COLORS.accent,
    },
    logoSub: { fontSize: "11px", color: COLORS.muted, letterSpacing: "2px", textTransform: "uppercase" },
    card: {
      background: COLORS.card,
      border: `1px solid ${COLORS.cardBorder}`,
      borderRadius: "20px",
      padding: "28px",
      width: "100%",
      maxWidth: "480px",
      zIndex: 1,
      boxShadow: "0 8px 32px rgba(0,0,0,0.4)",
    },
    balanceCard: {
      background: `linear-gradient(135deg, #0891b2 0%, #0e7490 50%, #164e63 100%)`,
      border: "none",
      borderRadius: "24px",
      padding: "32px",
      width: "100%",
      maxWidth: "480px",
      zIndex: 1,
      boxShadow: "0 16px 48px rgba(8,145,178,0.3)",
      marginBottom: "16px",
    },
    input: {
      background: COLORS.surface,
      border: `1px solid ${COLORS.cardBorder}`,
      borderRadius: "12px",
      padding: "14px 16px",
      color: COLORS.text,
      fontSize: "16px",
      width: "100%",
      outline: "none",
      boxSizing: "border-box",
      fontFamily: "inherit",
      transition: "border-color 0.2s",
    },
    btn: {
      background: COLORS.accent,
      color: "#000",
      border: "none",
      borderRadius: "12px",
      padding: "15px 24px",
      fontSize: "16px",
      fontWeight: "700",
      cursor: "pointer",
      width: "100%",
      transition: "opacity 0.2s, transform 0.1s",
      fontFamily: "inherit",
    },
    btnGhost: {
      background: "transparent",
      color: COLORS.accent,
      border: `1px solid ${COLORS.cardBorder}`,
      borderRadius: "12px",
      padding: "12px 24px",
      fontSize: "14px",
      fontWeight: "600",
      cursor: "pointer",
      transition: "all 0.2s",
      fontFamily: "inherit",
    },
    label: { fontSize: "13px", color: COLORS.muted, marginBottom: "8px", display: "block" },
    section: { marginBottom: "20px" },
    navBar: {
      display: "flex",
      gap: "8px",
      width: "100%",
      maxWidth: "480px",
      marginBottom: "20px",
      zIndex: 1,
    },
    navBtn: (active) => ({
      flex: 1,
      padding: "10px",
      borderRadius: "12px",
      border: "none",
      background: active ? COLORS.accent : COLORS.surface,
      color: active ? "#000" : COLORS.muted,
      fontWeight: "600",
      fontSize: "13px",
      cursor: "pointer",
      fontFamily: "inherit",
      transition: "all 0.2s",
    }),
    txRow: {
      display: "flex",
      alignItems: "center",
      gap: "14px",
      padding: "14px 0",
      borderBottom: `1px solid ${COLORS.cardBorder}`,
    },
    txIcon: (type) => ({
      width: "40px",
      height: "40px",
      borderRadius: "12px",
      background: type === "credit" ? "rgba(16,185,129,0.15)" : "rgba(239,68,68,0.15)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: "18px",
      flexShrink: 0,
    }),
  };

  const Toast = () =>
    toast ? (
      <div
        style={{
          position: "fixed",
          bottom: "32px",
          left: "50%",
          transform: "translateX(-50%)",
          background: toast.type === "error" ? COLORS.red : toast.type === "success" ? COLORS.green : COLORS.accentDim,
          color: "#fff",
          padding: "14px 24px",
          borderRadius: "50px",
          fontSize: "14px",
          fontWeight: "600",
          zIndex: 100,
          boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
          whiteSpace: "nowrap",
          maxWidth: "90vw",
          textAlign: "center",
        }}
      >
        {toast.msg}
      </div>
    ) : null;

  if (screen === "login" || screen === "register") {
    return (
      <div style={styles.app}>
        <div style={styles.glow} />
        <div style={styles.header}>
          <div>
            <div style={styles.logo}>{BANK_NAME}</div>
            <div style={styles.logoSub}>Virtual Bank</div>
          </div>
        </div>

        <div style={{ ...styles.card, marginTop: "20px" }}>
          <div style={{ textAlign: "center", marginBottom: "32px" }}>
            <div style={{ fontSize: "48px", marginBottom: "12px" }}>🏦</div>
            <h2 style={{ margin: 0, fontSize: "24px", fontWeight: "800" }}>
              {screen === "login" ? "Welcome Back" : "Create Account"}
            </h2>
            <p style={{ color: COLORS.muted, marginTop: "8px", fontSize: "14px" }}>
              {screen === "login"
                ? "Sign in with your username"
                : "Get $10,000 virtual money to start!"}
            </p>
          </div>

          {screen === "login" ? (
            <>
              <div style={styles.section}>
                <label style={styles.label}>Username</label>
                <input
                  style={styles.input}
                  placeholder="Enter your username"
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleLogin()}
                />
              </div>
              <button style={styles.btn} onClick={handleLogin} disabled={loading}>
                {loading ? "Signing in..." : "Sign In →"}
              </button>
              <div style={{ textAlign: "center", marginTop: "20px" }}>
                <span style={{ color: COLORS.muted, fontSize: "14px" }}>No account? </span>
                <button
                  style={{ background: "none", border: "none", color: COLORS.accent, cursor: "pointer", fontWeight: "600", fontSize: "14px" }}
                  onClick={() => setScreen("register")}
                >
                  Register
                </button>
              </div>
            </>
          ) : (
            <>
              <div style={styles.section}>
                <label style={styles.label}>Choose a Username</label>
                <input
                  style={styles.input}
                  placeholder="e.g. alex123"
                  value={registerUsername}
                  onChange={(e) => setRegisterUsername(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleRegister()}
                />
              </div>
              <div style={{
                background: "rgba(245,158,11,0.1)",
                border: "1px solid rgba(245,158,11,0.3)",
                borderRadius: "12px",
                padding: "12px 16px",
                fontSize: "13px",
                color: COLORS.gold,
                marginBottom: "20px",
              }}>
                💡 Share your username with others so they can send you money!
              </div>
              <button style={styles.btn} onClick={handleRegister} disabled={loading}>
                {loading ? "Creating..." : "Create Account 🎉"}
              </button>
              <div style={{ textAlign: "center", marginTop: "20px" }}>
                <span style={{ color: COLORS.muted, fontSize: "14px" }}>Have an account? </span>
                <button
                  style={{ background: "none", border: "none", color: COLORS.accent, cursor: "pointer", fontWeight: "600", fontSize: "14px" }}
                  onClick={() => setScreen("login")}
                >
                  Sign In
                </button>
              </div>
            </>
          )}
        </div>
        <Toast />
      </div>
    );
  }

  if (screen === "send") {
    return (
      <div style={styles.app}>
        <div style={styles.glow} />
        <div style={styles.header}>
          <button
            style={{ background: "none", border: "none", color: COLORS.accent, cursor: "pointer", fontSize: "14px", fontWeight: "600" }}
            onClick={() => setScreen("dashboard")}
          >
            ← Back
          </button>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: "13px", color: COLORS.muted }}>Balance</div>
            <div style={{ fontWeight: "700", color: COLORS.accent }}>{formatCurrency(myAccount.balance)}</div>
          </div>
        </div>

        <div style={{ ...styles.card, marginTop: "8px" }}>
          <h2 style={{ margin: "0 0 24px", fontSize: "22px", fontWeight: "800" }}>Send Money 💸</h2>
          
          <button
  style={{ ...styles.btn, width: "100%", marginTop: "12px" }}
  onClick={handleClaimReward}
>
  🎁 Claim Reward
</button>

          <div style={styles.section}>
            <label style={styles.label}>Recipient Username</label>
            <input
              style={styles.input}
              placeholder="Enter their username"
              value={sendTo}
              onChange={(e) => setSendTo(e.target.value)}
            />
          </div>

          <div style={styles.section}>
            <label style={styles.label}>Amount</label>
            <div style={{ position: "relative" }}>
              <span style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", color: COLORS.muted, fontSize: "18px" }}>$</span>
              <input
                style={{ ...styles.input, paddingLeft: "32px" }}
                placeholder="0.00"
                type="number"
                min="0.01"
                value={sendAmount}
                onChange={(e) => setSendAmount(e.target.value)}
              />
            </div>
          </div>

          <div style={styles.section}>
            <label style={styles.label}>Note (optional)</label>
            <input
              style={styles.input}
              placeholder="What's this for?"
              value={sendNote}
              onChange={(e) => setSendNote(e.target.value)}
            />
          </div>

          <button style={styles.btn} onClick={handleSend} disabled={loading}>
            {loading ? "Sending..." : `Send ${sendAmount ? formatCurrency(parseFloat(sendAmount) || 0) : "Money"}`}
          </button>
        </div>
        <Toast />
      </div>
    );
  }

  // Dashboard
  const recentTxs = transactions.slice(0, 5);

  return (
    <div style={styles.app}>
      <div style={styles.glow} />
      <div style={styles.header}>
        <div>
          <div style={styles.logo}>{BANK_NAME}</div>
          <div style={styles.logoSub}>Virtual Bank</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: "13px", color: COLORS.muted }}>@{myAccount.username}</div>
          </div>
          <button
            style={{ background: "none", border: `1px solid ${COLORS.cardBorder}`, color: COLORS.muted, cursor: "pointer", borderRadius: "8px", padding: "6px 12px", fontSize: "12px" }}
            onClick={() => { setMyAccount(null); setScreen("login"); setLoginUsername(""); }}
          >
            Sign out
          </button>
        </div>
      </div>

      {/* Balance card */}
      <div style={styles.balanceCard}>
        <div style={{ fontSize: "13px", opacity: 0.8, marginBottom: "8px", letterSpacing: "1px", textTransform: "uppercase" }}>Total Balance</div>
        <div style={{ fontSize: "42px", fontWeight: "800", letterSpacing: "-1px", marginBottom: "4px" }}>
          {formatCurrency(myAccount.balance)}
        </div>
        <div style={{ fontSize: "13px", opacity: 0.7 }}>Virtual USD • Not real money</div>
      </div>

      {/* Quick actions */}
      <div style={{ display: "flex", gap: "12px", width: "100%", maxWidth: "480px", marginBottom: "20px", zIndex: 1 }}>
        <button
          style={{ ...styles.btn, flex: 1, fontSize: "14px" }}
          onClick={() => setScreen("send")}
        >
          💸 Send Money
        </button>
        <button
          style={{ ...styles.btnGhost, flex: 1, fontSize: "14px" }}
          onClick={() => { setRefreshKey(k => k + 1); showToast("Refreshed!", "info"); }}
        >
          🔄 Refresh
        </button>
      </div>

      {/* Info box */}
      <div style={{
        background: "rgba(0,229,255,0.06)",
        border: "1px solid rgba(0,229,255,0.15)",
        borderRadius: "14px",
        padding: "14px 18px",
        width: "100%",
        maxWidth: "480px",
        marginBottom: "20px",
        zIndex: 1,
        fontSize: "13px",
        color: COLORS.muted,
      }}>
        🔑 Your username: <strong style={{ color: COLORS.accent }}>@{myAccount.username}</strong> — share it so others can send you money!
      </div>

<h3 style={{ marginBottom: "12px" }}>
  VIP Level: {vipLevel} 👑
</h3>

<input
  style={styles.input}
  placeholder="Investment Amount"
  type="number"
  value={investment}
  onChange={(e) =>
    setInvestment(e.target.value)
  }
/>

<button
  style={{
    ...styles.btn,
    padding: "10px 16px",
    fontSize: "14px",
    marginTop: "10px",
    marginBottom: "18px",
  }}
  onClick={handleInvestment}
>
  📈 Invest Money
</button>

<button
  style={{
    ...styles.btn,
    padding: "10px 16px",
    fontSize: "14px",
    marginBottom: "18px",
  }}
  onClick={handleLoan}
>
  💳 Take Loan
</button>

<input
  style={styles.input}
  placeholder="Crypto Trade Amount"
  type="number"
  value={cryptoAmount}
  onChange={(e) =>
    setCryptoAmount(e.target.value)
  }
/>

<button
  style={{
    ...styles.btn,
    padding: "10px 16px",
    fontSize: "14px",
    marginBottom: "24px",
  }}
  onClick={handleCryptoTrade}
>
  ₿ Trade Crypto
</button>

      {/* Transactions */}
      <div style={{ ...styles.card, zIndex: 1 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <h3 style={{ margin: 0, fontWeight: "700", fontSize: "16px" }}>Recent Transactions</h3>
          <span style={{ fontSize: "12px", color: COLORS.muted }}>{transactions.length} total</span>
        </div>

        {transactions.length === 0 ? (
          <div style={{ textAlign: "center", padding: "32px 0", color: COLORS.muted }}>
            <div style={{ fontSize: "32px", marginBottom: "8px" }}>📭</div>
            <div>No transactions yet</div>
          </div>
        ) : (
          transactions.slice(0, 10).map((tx) => (
            <div key={tx.id} style={styles.txRow}>
              <div style={styles.txIcon(tx.type)}>
                {tx.type === "credit" ? "⬇️" : "⬆️"}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: "600", fontSize: "14px" }}>
                  {tx.type === "credit"
                    ? `From ${tx.fromName || tx.from}`
                    : `To ${tx.toName || tx.to}`}
                </div>
                {tx.note ? (
                  <div style={{ fontSize: "12px", color: COLORS.muted, marginTop: "2px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {tx.note}
                  </div>
                ) : null}
                <div style={{ fontSize: "11px", color: COLORS.muted, marginTop: "2px" }}>
                  {new Date(tx.timestamp).toLocaleString()}
                </div>
              </div>
              <div style={{
                fontWeight: "700",
                fontSize: "15px",
                color: tx.type === "credit" ? COLORS.green : COLORS.red,
                flexShrink: 0,
              }}>
                {tx.type === "credit" ? "+" : "-"}{formatCurrency(tx.amount)}
              </div>
            </div>
          ))
        )}
      </div>
     
{receipt && (
  <div
    style={{
      position: "fixed",
      top: 0,
      left: 0,
      width: "100%",
      height: "100%",
      background: "rgba(0,0,0,0.7)",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      zIndex: 999,
      padding: "20px",
      boxSizing: "border-box",
    }}
  >
    <div
      style={{
        background: COLORS.card,
        borderRadius: "24px",
        padding: "28px",
        width: "100%",
        maxWidth: "420px",
        border: `1px solid ${COLORS.cardBorder}`,
        textAlign: "center",
      }}
    >
      <div style={{ fontSize: "50px", marginBottom: "12px" }}>
        ✅
      </div>

      <h2 style={{ marginBottom: "20px" }}>
        Transfer Successful
      </h2>

      <div style={{ marginBottom: "14px", color: COLORS.muted }}>
        Amount
      </div>

      <div
        style={{
          fontSize: "32px",
          fontWeight: "800",
          color: COLORS.green,
          marginBottom: "24px",
        }}
      >
        {formatCurrency(receipt.amount)}
      </div>

      <div style={{ textAlign: "left" }}>
        <p><strong>Recipient:</strong> @{receipt.recipient}</p>
        <p><strong>Note:</strong> {receipt.note}</p>
        <p><strong>Transaction ID:</strong> {receipt.txId}</p>
        <p><strong>Date:</strong> {receipt.date}</p>
      </div>

      <button
        style={{
          ...styles.btn,
          marginTop: "20px",
        }}
        onClick={() => setReceipt(null)}
      >
        Close
      </button>
    </div>
  </div>
)}
      <Toast />
    </div>
  );
}