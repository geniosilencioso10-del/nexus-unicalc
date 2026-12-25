
"use strict";

const $ = selector => document.querySelector(selector);

const state = {
  image: null,
  history: JSON.parse(
    localStorage.getItem("nexusUniCalcHistory") || "[]"
  ),
  calc: "",
  lastAnswer: ""
};

const escapeHTML = text =>
  String(text).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

function renderText(text) {
  return escapeHTML(text)
    .replace(/^### (.*)$/gm, "<h3>$1</h3>")
    .replace(/^## (.*)$/gm, "<h2>$1</h2>")
    .replace(/^# (.*)$/gm, "<h2>$1</h2>")
    .replace(/\*\*(.*?)\*\*/g, "<b>$1</b>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\n/g, "<br>");
}

// Navegação
function showTab(tab) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle("active", page.id === tab);
  });

  document.querySelectorAll(".nav").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.tab === tab
    );
  });
}

document.querySelectorAll("[data-tab]").forEach(button => {
  button.addEventListener("click", () => {
    showTab(button.dataset.tab);
  });
});

// Fotografias
function setImage(file) {
  if (!file) return;

  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    alert("Escolhe uma imagem JPG, PNG ou WebP.");
    return;
  }

  if (file.size > 8 * 1024 * 1024) {
    alert("A imagem deve ter menos de 8 MB.");
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    state.image = reader.result;

    $("#preview").src = reader.result;
    $("#preview-wrap").classList.remove("hidden");
  };

  reader.readAsDataURL(file);
}

$("#camera-btn").onclick = () => $("#camera-input").click();

$("#gallery-btn").onclick = () => $("#gallery-input").click();

$("#camera-input").onchange = event => {
  setImage(event.target.files[0]);
};

$("#gallery-input").onchange = event => {
  setImage(event.target.files[0]);
};

$("#remove-image").onclick = () => {
  state.image = null;

  $("#preview-wrap").classList.add("hidden");

  $("#camera-input").value = "";
  $("#gallery-input").value = "";
};

// Histórico
function saveHistory(prompt, answer) {
  state.history.unshift({
    prompt: (prompt || "Exercício por fotografia").slice(0, 100),
    answer,
    time: Date.now()
  });

  state.history = state.history.slice(0, 20);

  localStorage.setItem(
    "nexusUniCalcHistory",
    JSON.stringify(state.history)
  );

  renderHistory();
}

function renderHistory() {
  $("#history").innerHTML = state.history.length
    ? state.history.map((item, index) => `
        <button data-history="${index}">
          ${escapeHTML(item.prompt)}
        </button>
      `).join("")
    : '<p class="muted tiny">Ainda não há resoluções.</p>';

  $("#history").querySelectorAll("button").forEach(button => {
    button.onclick = () => {
      const item = state.history[Number(button.dataset.history)];

      state.lastAnswer = item.answer;

      $("#answer").innerHTML = renderText(item.answer);
      $("#answer-card").classList.remove("hidden");

      showTab("solver");
    };
  });
}

// Resolução dos exercícios
async function solve() {
  const prompt = $("#prompt").value.trim();

  if (!prompt && !state.image) {
    $("#solve-status").textContent =
      "Escreve um exercício ou envia uma fotografia.";
    return;
  }

  const button = $("#solve-btn");

  button.disabled = true;
  button.textContent = "A resolver…";

  $("#solve-status").textContent =
    "O Nexus UniCalc está a analisar o exercício…";

  $("#answer-card").classList.add("hidden");

  try {
    const response = await fetch("/api/solve", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        prompt,
        image: state.image,
        subject: $("#subject").value,
        explain: $("#explain").checked
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error ||
        "Não foi possível concluir a resolução."
      );
    }

    state.lastAnswer = data.answer;

    $("#answer").innerHTML = renderText(data.answer);

    $("#answer-card").classList.remove("hidden");

    saveHistory(prompt, data.answer);

    $("#solve-status").textContent =
      "Resolução concluída com sucesso.";

    $("#answer-card").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  } catch (error) {
    $("#solve-status").textContent =
      error.message ||
      "O Nexus UniCalc está temporariamente indisponível. Tenta novamente.";

  } finally {
    button.disabled = false;

    button.innerHTML =
      'Resolver exercício <span>→</span>';
  }
}

$("#solve-btn").onclick = solve;

// Copiar resposta
$("#copy-answer").onclick = async () => {
  try {
    await navigator.clipboard.writeText(state.lastAnswer);

    $("#copy-answer").textContent = "Copiado!";

    setTimeout(() => {
      $("#copy-answer").textContent = "Copiar";
    }, 1500);

  } catch {
    $("#copy-answer").textContent = "Falhou";
  }
};

// Estado da ligação
function setOnline() {
  const online = navigator.onLine;

  $("#connection").innerHTML = `
    <i style="background:${online ? "#22b77a" : "#e59b35"}"></i>
    ${online ? "Online" : "Offline"}
  `;
}

addEventListener("online", setOnline);
addEventListener("offline", setOnline);

setOnline();

$("#year").textContent = new Date().getFullYear();

renderHistory();

// Calculadora científica
function tokenize(source) {
  const tokens = [];

  const regex = /\s*(\d+(?:\.\d*)?|\.\d+|pi|sqrt|sin|cos|tan|log|abs|[()+\-*/^])/gy;

  let position = 0;

  while (position < source.length) {
    regex.lastIndex = position;

    const match = regex.exec(source);

    if (!match) {
      throw Error("Expressão inválida.");
    }

    tokens.push(match[1]);

    position = regex.lastIndex;
  }

  return tokens;
}

