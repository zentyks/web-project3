const RATES_API_URL = "https://api.frankfurter.dev/v2/rates";
const CURRENCIES_API_URL = "https://api.frankfurter.dev/v2/currencies";
const HISTORY_KEY = "currency_converter_history";

const form = document.getElementById("converterForm");
const amountInput = document.getElementById("amount");
const fromCurrency = document.getElementById("fromCurrency");
const toCurrency = document.getElementById("toCurrency");
const swapBtn = document.getElementById("swapBtn");
const convertBtn = document.getElementById("convertBtn");
const resultValue = document.getElementById("resultValue");
const rateInfo = document.getElementById("rateInfo");
const statusText = document.getElementById("status");
const historyList = document.getElementById("historyList");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");

// Элементы калькулятора
const toggleCalcBtn = document.getElementById("toggleCalcBtn");
const calculatorBox = document.getElementById("calculatorBox");
const calcExpression = document.getElementById("calcExpression");
const calcDisplay = document.getElementById("calcDisplay");

let currenciesMap = {};
let currentCalcInput = "";

function formatNumber(value) {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 4
  }).format(value);
}

// Генерация иконки (флага или символа) по ISO-коду валюты
function getCurrencyIcon(code) {
  const customIcons = {
    XAU: "🥇",
    XAG: "🥈",
    XPT: "⚪",
    XPD: "⚪",
    XDR: "🌐",
    BTC: "₿",
    ETH: "Ξ"
  };

  if (customIcons[code]) {
    return customIcons[code];
  }

  const countryCode = code.slice(0, 2).toUpperCase();
  if (!/^[A-Z]{2}$/.test(countryCode)) {
    return "💱";
  }

  const codePoints = [...countryCode].map(
    char => 127397 + char.charCodeAt(0)
  );
  return String.fromCodePoint(...codePoints);
}

// Загружаем все валюты из Frankfurter API
async function loadCurrencies() {
  try {
    const response = await fetch(CURRENCIES_API_URL);
    if (!response.ok) {
      throw new Error("Failed to load currencies.");
    }

    const currencies = await response.json();
    currencies.sort((a, b) => a.iso_code.localeCompare(b.iso_code));

    fromCurrency.innerHTML = "";
    toCurrency.innerHTML = "";

    currencies.forEach(item => {
      const code = item.iso_code;
      const symbol = item.symbol ? ` (${item.symbol})` : "";
      const icon = getCurrencyIcon(code);
      const label = `${icon} ${code}${symbol} — ${item.name}`;

      currenciesMap[code] = item;

      fromCurrency.add(new Option(label, code));
      toCurrency.add(new Option(label, code));
    });

    fromCurrency.value = currenciesMap["USD"] ? "USD" : currencies[0].iso_code;
    toCurrency.value = currenciesMap["EUR"] ? "EUR" : currencies[1].iso_code;

    fromCurrency.disabled = false;
    toCurrency.disabled = false;

    convertCurrency();
  } catch (error) {
    console.error("Error loading currencies:", error);
    statusText.textContent = "Could not load currency list.";
  }
}

// Безопасный расчёт математического выражения без eval()
function calculateExpression(expr) {
  const tokens = expr.match(/(\d+\.?\d*|\.\d+|[+\-*/])/g);
  if (!tokens) return 0;

  // Первый проход: умножение и деление
  const stack = [];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    if (token === "*" || token === "/") {
      const prev = Number(stack.pop());
      const next = Number(tokens[i + 1]);
      if (Number.isNaN(next)) return prev;
      if (token === "/" && next === 0) return NaN;
      stack.push(token === "*" ? prev * next : prev / next);
      i += 2;
    } else {
      stack.push(token);
      i += 1;
    }
  }

  // Второй проход: сложение и вычитание
  let result = Number(stack[0]) || 0;
  for (let j = 1; j < stack.length; j += 2) {
    const op = stack[j];
    const num = Number(stack[j + 1]);
    if (Number.isNaN(num)) break;
    if (op === "+") result += num;
    if (op === "-") result -= num;
  }

  return Number(result.toFixed(6));
}

// Управление кнопками калькулятора
toggleCalcBtn.addEventListener("click", () => {
  calculatorBox.classList.toggle("hidden");
  toggleCalcBtn.classList.toggle("active");
});

