
"use strict";

const USERS_KEY = "smartExpenseUsers";
const SESSION_KEY = "smartExpenseCurrentUser";

const categories = [
    "Salary", "Business", "Food", "Travel",
    "Shopping", "Bills", "Education", "Health", "Other"
];

const $ = id => document.getElementById(id);

let currentUser = null;
let transactions = [];
let monthlyBudget = 0;

let incomeExpenseChart = null;
let categoryChart = null;

function readData(key, fallback) {
    try {
        const data = localStorage.getItem(key);
        return data ? JSON.parse(data) : fallback;
    } catch (error) {
        return fallback;
    }
}

function getUsers() {
    const users = readData(USERS_KEY, []);
    return Array.isArray(users) ? users : [];
}

function userKey(type) {
    return "smartExpense_" + type + "_" + currentUser.email;
}

function today() {
    const d = new Date();

    return d.getFullYear() + "-" +
        String(d.getMonth() + 1).padStart(2, "0") + "-" +
        String(d.getDate()).padStart(2, "0");
}

function currentMonth() {
    return today().slice(0, 7);
}

function currency(value) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    }).format(value);
}

// LOGIN AND SIGNUP

function showAuth(mode) {
    $("authPage").hidden = false;
    $("appPage").hidden = true;

    const loginMode = mode === "login";

    $("loginForm").hidden = !loginMode;
    $("signupForm").hidden = loginMode;

    $("showLogin").classList.toggle("active", loginMode);
    $("showSignup").classList.toggle("active", !loginMode);

    $("loginMessage").textContent = "";
    $("signupMessage").textContent = "";
}

function login(email, password) {
    const user = getUsers().find(u =>
        u.email === email && u.password === password
    );

    if (!user) {
        $("loginMessage").textContent = "Invalid email or password.";
        return;
    }

    currentUser = user;
    localStorage.setItem(SESSION_KEY, email);

    openDashboard();
}

function openDashboard() {
    $("authPage").hidden = true;
    $("appPage").hidden = false;

    $("welcomeUser").textContent = "Welcome, " + currentUser.name;

    loadUserData();
    $("date").value = today();

    updateDashboard();
}

function loadUserData() {
    const saved = readData(userKey("transactions"), []);

    transactions = Array.isArray(saved)
        ? saved.filter(t => {
            const amount = Number(t.amount);

            return (
                t &&
                Number.isFinite(amount) &&
                amount > 0 &&
                amount <= 1000000000 &&
                ["income", "expense"].includes(t.type) &&
                typeof t.description === "string"
            );
        }).map(t => ({
            ...t,
            amount: Number(t.amount),
            category: categories.includes(t.category)
                ? t.category
                : "Other"
        }))
        : [];

    monthlyBudget = Number(localStorage.getItem(userKey("budget"))) || 0;

    $("monthlyBudget").value = monthlyBudget || "";

    saveTransactions();
}

function saveTransactions() {
    try {
        localStorage.setItem(
            userKey("transactions"),
            JSON.stringify(transactions)
        );
        return true;
    } catch (error) {
        alert("Unable to save transaction.");
        return false;
    }
}

// DASHBOARD

function updateDashboard() {
    const totalIncome = transactions
        .filter(t => t.type === "income")
        .reduce((sum, t) => sum + t.amount, 0);

    const totalExpense = transactions
        .filter(t => t.type === "expense")
        .reduce((sum, t) => sum + t.amount, 0);

    $("balance").textContent = currency(totalIncome - totalExpense);
    $("income").textContent = currency(totalIncome);
    $("expense").textContent = currency(totalExpense);

    $("transactionCount").textContent = transactions.length;

    updateHighestCategory();
    displayTransactions();
    updateCharts(totalIncome, totalExpense);
    updateBudget();
}

function updateHighestCategory() {
    const totals = {};

    transactions.filter(t => t.type === "expense").forEach(t => {
        totals[t.category] = (totals[t.category] || 0) + t.amount;
    });

    const result = Object.entries(totals)
        .sort((a, b) => b[1] - a[1]);

    $("highestCategory").textContent =
        result.length ? result[0][0] : "None";
}

// ADD TRANSACTION

