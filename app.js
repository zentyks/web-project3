const API_URL = "https://api.frankfurter.dev/v2/rates";

const form = document.getElementById("converterForm");
const amountInput = document.getElementById("amount");
const fromCurrency = document.getElementById("fromCurrency");
const toCurrency = document.getElementById("toCurrency");
const swapBtn = document.getElementById("swapBtn");
const convertBtn = document.getElementById("convertBtn");
const resultValue = document.getElementById("resultValue");
const rateInfo = document.getElementById("rateInfo");
const statusText = document.getElementById("status");

function formatNumber(value) {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 4
  }).format(value);
}

async function convertCurrency(event) {
  if (event) event.preventDefault();

  const amount = Number(amountInput.value);
  const from = fromCurrency.value;
  const to = toCurrency.value;

  statusText.textContent = "";
  rateInfo.textContent = "";

  if (!Number.isFinite(amount) || amount <= 0) {
    resultValue.textContent = "—";
    statusText.textContent = "Please enter a valid amount.";
    return;
  }

  if (from === to) {
    resultValue.textContent = `${formatNumber(amount)} ${to}`;
    rateInfo.textContent = `1 ${from} = 1 ${to}`;
    return;
  }

  convertBtn.disabled = true;
  resultValue.textContent = "Loading...";

  try {
    const url = `${API_URL}?base=${encodeURIComponent(from)}&quotes=${encodeURIComponent(to)}`;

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

    resultValue.textContent = `${formatNumber(converted)} ${to}`;
    rateInfo.textContent = `1 ${from} = ${formatNumber(rate)} ${to}`;
    statusText.textContent = `Rate date: ${rateData.date}`;

  } catch (error) {
    console.error("Conversion error:", error);

    resultValue.textContent = "Conversion failed";
    statusText.textContent =
      "Could not load exchange rates. Please try again.";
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

form.addEventListener("submit", convertCurrency);

convertCurrency();
