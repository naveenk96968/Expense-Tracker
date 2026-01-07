/* =========================
   All Expense Tracker (Custom Categories)
   - localStorage persistence
   - Add/Edit/Delete income & expense
   - Custom categories add/delete
   - Filters + category totals
   - CSV export
   - Dark/Light theme
========================= */

const KEY_DATA = "AET_DATA_V3";
const KEY_CATEGORIES = "AET_CATEGORIES_V3";
const KEY_THEME = "AET_THEME";

const DEFAULT_CATEGORIES = ["Food", "Travel", "Shopping", "Bills", "Others"];

let categories = [];
let transactions = []; // {id,type,amount,category,date,description}
let baseIncome = 0;

let editingId = null;
let currentType = "expense";
let currentCategory = "Food";

// Filters
let filterCategory = "All";
let filterDateFrom = "";
let filterDateTo = "";
let filterAmountMin = "";
let filterAmountMax = "";

// Helpers
const formatCurrency = (n) => "₹" + Number(n || 0).toFixed(2);
const todayISO = () => new Date().toISOString().slice(0, 10);
const monthKey = (d) => d.slice(0, 7);

// DOM
const themeToggle = document.getElementById("themeToggle");

const baseIncomeInput = document.getElementById("baseIncome");
const amountInput = document.getElementById("amountInput");
const dateInput = document.getElementById("dateInput");
const descInput = document.getElementById("descInput");

const expenseTypeBtn = document.getElementById("expenseTypeBtn");
const incomeTypeBtn = document.getElementById("incomeTypeBtn");
const typeHelpText = document.getElementById("typeHelpText");

const categoryChips = document.getElementById("categoryChips");
const newCategoryInput = document.getElementById("newCategoryInput");
const addCategoryBtn = document.getElementById("addCategoryBtn");