calculatorBox.addEventListener("click", (event) => {
  const btn = event.target.closest(".calc-btn");
  if (!btn) return;

  const value = btn.dataset.value;
  const action = btn.dataset.action;

  if (value !== undefined) {
    const isOperator = ["+", "-", "*", "/"].includes(value);
    const lastChar = currentCalcInput.slice(-1);

    // Заменяем оператор, если нажали два оператора подряд
    if (isOperator && ["+", "-", "*", "/"].includes(lastChar)) {
      currentCalcInput = currentCalcInput.slice(0, -1) + value;
    } else if (isOperator && currentCalcInput === "") {
      return;
    } else {
      currentCalcInput += value;
    }

    calcDisplay.textContent = currentCalcInput || "0";
  }

  if (action === "clear") {
    currentCalcInput = "";
    calcExpression.textContent = "";
    calcDisplay.textContent = "0";
  }

  if (action === "back") {
    currentCalcInput = currentCalcInput.slice(0, -1);
    calcDisplay.textContent = currentCalcInput || "0";
  }

  if (action === "equals") {
    if (!currentCalcInput) return;
    const total = calculateExpression(currentCalcInput);
    if (!Number.isFinite(total)) {
      calcDisplay.textContent = "Error";
      currentCalcInput = "";
      return;
    }
    calcExpression.textContent = `${currentCalcInput} =`;
    currentCalcInput = String(total);
    calcDisplay.textContent = currentCalcInput;
  }

  if (action === "use") {
    const total = currentCalcInput ? calculateExpression(currentCalcInput) : 0;
    if (Number.isFinite(total) && total > 0) {
      amountInput.value = total;
      calculatorBox.classList.add("hidden");
      toggleCalcBtn.classList.remove("active");
      convertCurrency();
    }
  }
});

// Работа с историей в localStorage
function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    return [];
  }
}

function saveToHistory(entry) {
  const history = getHistory();

  if (
    history.length > 0 &&
    history[0].amount === entry.amount &&
    history[0].from === entry.from &&
    history[0].to === entry.to
  ) {
    return;
  }

  history.unshift(entry);
  const trimmed = history.slice(0, 8);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  renderHistory();
}

function renderHistory() {
  const history = getHistory();
  historyList.innerHTML = "";

  if (history.length === 0) {
    historyList.innerHTML = `<li class="history-empty">No conversions yet.</li>`;
    return;
  }

  history.forEach(item => {
    const li = document.createElement("li");
    li.className = "history-item";
    li.title = "Click to repeat this conversion";

    const fromIcon = getCurrencyIcon(item.from);
    const toIcon = getCurrencyIcon(item.to);

    li.innerHTML = `
      <span class="history-pair">
        ${fromIcon} ${formatNumber(item.amount)} ${item.from} → ${toIcon} ${formatNumber(item.converted)} ${item.to}
      </span>
      <span class="history-date">${item.time}</span>
    `;

    li.addEventListener("click", () => {
      amountInput.value = item.amount;
      fromCurrency.value = item.from;
      toCurrency.value = item.to;
      convertCurrency();
    });

    historyList.appendChild(li);
  });
}

async function convertCurrency(event) {
  if (event) event.preventDefault();

  const amount = Number(amountInput.value);
  const from = fromCurrency.value;
  const to = toCurrency.value;

  if (!from || !to) return;

  statusText.textContent = "";
  rateInfo.textContent = "";

  if (!Number.isFinite(amount) || amount <= 0) {
    resultValue.textContent = "—";
    statusText.textContent = "Please enter a valid amount.";
    return;
  }

  const fromIcon = getCurrencyIcon(from);
  const toIcon = getCurrencyIcon(to);
  const toSymbol = currenciesMap[to]?.symbol || to;

  if (from === to) {
    resultValue.textContent = `${toIcon} ${formatNumber(amount)} ${toSymbol}`;
    rateInfo.textContent = `1 ${from} = 1 ${to}`;
    return;
  }

  convertBtn.disabled = true;
  resultValue.textContent = "Loading...";

  try {
    const url = `${RATES_API_URL}?base=${encodeURIComponent(from)}&quotes=${encodeURIComponent(to)}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("Exchange rate request failed.");
    }

    const data = await response.json();
    const rateData = data.find(item => item.quote === to);

    if (!rateData || typeof rateData.rate !== "number") {
      throw new Error("Exchange rate unavailable.");
    }

    const rate = rateData.rate;
    const converted = amount * rate;

    resultValue.textContent = `${toIcon} ${formatNumber(converted)} ${to}`;
    rateInfo.textContent = `${fromIcon} 1 ${from} = ${toIcon} ${formatNumber(rate)} ${to}`;
    statusText.style.color = "#91a1ae";
    statusText.textContent = `Rate date: ${rateData.date}`;

    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    saveToHistory({
      amount,
      from,
      to,
      converted,
      time: now
    });

  } catch (error) {
    console.error("Conversion error:", error);
    statusText.style.color = "#ff7777";
    resultValue.textContent = "Conversion failed";
    statusText.textContent = "Could not load exchange rates for this pair.";
  } finally {
    convertBtn.disabled = false;
  }
}

swapBtn.addEventListener("click", () => {
  const previousFrom = fromCurrency.value;
  fromCurrency.value = toCurrency.value;
  toCurrency.value = previousFrom;
  convertCurrency();
});

clearHistoryBtn.addEventListener("click", () => {
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
});

form.addEventListener("submit", convertCurrency);

renderHistory();
loadCurrencies();