$("transactionForm").addEventListener("submit", function(event) {
    event.preventDefault();

    const description = $("description").value.trim();
    const amount = Number($("amount").value);
    const type = $("type").value;
    const category = $("category").value;
    const date = $("date").value;

    if (
        !description ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        amount > 1000000000
    ) {
        alert("Please enter a valid amount.");
        return;
    }

    if (!date || !categories.includes(category)) {
        alert("Please select a valid date and category.");
        return;
    }

    transactions.push({
        id: Date.now(),
        description,
        amount,
        type,
        category,
        date
    });

    if (!saveTransactions()) {
        transactions.pop();
        return;
    }

    updateDashboard();

    this.reset();
    $("date").value = today();
});

// TRANSACTION HISTORY

function displayTransactions() {
    const list = $("transactionList");
    list.innerHTML = "";

    const search = $("searchInput").value.toLowerCase().trim();
    const type = $("filterType").value;
    const category = $("filterCategory").value;

    const filtered = transactions.filter(t => {
        const matchSearch =
            t.description.toLowerCase().includes(search) ||
            t.category.toLowerCase().includes(search);

        const matchType = type === "all" || t.type === type;
        const matchCategory = category === "all" || t.category === category;

        return matchSearch && matchType && matchCategory;
    });

    filtered.sort((a, b) => b.id - a.id);

    if (filtered.length === 0) {
        const li = document.createElement("li");
        li.textContent = "No transactions found.";
        list.appendChild(li);
        return;
    }

    filtered.forEach(t => {
        const li = document.createElement("li");
        const details = document.createElement("div");

        const title = document.createElement("strong");
        title.textContent = t.description;

        const info = document.createElement("p");
        info.textContent = t.category + " | " + t.date;

        const amount = document.createElement("p");
        amount.textContent =
            (t.type === "income" ? "+ " : "- ") + currency(t.amount);

        amount.className = t.type;

        details.append(title, info, amount);

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.className = "delete-button";

        deleteButton.addEventListener("click", () => {
            deleteTransaction(t.id);
        });

        li.append(details, deleteButton);
        list.appendChild(li);
    });
}

function deleteTransaction(id) {
    if (!confirm("Delete this transaction?")) return;

    const oldTransactions = transactions;

    transactions = transactions.filter(t => t.id !== id);

    if (!saveTransactions()) {
        transactions = oldTransactions;
        return;
    }

    updateDashboard();
}

// CHARTS