function calculate(source) {
  const tokens = tokenize(source);

  let index = 0;

  const peek = () => tokens[index];
  const take = () => tokens[index++];

  function primary() {
    const value = take();

    if (value === "+" || value === "-") {
      const number = primary();

      return value === "-" ? -number : number;
    }

    if (value === "(") {
      const number = expression(0);

      if (take() !== ")") {
        throw Error("Falta fechar parênteses.");
      }

      return number;
    }

    if (value === "pi") return Math.PI;

    if (["sqrt", "sin", "cos", "tan", "log", "abs"].includes(value)) {
      if (take() !== "(") {
        throw Error("Falta abrir parênteses.");
      }

      const number = expression(0);

      if (take() !== ")") {
        throw Error("Falta fechar parênteses.");
      }

      return ({
        sqrt: Math.sqrt,
        sin: Math.sin,
        cos: Math.cos,
        tan: Math.tan,
        log: Math.log10,
        abs: Math.abs
      })[value](number);
    }

    if (value && /^(?:\d+\.?\d*|\.\d+)$/.test(value)) {
      return Number(value);
    }

    throw Error("Expressão incompleta.");
  }

  const precedence = {
    "+": 1,
    "-": 1,
    "*": 2,
    "/": 2,
    "^": 3
  };

  function expression(minimum) {
    let left = primary();

    while (precedence[peek()] >= minimum) {
      const operator = take();
      const priority = precedence[operator];

      const right = expression(
        priority + (operator === "^" ? 0 : 1)
      );

      if (operator === "+") left += right;
      else if (operator === "-") left -= right;
      else if (operator === "*") left *= right;
      else if (operator === "/") left /= right;
      else if (operator === "^") left = Math.pow(left, right);
    }

    return left;
  }

  const result = expression(0);

  if (index < tokens.length || !Number.isFinite(result)) {
    throw Error("Resultado inválido.");
  }

  return result;
}

function updateCalc() {
  $("#calc-expression").textContent =
    state.calc || "Pronto para calcular";

  $("#calc-output").textContent =
    state.calc || "0";
}

$("#calc-grid").addEventListener("click", event => {
  const button = event.target.closest("button");

  if (!button) return;

  const value = button.dataset.value;
  const action = button.dataset.action;

  if (action === "clear") {
    state.calc = "";

  } else if (action === "delete") {
    state.calc = state.calc.slice(0, -1);

  } else if (action === "equals") {
    try {
      const result = calculate(state.calc);

      state.calc = String(Number(result.toPrecision(12)));

      $("#calc-expression").textContent = "Resultado";

    } catch (error) {
      $("#calc-output").textContent = error.message;
      return;
    }

  } else if (value) {
    state.calc += value;
  }

  updateCalc();
});

// Conversor de moedas
const currencies = [
  "MZN", "USD", "EUR", "ZAR", "BRL",
  "GBP", "CNY", "INR", "JPY", "CAD",
  "AUD", "CHF", "AOA", "BWP", "KES",
  "TZS", "NGN", "GHS", "UGX", "NAD",
  "ZMW", "XOF", "XAF", "AED", "SAR",
  "TRY", "EGP", "MAD", "RUB", "SGD",
  "NZD"
];

function fillCurrencies() {
  for (const id of ["from-currency", "to-currency"]) {
    $("#" + id).innerHTML = currencies
      .map(currency => `
        <option value="${currency}">
          ${currency}
        </option>
      `)
      .join("");
  }

  $("#from-currency").value = "USD";
  $("#to-currency").value = "MZN";
}

fillCurrencies();

$("#swap-currency").onclick = () => {
  const first = $("#from-currency").value;

  $("#from-currency").value = $("#to-currency").value;
  $("#to-currency").value = first;
};

async function convert() {
  const amount = Number($("#amount").value);

  const from = $("#from-currency").value;
  const to = $("#to-currency").value;

  const box = $("#conversion-result");

  if (!Number.isFinite(amount) || amount < 0) {
    box.querySelector("strong").textContent = "Valor inválido";
    return;
  }

  box.querySelector("strong").textContent = "A atualizar…";

  try {
    let data;

    if (from === to) {
      data = {
        rates: { [to]: 1 },
        date: "Mesma moeda"
      };

    } else {
      const response = await fetch(
        "/api/rates/" + encodeURIComponent(from)
      );

      data = await response.json();

      if (!response.ok) {
        throw Error(
          data.error || "Taxas indisponíveis."
        );
      }
    }

    const rate = data.rates[to];

    if (!rate) {
      throw Error("Moeda não suportada pela fonte de câmbio.");
    }

    const result = amount * rate;

    box.querySelector("strong").textContent =
      `${result.toLocaleString("pt-PT", {
        maximumFractionDigits: 4
      })} ${to}`;

    box.querySelector("span").textContent =
      `${amount.toLocaleString("pt-PT")} ${from} = ` +
      `${result.toLocaleString("pt-PT", {
        maximumFractionDigits: 4
      })} ${to} (taxa indicativa)`;

    $("#rate-date").textContent = data.date
      ? `Última atualização informada: ${data.date}`
      : "";

  } catch (error) {
    box.querySelector("strong").textContent =
      "Indisponível";

    box.querySelector("span").textContent =
      error.message +
      " Liga-te à internet e tenta novamente.";
  }
}

$("#convert-btn").onclick = convert;

// Suporte offline
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/service-worker.js")
      .catch(() => {});
  });
}