const saveBtn = document.getElementById("saveBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const formTitle = document.getElementById("formTitle");

const filterCategoryChips = document.getElementById("filterCategoryChips");
const filterDateFromInput = document.getElementById("filterDateFrom");
const filterDateToInput = document.getElementById("filterDateTo");
const filterAmountMinInput = document.getElementById("filterAmountMin");
const filterAmountMaxInput = document.getElementById("filterAmountMax");

const categoryTotalsList = document.getElementById("categoryTotalsList");
const txTableBody = document.getElementById("txTableBody");

const totalIncomeSpan = document.getElementById("totalIncome");
const totalExpenseSpan = document.getElementById("totalExpense");
const balanceAmountSpan = document.getElementById("balanceAmount");

const todayExpenseSpan = document.getElementById("todayExpense");
const thisMonthExpenseSpan = document.getElementById("thisMonthExpense");
const prevMonthExpenseSpan = document.getElementById("prevMonthExpense");

const exportCsvBtn = document.getElementById("exportCsvBtn");
const resetBtn = document.getElementById("resetBtn");

// Tabs
const tabButtons = document.querySelectorAll(".tab");
const tabPanels = document.querySelectorAll(".tab-panel");

/* ---------- Storage ---------- */
function loadJSON(key, fallback) {
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
}
function saveJSON(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

function loadAll() {
  const storedCats = loadJSON(KEY_CATEGORIES, null);
  categories = Array.isArray(storedCats) && storedCats.length ? storedCats : [...DEFAULT_CATEGORIES];
  saveJSON(KEY_CATEGORIES, categories); // ensure exists

  const data = loadJSON(KEY_DATA, { baseIncome: 0, transactions: [] });
  baseIncome = Number(data.baseIncome || 0);
  transactions = Array.isArray(data.transactions) ? data.transactions : [];

  // if currentCategory missing, set first
  currentCategory = categories[0] || "General";
}

function saveAll() {
  saveJSON(KEY_CATEGORIES, categories);
  saveJSON(KEY_DATA, { baseIncome, transactions });
}

/* ---------- Theme ---------- */
function initTheme() {
  const stored = localStorage.getItem(KEY_THEME) || "light";
  document.documentElement.setAttribute("data-theme", stored);
  themeToggle.checked = stored === "dark";
}
function toggleTheme() {
  const theme = themeToggle.checked ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(KEY_THEME, theme);
}

/* ---------- Tabs ---------- */
function activateTab(id) {
  tabPanels.forEach((p) => p.classList.toggle("tab-panel-active", p.id === id));
  tabButtons.forEach((b) => b.classList.toggle("tab-active", b.dataset.tab === id));
}

/* ---------- Category UI ---------- */
function normalizeCategoryName(name) {
  return (name || "").trim().replace(/\s+/g, " ");
}
function isCategoryUsed(cat) {
  return transactions.some((t) => t.category === cat);
}

function renderCategoryChips() {
  categoryChips.innerHTML = "";

  categories.forEach((cat) => {
    const btn = document.createElement("button");
    btn.className = "chip" + (cat === currentCategory ? " chip-active" : "");
    btn.type = "button";

    const label = document.createElement("span");
    label.textContent = cat;

    const del = document.createElement("button");
    del.type = "button";
    del.className = "chip-del";
    del.title = "Delete category";
    del.textContent = "×";

    // Select category
    btn.addEventListener("click", (e) => {
      // If user clicked delete, don't select
      if (e.target === del) return;
      setCategory(cat);
    });

    // Delete category
    del.addEventListener("click", (e) => {
      e.stopPropagation();

      if (categories.length <= 1) {
        alert("At least 1 category must remain.");
        return;
      }

      if (isCategoryUsed(cat)) {
        alert(`Cannot delete "${cat}" because it is used in transactions.\nDelete those records first.`);
        return;
      }

      const ok = confirm(`Delete category "${cat}"?`);
      if (!ok) return;

      categories = categories.filter((c) => c !== cat);
      if (currentCategory === cat) currentCategory = categories[0];
      if (filterCategory === cat) filterCategory = "All";

      saveAll();
      renderAll();
    });

    btn.appendChild(label);
    btn.appendChild(del);
    categoryChips.appendChild(btn);
  });
}

function renderFilterCategoryChips() {
  filterCategoryChips.innerHTML = "";

  const allBtn = document.createElement("button");
  allBtn.type = "button";
  allBtn.className = "chip" + (filterCategory === "All" ? " chip-active" : "");
  allBtn.textContent = "All";
  allBtn.addEventListener("click", () => setFilterCategory("All"));
  filterCategoryChips.appendChild(allBtn);

  categories.forEach((cat) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip" + (filterCategory === cat ? " chip-active" : "");
    btn.textContent = cat;
    btn.addEventListener("click", () => setFilterCategory(cat));
    filterCategoryChips.appendChild(btn);
  });
}

function setCategory(cat) {
  currentCategory = cat;
  renderCategoryChips();
}

function setFilterCategory(cat) {
  filterCategory = cat;
  renderFilterCategoryChips();
  renderTableAndTotals();
}

/* ---------- Totals / Summaries ---------- */
function computeTotals() {
  let totalIncome = baseIncome || 0;
  let totalExpense = 0;

  transactions.forEach((t) => {
    if (t.type === "income") totalIncome += t.amount;
    else totalExpense += t.amount;
  });

  return { totalIncome, totalExpense, balance: totalIncome - totalExpense };
}

function computeSummaries() {
  const today = todayISO();
  const thisMonth = monthKey(today);

  const [y, m] = thisMonth.split("-").map(Number);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;

  let todayExpense = 0, thisMonthExpense = 0, prevMonthExpense = 0;

  transactions.forEach((t) => {
    if (t.type !== "expense") return;
    if (t.date === today) todayExpense += t.amount;
    if (monthKey(t.date) === thisMonth) thisMonthExpense += t.amount;
    if (monthKey(t.date) === prev) prevMonthExpense += t.amount;
  });

  return { todayExpense, thisMonthExpense, prevMonthExpense };
}

function computeCategoryTotals() {
  const totals = {};
  categories.forEach((c) => (totals[c] = 0));

  transactions.forEach((t) => {
    if (t.type !== "expense") return;
    if (!totals[t.category]) totals[t.category] = 0; // safety
    totals[t.category] += t.amount;
  });

  return totals;
}

/* ---------- Filters ---------- */
function applyFilters(list) {
  return list.filter((t) => {
    if (filterCategory !== "All" && t.category !== filterCategory) return false;
    if (filterDateFrom && t.date < filterDateFrom) return false;
    if (filterDateTo && t.date > filterDateTo) return false;
    if (filterAmountMin && t.amount < Number(filterAmountMin)) return false;
    if (filterAmountMax && t.amount > Number(filterAmountMax)) return false;
    return true;
  });
}

/* ---------- Table Render ---------- */
function renderTableAndTotals() {
  // Category totals list
  const catTotals = computeCategoryTotals();
  categoryTotalsList.innerHTML = "";

  // Show categories in order, but only if value > 0 (cleaner)
  categories.forEach((cat) => {
    const val = catTotals[cat] || 0;
    const li = document.createElement("li");
    li.innerHTML = `<span>${cat}</span><span>${formatCurrency(val)}</span>`;
    categoryTotalsList.appendChild(li);
  });

  // Table
  txTableBody.innerHTML = "";
  const filtered = applyFilters(transactions);

  filtered.forEach((t) => {
    const tr = document.createElement("tr");

    const tdDate = document.createElement("td");
    tdDate.textContent = t.date;

    const tdCat = document.createElement("td");
    tdCat.textContent = t.category;

    const tdType = document.createElement("td");
    tdType.textContent = t.type === "expense" ? "Expense" : "Income";

    const tdAmount = document.createElement("td");
    tdAmount.textContent = formatCurrency(t.amount);
    tdAmount.style.color = t.type === "expense" ? "var(--danger)" : "var(--success)";
    tdAmount.style.fontWeight = "700";

    const tdDesc = document.createElement("td");
    tdDesc.textContent = t.description || "";

    const tdActions = document.createElement("td");
    tdActions.className = "actions";

    const editSpan = document.createElement("span");
    editSpan.className = "action-link action-edit";
    editSpan.textContent = "✏️";
    editSpan.addEventListener("click", () => startEdit(t.id));

    const delSpan = document.createElement("span");
    delSpan.className = "action-link action-delete";
    delSpan.textContent = "🗑";
    delSpan.addEventListener("click", () => deleteTx(t.id));

    tdActions.appendChild(editSpan);
    tdActions.appendChild(delSpan);

    tr.appendChild(tdDate);
    tr.appendChild(tdCat);
    tr.appendChild(tdType);
    tr.appendChild(tdAmount);
    tr.appendChild(tdDesc);
    tr.appendChild(tdActions);

    txTableBody.appendChild(tr);
  });

  // Overview totals
  const totals = computeTotals();
  totalIncomeSpan.textContent = formatCurrency(totals.totalIncome);
  totalExpenseSpan.textContent = formatCurrency(totals.totalExpense);
  balanceAmountSpan.textContent = formatCurrency(totals.balance);
  balanceAmountSpan.style.color = totals.balance >= 0 ? "var(--success)" : "var(--danger)";

  const sums = computeSummaries();
  todayExpenseSpan.textContent = formatCurrency(sums.todayExpense);
  thisMonthExpenseSpan.textContent = formatCurrency(sums.thisMonthExpense);
  prevMonthExpenseSpan.textContent = formatCurrency(sums.prevMonthExpense);
}

function renderAll() {
  renderCategoryChips();
  renderFilterCategoryChips();
  renderTableAndTotals();
}

/* ---------- Form Logic ---------- */
function setType(type) {
  currentType = type;

  if (type === "expense") {
    expenseTypeBtn.classList.add("type-btn-active");
    incomeTypeBtn.classList.remove("type-btn-active");
    typeHelpText.textContent = "Expense = You are spending money (category-wise).";
    saveBtn.textContent = editingId ? "Update Expense" : "Add Expense";
  } else {
    incomeTypeBtn.classList.add("type-btn-active");
    expenseTypeBtn.classList.remove("type-btn-active");
    typeHelpText.textContent = "Income = You are receiving money (salary / extra).";
    saveBtn.textContent = editingId ? "Update Income" : "Add Income";
  }
}

function resetForm() {
  editingId = null;
  formTitle.textContent = "Add Transaction";
  cancelEditBtn.style.display = "none";

  amountInput.value = "";
  descInput.value = "";
  dateInput.value = todayISO();

  // ensure category exists
  if (!categories.includes(currentCategory)) currentCategory = categories[0] || "General";

  setType("expense");
  renderCategoryChips(); // update active chip
}

function handleSave() {
  const amount = Number(amountInput.value);
  if (!amount || amount <= 0) return alert("Please enter a valid amount.");

  const date = dateInput.value || todayISO();
  const description = descInput.value.trim();

  if (!currentCategory) return alert("Please select a category.");

  if (editingId) {
    transactions = transactions.map((t) =>
      t.id === editingId
        ? { ...t, type: currentType, amount, category: currentCategory, date, description }
        : t
    );
  } else {
    const tx = {
      id: Date.now().toString(),
      type: currentType,
      amount,
      category: currentCategory,
      date,
      description
    };
    transactions.unshift(tx);
  }

  saveAll();
  resetForm();
  renderAll();
}

function startEdit(id) {
  const tx = transactions.find((t) => t.id === id);
  if (!tx) return;

  editingId = id;
  formTitle.textContent = "Edit Transaction";
  cancelEditBtn.style.display = "inline-block";

  amountInput.value = tx.amount;
  dateInput.value = tx.date;
  descInput.value = tx.description || "";

  // If tx category missing from categories (rare), add it back for safety
  if (!categories.includes(tx.category)) {
    categories.push(tx.category);
    saveAll();
  }
  currentCategory = tx.category;
  setType(tx.type);

  renderCategoryChips();
  activateTab("addTab");
}

function deleteTx(id) {
  const ok = confirm("Delete this record?");
  if (!ok) return;
  transactions = transactions.filter((t) => t.id !== id);
  saveAll();
  renderAll();
}

/* ---------- Category Add ---------- */
function addCategory() {
  const raw = normalizeCategoryName(newCategoryInput.value);
  if (!raw) return alert("Enter category name.");

  // Basic safety
  if (raw.length > 18) return alert("Category name too long (max 18 chars).");

  const exists = categories.some((c) => c.toLowerCase() === raw.toLowerCase());
  if (exists) return alert("Category already exists.");

  categories.push(raw);
  currentCategory = raw;
  newCategoryInput.value = "";

  saveAll();
  renderAll();
}

/* ---------- Income Base ---------- */
function handleBaseIncomeChange() {
  baseIncome = Number(baseIncomeInput.value) || 0;
  saveAll();
  renderAll();
}

/* ---------- CSV Export ---------- */
function exportToCSV() {
  if (!transactions.length) return alert("No data to export.");

  const header = ["id","type","amount","category","date","description"];
  const rows = transactions.map((t) => [
    t.id,
    t.type,
    t.amount,
    t.category,
    t.date,
    (t.description || "").replace(/"/g, '""')
  ]);

  const lines = [];
  lines.push(header.join(","));
  rows.forEach((row) => {
    lines.push(row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
  });

  const csv = lines.join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `expense_report_${todayISO()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* ---------- Reset ---------- */
function resetAll() {
  const ok = confirm("Clear all data (transactions + income + categories reset)?");
  if (!ok) return;

  transactions = [];
  baseIncome = 0;
  categories = [...DEFAULT_CATEGORIES];
  currentCategory = categories[0];

  // clear filters
  filterCategory = "All";
  filterDateFrom = "";
  filterDateTo = "";
  filterAmountMin = "";
  filterAmountMax = "";

  // clear UI inputs
  baseIncomeInput.value = "";
  filterDateFromInput.value = "";
  filterDateToInput.value = "";
  filterAmountMinInput.value = "";
  filterAmountMaxInput.value = "";

  saveAll();
  resetForm();
  renderAll();
}

/* ---------- Init ---------- */
function init() {
  loadAll();

  initTheme();
  themeToggle.addEventListener("change", toggleTheme);

  // Tabs
  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab));
  });

  // Inputs default
  baseIncomeInput.value = baseIncome || "";
  dateInput.value = todayISO();

  // Type select
  expenseTypeBtn.addEventListener("click", () => setType("expense"));
  incomeTypeBtn.addEventListener("click", () => setType("income"));

  // Add/update
  saveBtn.addEventListener("click", handleSave);
  cancelEditBtn.addEventListener("click", resetForm);

  // Categories
  addCategoryBtn.addEventListener("click", addCategory);
  newCategoryInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addCategory();
  });

  // Base income
  baseIncomeInput.addEventListener("input", handleBaseIncomeChange);

  // Filters
  filterDateFromInput.addEventListener("input", (e) => {
    filterDateFrom = e.target.value;
    renderTableAndTotals();
  });
  filterDateToInput.addEventListener("input", (e) => {
    filterDateTo = e.target.value;
    renderTableAndTotals();
  });
  filterAmountMinInput.addEventListener("input", (e) => {
    filterAmountMin = e.target.value;
    renderTableAndTotals();
  });
  filterAmountMaxInput.addEventListener("input", (e) => {
    filterAmountMax = e.target.value;
    renderTableAndTotals();
  });

  // Export / reset
  exportCsvBtn.addEventListener("click", exportToCSV);
  resetBtn.addEventListener("click", resetAll);

  // initial
  setType("expense");
  resetForm();
  renderAll();
}

document.addEventListener("DOMContentLoaded", init);