function updateCharts(totalIncome, totalExpense) {

    if (typeof Chart === "undefined") {
        console.error("Chart.js is not loaded. Check the script path.");
        $("categoryEmpty").textContent = "Chart.js not loaded. Check installation.";
        return;
    }

    // Income vs Expense Bar Chart

    if (incomeExpenseChart) {
        incomeExpenseChart.destroy();
    }

    incomeExpenseChart = new Chart(
        $("incomeExpenseChart"),
        {
            type: "bar",

            data: {
                labels: ["Income", "Expense"],

                datasets: [{
                    label: "Amount (₹)",
                    data: [totalIncome, totalExpense],

                    backgroundColor: [
                        "#174a8b",
                        "#333333"
                    ],

                    borderColor: [
                        "#103766",
                        "#111111"
                    ],

                    borderWidth: 1,
                    barThickness: 65
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: true,

                plugins: {
                    legend: {
                        display: false
                    }
                },

                scales: {
                    y: {
                        beginAtZero: true,

                        ticks: {
                            callback: function(value) {
                                return "₹" +
                                    Number(value).toLocaleString("en-IN");
                            }
                        }
                    }
                }
            }
        }
    );

    // Category-wise Expense Pie Chart

    const categoryTotals = {};

    transactions
        .filter(t => t.type === "expense")
        .forEach(t => {
            categoryTotals[t.category] =
                (categoryTotals[t.category] || 0) + t.amount;
        });

    const labels = Object.keys(categoryTotals);
    const amounts = Object.values(categoryTotals);

    if (categoryChart) {
        categoryChart.destroy();
        categoryChart = null;
    }

    $("categoryEmpty").hidden = labels.length > 0;
    $("categoryChart").hidden = labels.length === 0;

    if (labels.length > 0) {
        categoryChart = new Chart(
            $("categoryChart"),
            {
                type: "pie",

                data: {
                    labels: labels,

                    datasets: [{
                        data: amounts,

                        backgroundColor: [
                            "#174a8b",
                            "#333333",
                            "#5485bd",
                            "#777777",
                            "#91add0",
                            "#555555",
                            "#b7c9df",
                            "#222222",
                            "#d9e2ed"
                        ],

                        borderColor: "#ffffff",
                        borderWidth: 2
                    }]
                },

                options: {
                    responsive: true,
                    maintainAspectRatio: true,

                    plugins: {
                        legend: {
                            position: "bottom"
                        }
                    }
                }
            }
        );
    }
}

// MONTHLY BUDGET

$("saveBudget").addEventListener("click", function() {
    const value = Number($("monthlyBudget").value);

    if (!Number.isFinite(value) || value <= 0 || value > 1000000000) {
        alert("Enter a valid monthly budget.");
        return;
    }

    monthlyBudget = value;

    localStorage.setItem(userKey("budget"), String(value));

    updateBudget();
    alert("Budget saved successfully.");
});

function updateBudget() {
    const spent = transactions
        .filter(t =>
            t.type === "expense" &&
            t.date &&
            t.date.slice(0, 7) === currentMonth()
        )
        .reduce((sum, t) => sum + t.amount, 0);

    const remaining = monthlyBudget - spent;

    const percentage = monthlyBudget > 0
        ? (spent / monthlyBudget) * 100
        : 0;

    $("budgetTotal").textContent = currency(monthlyBudget);
    $("budgetSpent").textContent = currency(spent);
    $("budgetRemaining").textContent = currency(remaining);
    $("budgetPercentage").textContent = Math.round(percentage) + "%";

    $("budgetProgress").style.width =
        Math.min(percentage, 100) + "%";

    $("budgetProgress").style.background =
        percentage > 100 ? "#333333" : "#2864a8";

    if (monthlyBudget <= 0) {
        $("budgetMessage").textContent = "Set your monthly budget.";
    } else if (percentage > 100) {
        $("budgetMessage").textContent = "Your monthly budget is exceeded.";
    } else if (percentage >= 80) {
        $("budgetMessage").textContent = "You are nearing your budget limit.";
    } else {
        $("budgetMessage").textContent = "You are within your budget.";
    }
}

// SEARCH AND FILTER

$("searchInput").addEventListener("input", displayTransactions);
$("filterType").addEventListener("change", displayTransactions);
$("filterCategory").addEventListener("change", displayTransactions);

// LOGIN

$("showLogin").addEventListener("click", () => showAuth("login"));
$("showSignup").addEventListener("click", () => showAuth("signup"));

$("loginForm").addEventListener("submit", function(event) {
    event.preventDefault();

    login(
        $("loginEmail").value.trim().toLowerCase(),
        $("loginPassword").value
    );
});

// CREATE ACCOUNT

$("signupForm").addEventListener("submit", function(event) {
    event.preventDefault();

    const name = $("signupName").value.trim();
    const email = $("signupEmail").value.trim().toLowerCase();
    const password = $("signupPassword").value;

    if (name.length < 2 || password.length < 6) {
        $("signupMessage").textContent =
            "Enter a valid name and password with at least 6 characters.";
        return;
    }

    const users = getUsers();

    if (users.some(u => u.email === email)) {
        $("signupMessage").textContent = "Account already exists.";
        return;
    }

    const user = { name, email, password };

    users.push(user);

    try {
        localStorage.setItem(USERS_KEY, JSON.stringify(users));
    } catch (error) {
        $("signupMessage").textContent = "Could not create account.";
        return;
    }

    currentUser = user;
    localStorage.setItem(SESSION_KEY, email);

    openDashboard();
});

// LOGOUT

$("logoutButton").addEventListener("click", function() {
    localStorage.removeItem(SESSION_KEY);

    if (incomeExpenseChart) {
        incomeExpenseChart.destroy();
        incomeExpenseChart = null;
    }

    if (categoryChart) {
        categoryChart.destroy();
        categoryChart = null;
    }

    currentUser = null;
    transactions = [];
    monthlyBudget = 0;

    $("loginForm").reset();
    $("signupForm").reset();

    showAuth("login");
});

// START APPLICATION

$("date").value = today();

const savedEmail = localStorage.getItem(SESSION_KEY);

if (savedEmail) {
    currentUser = getUsers().find(u => u.email === savedEmail);
}

if (currentUser) {
    openDashboard();
} else {
    showAuth("login");
}
