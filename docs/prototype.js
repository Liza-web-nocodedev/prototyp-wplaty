"use strict";

const icons = {
  wallet: '<path d="M20 8V6a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h13a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V7"/><path d="M17 14h.01"/>',
  bank: '<path d="m3 9 9-5 9 5M4 10h16M6 11v6m4-6v6m4-6v6m4-6v6M4 20h16"/>',
  transfer: '<path d="M3 8h16l-4-4M21 16H5l4 4"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18m-14 5h4"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v5l3 2"/>',
  alert: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4m0 4h.01"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v2"/>',
  refresh: '<path d="M20 4v5h-5m5 0a8 8 0 1 0 .4 5"/>',
  close: '<path d="m7 7 10 10M17 7 7 17"/>',
  help: '<circle cx="12" cy="12" r="8"/><path d="M9.6 9a2.4 2.4 0 1 1 3.5 2.1c-.8.5-1.1.9-1.1 2.1m0 2.7h.01"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="m12 7-3 5 3 2 3-2-3-5Zm-3 7 3 3 3-3"/>'
};
const icon = (name) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;

// Limits are in USD cents. Fees are in the local payment currency's minor units.
const zaVisa = { id: "visa", route: "card", label: "Visa", icon: "card", fee: 2000, min: 10000, max: 500000, time: "Within 1 business day" };
const zaMastercard = { id: "mastercard", route: "card", label: "Mastercard", icon: "card", fee: 2500, min: 10000, max: 500000, time: "Within 1 business day" };
const zaTransfer = { id: "eft", route: "transfer", label: "EFT", icon: "transfer", fee: 0, min: 10000, max: 500000, time: "1–3 business days after sending" };
const zaBank = { id: "ozow", route: "bank", label: "Ozow", icon: "bank", fee: 1200, min: 10000, max: 500000, time: "Within 1 business day of approval" };
const zaSkrill = { id: "skrill", route: "wallet", label: "Skrill", icon: "wallet", fee: 4000, min: 10000, max: 100000, time: "Within 1 business day" };
const zaCrypto = { id: "crypto", route: "wallet", label: "Crypto", icon: "wallet", fee: 5000, min: 10000, max: 100000, time: "Within 2 business days" };
const limitedTransfer = { ...zaTransfer, max: 25000 };
const limitedBank = { ...zaBank, max: 25000 };
const gbBank = { id: "bank", route: "bank", label: "Pay by bank", icon: "bank", fee: 50, min: 5000, max: 200000, time: "Within 1 business day" };
const gbCard = { id: "visa", route: "card", label: "Visa", icon: "card", fee: 150, min: 5000, max: 150000, time: "Within minutes" };
const profiles = {
  za: { currency: "ZAR", rate: 20, methods: [zaVisa, zaMastercard, zaTransfer, zaBank, zaSkrill, zaCrypto] },
  "za-one": { currency: "ZAR", rate: 20, methods: [zaTransfer] },
  "za-verify": { currency: "ZAR", rate: 20, methods: [limitedTransfer, limitedBank], verification: "needed", verifiedProfile: "za" },
  "za-outage": { currency: "ZAR", rate: 20, methods: [limitedTransfer], verification: "pending", verifiedProfile: "za" },
  "za-blocked": { currency: "ZAR", rate: 20, methods: [], verification: "needed", verifiedProfile: "za" },
  "za-remaining": { currency: "ZAR", rate: 20, methods: [zaVisa, zaTransfer], remaining: 20000 },
  "za-unavailable": { currency: "ZAR", rate: 20, methods: [zaTransfer, zaVisa], unavailable: "Ozow" },
  "za-methods-error": { methods: [], loadError: true },
  gb: { currency: "GBP", rate: 0.8, methods: [gbBank, gbCard] }
};

const phone = document.querySelector("#phone");
const appTop = document.querySelector("#app-top");
const appMain = document.querySelector("#app-main");
const appFooter = document.querySelector("#app-footer");
let amountValidationTimer;
const mockStatus = `<div class="mock-status" aria-hidden="true"><span>9:41</span><span class="mock-status-icons"><i class="mock-signal"></i><i class="mock-wifi"></i><i class="mock-battery"></i></span></div>`;

const state = { profile: "za", amount: "", methodId: "visa", phase: "amount", quote: null,
  wrong: false, outcome: null, result: null, reference: null, verifiedNotice: false,
  showBonus: false, saveCardFor: null, bonus: false };
const profile = () => profiles[state.profile];
const verifiedMethods = () => profiles[profile().verifiedProfile]?.methods;
const selected = () => profile().methods.find((method) => method.id === state.methodId);
const depositMaximum = (method, account = profile()) => Math.min(method.max, account.remaining ?? method.max);
const usdInput = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usdShort = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 });
const currencyFormatters = Object.fromEntries(
  Object.entries({ USD: "en-US", ZAR: "en-ZA", GBP: "en-GB" }).map(([currency, locale]) => [
    currency, new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "code" })
  ])
);
const money = (currency, minor) => currencyFormatters[currency].format(minor / 100);
const dollars = (minor) => usdShort.format(minor / 100);
const exchangeRate = (currency, rate) => `${money("USD", 100)} = ${money(currency, rate * 100)}`;

function displayAmount(currency, minor) {
  const parts = currencyFormatters[currency].formatToParts(minor / 100);
  const markup = parts.map(({ type, value }) => type === "currency" ? `<span>${value}</span>` : value).join("");
  return `<span class="display-amount">${markup}</span>`;
}

function parseAmount(raw) {
  const value = raw.trim().replace(/[\s\u00a0\u202f]/g, "");
  if (!value) return null;
  let normalized;
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(value)) normalized = value.replace(/,/g, "");
  else if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(value)) normalized = value.replace(/\./g, "").replace(",", ".");
  else if (/^\d+(?:[.,]\d{0,2})?$/.test(value)) normalized = value.replace(",", ".");
  else return null;
  const [whole, fraction = ""] = normalized.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(minor) ? minor : null;
}

function quoteFor() {
  const method = selected();
  const credit = parseAmount(state.amount);
  if (!method || credit === null || credit < method.min || credit > depositMaximum(method)) return null;
  return makeQuote(method, credit, profile().rate, profile().currency);
}

function makeQuote(method, credit, rate, currency) {
  const converted = Math.round(credit * rate);
  return { total: converted + method.fee, fee: method.fee, converted, credit, rate, currency, method };
}

function amountError() {
  const method = selected();
  if (!state.amount.trim()) return "Enter the amount to add in USD.";
  const credit = parseAmount(state.amount);
  if (credit === null) return "Enter an amount with up to two decimal places.";
  if (credit < method.min) return `Enter at least ${money("USD", method.min)} for this method.`;
  if (credit > depositMaximum(method)) {
    return profile().remaining < method.max
      ? `Your remaining account limit is ${money("USD", profile().remaining)}. Enter this amount or less.`
      : `Enter ${money("USD", method.max)} or less for this method.`;
  }
  return "";
}

const primary = (action, text) => `<button class="primary" type="button" data-action="${action}">${text}</button>`;
const secondary = (action, text) => `<button class="secondary" type="button" data-action="${action}">${text}</button>`;
const title = (heading, description) => `<h2 class="app-title" id="screen-title" tabindex="-1">${heading}</h2><p class="app-copy">${description}</p>`;
const info = (kind, illustration, label, content) => `<div class="status-block ${kind}"><span class="icon-wrap">${icon(illustration)}</span><strong>${label}</strong><p>${content}</p></div>`;
const receipt = (rows) => `<dl class="receipt">${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>`;

const methodMarks = { visa: "visa.svg", mastercard: "mastercard.svg", ozow: "ozow.png", skrill: "skrill.svg" };
function promoMarkup() {
  return `<div class="deposit-promo" lang="en" data-banner="dark-rail">
    <span class="promo-orbit-dots" aria-hidden="true"><i></i><i></i></span>
    <strong class="promo-title">Get a 100% deposit bonus</strong>
    <span class="promo-timer"><span>Limited offer! Ends in <b>02:14:55</b></span></span>
    <button class="promo-terms" type="button" data-action="offer-terms" id="offer-terms" aria-label="T&amp;C apply — offer terms and conditions" aria-controls="bonus-terms" aria-expanded="${state.showBonus}">
      <i class="promo-terms-dot" aria-hidden="true"></i><span>T&amp;C apply</span>
      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 8h8"/><path class="promo-toggle-vertical" d="M8 4v8"/></svg>
    </button>
  </div>`;
}

function methodTiles() {
  const { methods, verification } = profile();
  const catalogue = verifiedMethods() ?? methods;
  const showChoices = catalogue.length > 1 || Boolean(verification);
  const availableIds = new Set(methods.map(method => method.id));
  const lockExplanation = verification === "pending" ? "Available after verification is approved." : "Identity verification required.";
  return `<div class="revised-methods" role="${showChoices ? "radiogroup" : "group"}" aria-labelledby="method-label">${catalogue.map(method => {
    const locked = !availableIds.has(method.id);
    const active = !locked && method.id === state.methodId;
    const mark = methodMarks[method.id];
    const wordmark = mark && method.id !== "mastercard";
    const image = mark ? `<img src="./marks/${mark}" alt="">` : icon(method.id === "crypto" ? "coin" : method.icon);
    const indicator = locked ? `<span class="method-lock" aria-hidden="true">${icon("lock")}</span>`
      : showChoices && active ? `<span class="method-check" aria-hidden="true">${icon("check")}</span>` : "";
    const body = `<span class="payment-mark" data-brand="${method.id}" aria-hidden="true">${image}</span><span${wordmark ? ' class="visually-hidden"' : ""}>${method.label}</span>${indicator}`;
    return showChoices ? `<label class="revised-method"><input type="radio" class="visually-hidden" name="payment-method" id="method-${method.id}" value="${method.id}"${active ? " checked" : ""}${locked ? ' disabled aria-describedby="method-lock-reason"' : ""}>${body}</label>`
      : `<div class="revised-method selected" id="method-${method.id}">${body}</div>`;
  }).join("")}</div>${verification ? `<span class="visually-hidden" id="method-lock-reason">${lockExplanation}</span>` : ""}`;
}

const estimateRow = (label, value, className = "") => `<div class="estimate-line ${className}"><dt>${label}</dt><dd>${value}</dd></div>`;

function estimateMarkup(quote) {
  const method = selected();
  const { currency, rate } = profile();
  const heading = '<h3 class="estimate-title" id="estimate-title">Payment estimate</h3>';
  const fee = estimateRow(quote ? "Included fee" : "Fee for this method", money(currency, method.fee));
  const exchange = estimateRow(quote ? "Exchange rate" : "Indicative rate", exchangeRate(currency, rate));
  const arrival = estimateRow("Estimated arrival", method.time);
  if (!quote) {
    const prompt = state.wrong ? "Correct the amount to see your total." : `Enter an amount in USD to see what you’ll pay in ${currency}.`;
    return `${heading}<p class="estimate-prompt">${prompt}</p><dl class="receives-details">${fee}${exchange}${arrival}</dl>`;
  }
  return `${heading}<dl class="bank-currency-flow">
    ${estimateRow("You pay", displayAmount(currency, quote.total), "flow-amount flow-payment")}
    ${fee}${exchange}
    ${estimateRow("Your account gets", displayAmount("USD", quote.credit), "flow-amount flow-credit")}
  </dl><div class="estimate-arrival-note">${icon("clock")}<p><b>Estimated arrival</b> <span>${method.time}</span></p></div>`;
}

function updateAmount() {
  const field = document.querySelector("#amount");
  const hint = document.querySelector("#amount-hint");
  const errorMessage = document.querySelector("#amount-error-text");
  const method = selected();
  const problem = state.wrong ? amountError() : "";
  hint.classList.toggle("error", Boolean(problem));
  hint.classList.toggle("visually-hidden", !problem);
  field.parentElement.classList.toggle("invalid", Boolean(problem));
  field.setAttribute("aria-invalid", String(Boolean(problem)));
  if (errorMessage.textContent !== problem) errorMessage.textContent = problem;
  const maxLabel = `Max: ${dollars(depositMaximum(method))}`;
  document.querySelector("#amount-limits").textContent = problem ? maxLabel : `Min. deposit: ${dollars(method.min)} · ${maxLabel}`;
  const quote = quoteFor();
  document.querySelector("#estimate").innerHTML = estimateMarkup(quote);
  const announcement = document.querySelector("#quote-announcement");
  const quoteText = quote ? `Estimated payment ${money(quote.currency, quote.total)}. Your USD account gets ${money("USD", quote.credit)}.` : "";
  if (announcement.textContent !== quoteText) announcement.textContent = quoteText;
  const amount = parseAmount(state.amount);
  document.querySelector("#use-minimum").hidden = !problem || (amount !== null && amount >= method.min);
  const empty = !state.amount.trim();
  document.querySelector('#app-main [data-action="review"]').disabled = empty;
  document.querySelector("#next-guidance").hidden = !empty;
  for (const chip of document.querySelectorAll(".amount-chip")) chip.toggleAttribute("data-selected", Number(chip.dataset.amount) === amount);
  updateDepositDock();
}

function paymentMethodNotice(illustration, heading, description, actions = "") {
  return `<div class="payment-method-notice"${illustration === "check" ? ' role="status"' : ""}>
    <span class="method-notice-mark" aria-hidden="true">${icon(illustration)}</span>
    <div class="method-notice-copy"><h3>${heading}</h3><p>${description}</p>${actions}</div>
  </div>`;
}

function verificationNotice() {
  if (state.verifiedNotice) return paymentMethodNotice("check", "Identity verified", "Your payment methods and limits have been updated.");
  if (profile().verification === "needed") {
    const method = selected();
    const verifiedMethod = verifiedMethods()?.find(option => option.id === method.id);
    const limits = verifiedMethod ? `<details class="verification-limits"><summary>See ${method.label} limits</summary><dl><div><dt>Maximum now</dt><dd>${money("USD", depositMaximum(method))}</dd></div><div><dt>After verification</dt><dd>${money("USD", depositMaximum(verifiedMethod, profiles[profile().verifiedProfile]))}</dd></div></dl></details>` : "";
    return paymentMethodNotice("lock", "Unlock more payment options", "Verify your identity to use the locked methods and increase your deposit limits.", `
      ${limits}<button class="quiet-button method-notice-action" data-action="verify" type="button">Verify identity</button>`);
  }
  if (profile().verification === "pending") return paymentMethodNotice("clock", "Verification in progress", "You can still deposit with your current method and limit. Locked methods become available once verification is approved.");
  return "";
}

function fundingActions(button) {
  return `<div class="deposit-action"><div class="deposit-dock">${button}</div></div>
    ${secondary("cancel", "Cancel")}
    <p class="payment-processor">Payments are processed by XYZPay Ltd., a third-party provider.</p>`;
}

function amountScreen() {
  const method = selected();
  const eligibilityDemo = phone.dataset.purpose === "eligibility";
  const accountContext = eligibilityDemo ? `<p class="account-context">${profile().currency === "GBP" ? "United Kingdom" : "South Africa"}<span>USD trading account</span></p>` : "";
  const fundingHeader = `<h2 tabindex="-1" id="screen-title" class="visually-hidden">Funding</h2>
    ${accountContext}<div class="revised-promo-space">${promoMarkup()}</div>
    <div class="promo-disclosure" id="bonus-terms"${state.showBonus ? "" : " hidden"}><strong>Offer terms and conditions</strong><p>The bonus is optional. Before you can withdraw bonus funds, your trading volume must reach 30× the bonus amount.</p></div>
    <p class="revised-group" id="method-label">Select payment method</p>`;
  if (!method) {
    if (profile().loadError) return {
      body: fundingHeader + paymentMethodNotice("alert", "Couldn’t load payment methods", "Try again to check the methods and limits for this account.") +
        fundingActions(primary("reload-methods", `${icon("refresh")}<span>Try again</span>`)),
      footer: ""
    };
    if (profile().unavailable) return {
      body: accountContext + title(`${profile().unavailable} is temporarily unavailable`, "Choose another payment method to continue.") +
        `<p class="saved-deposit">Your deposit amount is saved <strong>${money("USD", parseAmount(state.amount))}</strong></p><p class="revised-group" id="method-label">Select payment method</p>${methodTiles()}`,
      footer: secondary("cancel", "Cancel")
    };
    if (profile().verification === "needed") return {
      body: fundingHeader + methodTiles() + paymentMethodNotice("lock", "Verify to make a deposit", "Verify your identity to use these payment methods and see their limits.") +
        fundingActions(primary("verify", `${icon("lock")}<span>Verify identity</span>`)),
      footer: ""
    };
    return { body: title("No payment methods available", "We couldn’t find a payment method for this trading account."), footer: secondary("cancel", "Close funding") };
  }
  const chips = [...new Set([method.min, 10000, 25000, 50000, 100000, depositMaximum(method)])].filter(value => value >= method.min && value <= depositMaximum(method)).slice(0, 4);
  const card = method.route === "card" ? `<section class="revised-card" aria-labelledby="card-label"><h3 class="revised-group" id="card-label">Card details</h3>
    <input class="revised-card-field" aria-label="Card number" placeholder="Card number" readonly>
    <div class="revised-card-row"><input class="revised-card-field" aria-label="Expiry date (MM/YY)" placeholder="MM/YY" readonly><input class="revised-card-field" aria-label="CVV" placeholder="CVV" readonly></div>
    <input class="revised-card-field" aria-label="Name on card" placeholder="Name on card" readonly>
    </section>` : "";
  return { body: fundingHeader + `
    ${methodTiles()}${verificationNotice()}
    <div class="revised-amount">
      <label class="revised-group" for="amount" id="amount-label">Amount</label>
      <div class="amount-panel"><span class="amount-symbol" aria-hidden="true">$</span><input id="amount" type="text" inputmode="decimal" maxlength="18" placeholder="0.00" autocomplete="off" spellcheck="false" aria-labelledby="amount-label currency-code" aria-describedby="amount-hint amount-limits"><span class="currency" id="currency-code">USD</span></div>
      <div class="amount-hints" role="group" aria-label="Suggested amounts">${chips.map(value => `<button class="amount-chip" type="button" data-action="preset" data-amount="${value}" aria-label="Use ${money("USD", value)}">${dollars(value)}</button>`).join("")}</div>
      <div class="amount-meta">
        <p class="field-hint visually-hidden" id="amount-hint" role="status">${icon("alert")}<span id="amount-error-text"></span></p>
        <div class="amount-correction">
          <p class="field-hint" id="amount-limits"></p>
          <button type="button" class="quiet-button" id="use-minimum" data-action="use-minimum" hidden>Use minimum</button>
        </div>
      </div>
      ${profile().remaining < method.max ? `<p class="next-guidance">Remaining account limit: ${money("USD", profile().remaining)}</p>` : ""}
      <p class="next-guidance" id="next-guidance">Enter or choose an amount to continue.</p>
    </div>
    <section class="receives" id="estimate" aria-labelledby="estimate-title"></section>
    ${card}
    <div class="revised-consents">${method.route === "card" ? `<label><input type="checkbox" id="save-card" ${state.saveCardFor === method.id ? "checked" : ""}> Save card for future payments</label>` : ""}
      <label><input type="checkbox" id="bonus-opt-in" ${state.bonus ? "checked" : ""} aria-describedby="bonus-condition"> Yes, I want my 100% bonus!</label>
      <p id="bonus-condition">Bonus funds require a trading volume of 30x the bonus amount before any withdrawal is possible. Full terms in the Bonus Policy.</p></div>
    <p class="visually-hidden" id="quote-announcement" aria-live="polite" aria-atomic="true"></p>
    ${fundingActions(primary("review", "NEXT"))}`, footer: "" };
}

function reviewScreen() {
  const quote = state.quote;
  const next = { transfer: "View bank details", card: "Continue to card approval", bank: "Continue to your bank", wallet: "Continue to payment provider" }[quote.method.route];
  const rows = [["Amount converted", money(quote.currency, quote.converted)], ["Exchange rate", exchangeRate(quote.currency, quote.rate)], ["Payment method", quote.method.label], ["Estimated arrival", quote.method.time]];
  if (state.saveCardFor === quote.method.id) rows.push(["Save card", "Selected"]);
  if (state.bonus) rows.push(["Deposit bonus", "Opted in (demo)"]);
  return { body: title("Review deposit", "Check the amount before you pay.") + `
    <section class="review-summary" aria-labelledby="review-amounts">
      <div class="review-total-heading"><h3 id="review-amounts">Payment summary</h3><button type="button" class="quiet-button" data-action="edit">Edit amount</button></div>
      <dl class="review-values">
        ${estimateRow(`Total you’ll pay <small>Includes ${money(quote.currency, quote.fee)} fee</small>`, displayAmount(quote.currency, quote.total), "review-pay")}
        ${estimateRow("Into your trading account", displayAmount("USD", quote.credit), "review-credit")}
      </dl>
    </section>
    <section class="review-details" aria-labelledby="review-details"><h3 id="review-details">Payment details</h3>${receipt(rows)}</section>`,
  footer: primary("continue", next) };
}

function handoffScreen() {
  const quote = state.quote;
  if (quote.method.route === "transfer") return {
    body: title("Transfer instructions", "Send a transfer from your own bank account using the deposit reference.") +
      info("", "transfer", "Demo bank instructions", "In the app, this screen shows the actual beneficiary and account details. This demo shows a reference only.") +
      receipt([["Transfer amount", money(quote.currency, quote.total)], ["Reference", "DEP-DEMO-01"], ["Estimated arrival", quote.method.time]]),
    footer: primary("sent", "Mark transfer as sent")
  };
  const heading = { card: "Card approval", bank: "Bank approval", wallet: "Payment approval" }[quote.method.route];
  const provider = { card: "your card issuer", bank: "your bank", wallet: "your payment provider" }[quote.method.route];
  return { body: title(heading, `Approve this payment with ${provider}.`) + `
    <section class="approval-summary" aria-labelledby="approval-amount-label">
      <div class="approval-method"><span class="flow-mark" aria-hidden="true">${icon(quote.method.icon)}</span><span>${quote.method.label}</span></div>
      <div class="approval-total"><h3 id="approval-amount-label">Amount to approve</h3>${displayAmount(quote.currency, quote.total)}</div>
    </section>
    <p class="approval-demo">Demo only. No payment will be taken.</p>`,
    footer: primary("sent", "Simulate approval") + secondary("review-back", "Back to review") };
}

function statusScreen() {
  const quote = state.quote;
  const details = receipt([["Requested payment", money(quote.currency, quote.total)], ["Payment method", quote.method.label], ["Reference", state.reference]]);
  if (state.result === "credited") return {
    body: `<div class="deposit-confirmation"><span class="confirmation-mark" aria-hidden="true">${icon("check")}</span>${title("Deposit confirmed", "Your funds are available to trade.")}
      <dl class="confirmation-credit">${estimateRow("Added to your USD account", displayAmount("USD", quote.credit))}</dl></div>` +
      `<section class="confirmation-receipt" aria-labelledby="confirmation-details"><h3 id="confirmation-details">Payment details</h3>${receipt([["Amount paid", money(quote.currency, quote.total)], ["Fee included", money(quote.currency, quote.fee)], ["Payment method", quote.method.label], ["Deposit reference", state.reference]])}</section>`,
    footer: primary("restart", "Done")
  };
  if (state.result === "declined") return {
    body: title("Payment declined", "Your payment provider confirmed that this attempt was declined.") +
      info("error", "alert", "Choose how to continue", profile().methods.length > 1 ? "Use another available method or ask your payment provider for details." : "Contact your payment provider for details. You can return to the deposit screen when ready.") + details,
    footer: primary(profile().methods.length > 1 ? "retry-other" : "edit", profile().methods.length > 1 ? "Choose another method" : "Back to deposit")
  };
  const unknown = state.result === "unknown";
  const progress = unknown
    ? `<div class="payment-check-note"><span class="flow-mark" aria-hidden="true">${icon("clock")}</span><p>Check this deposit’s status before making another payment.</p></div>`
    : `<ol class="payment-progress" aria-label="Deposit progress">
      <li><span class="flow-mark flow-completed" aria-hidden="true">${icon("check")}</span><span><strong>Payment submitted</strong><small>Sent to your payment provider</small></span></li>
      <li aria-current="step"><span class="flow-mark flow-waiting" aria-hidden="true">${icon("clock")}</span><span><strong>Waiting for funds to arrive</strong><small>Estimated arrival · ${quote.method.time}</small></span></li>
    </ol>`;
  return { body: title(unknown ? "Checking payment" : "Payment pending", unknown
    ? "We lost the connection before we could confirm your payment."
    : "We’ll update this status when the funds reach your account.") + progress + details + '<p id="status-update" class="app-copy status-update" role="status"></p>',
    footer: primary("status-check", "Check payment status") };
}

function verifyScreen() {
  return { body: title("Verify your identity", "Your verified profile may unlock additional ways to deposit and higher limits.") +
    info("", "user", "Demo verification", "Use the button below to simulate a successful identity check."),
    footer: primary("verification-complete", "Simulate verification") };
}

function helpScreen() {
  return { body: title("Funding help", "Check the total, fee, exchange rate and estimated arrival before you pay."), footer: secondary("return-help", "Back") };
}

function closedScreen() {
  return { body: title("Deposit cancelled", "You can return to funding when you’re ready."), footer: primary("restart", "Return to Funding") };
}

function render(focus = null) {
  window.clearTimeout(amountValidationTimer);
  const back = { review: ["edit", "Back to funding"], handoff: ["review-back", "Back to review"], verify: ["edit", "Back to funding"], help: ["return-help", "Back"] }[state.phase];
  const left = state.phase === "amount" ? `<button type="button" class="icon-button" data-action="cancel" aria-label="Close funding">${icon("close")}</button>` :
    back ? `<button type="button" class="back-button" data-action="${back[0]}" aria-label="${back[1]}">Back</button>` : "<span></span>";
  const help = state.phase === "amount" ? `<button type="button" class="icon-button" data-action="help" aria-label="Funding help">${icon("help")}</button>` : "<span></span>";
  appTop.innerHTML = `${mockStatus}<div class="revised-bar">${left}<span>Funding</span>${help}</div>`;
  const screen = { amount: amountScreen, review: reviewScreen, handoff: handoffScreen, status: statusScreen, verify: verifyScreen, help: helpScreen, closed: closedScreen }[state.phase]();
  appMain.dataset.screen = state.phase;
  appMain.innerHTML = screen.body;
  appFooter.innerHTML = screen.footer;
  appMain.scrollTop = 0;
  previousDepositScroll = 0;
  appMain.removeAttribute("data-compact-action");
  if (state.phase === "amount" && selected()) {
    document.querySelector("#amount").value = state.amount;
    updateAmount();
  } else if (state.phase === "amount") {
    updateDepositDock();
  }
  if (focus) (document.querySelector(focus) || document.querySelector("#screen-title")).focus({ preventScroll: true });
}

function show(phase, focus = "#screen-title") {
  const changedScreen = state.phase !== phase;
  state.phase = phase;
  render(focus);
  if (changedScreen && phone.getBoundingClientRect().top < 0) {
    phone.scrollIntoView({ block: "start" });
  }
}

function prepareDeposit(amount = "") {
  const unavailable = profile().unavailable;
  Object.assign(state, { amount: unavailable && !amount ? "100.00" : amount, methodId: unavailable ? null : profile().methods[0]?.id, quote: null,
    wrong: false, outcome: null, result: null, reference: null, verifiedNotice: false,
    showBonus: false, saveCardFor: null, bonus: false });
}

function reset(focus = null) {
  prepareDeposit();
  show("amount", focus);
}

let previousDepositScroll = 0;
function updateDepositDock(scrolling = false) {
  const action = appMain.querySelector(".deposit-action");
  if (!action) return;
  const docked = action.getBoundingClientRect().bottom >= appMain.getBoundingClientRect().bottom - 1;
  action.toggleAttribute("data-docked", docked);
  const end = Math.max(0, appMain.scrollHeight - appMain.clientHeight);
  const position = Math.min(end, Math.max(0, appMain.scrollTop));
  if (position <= 2 || position >= end - 2) {
    appMain.removeAttribute("data-compact-action");
    previousDepositScroll = position;
    return;
  }
  const distance = position - previousDepositScroll;
  if (scrolling && Math.abs(distance) >= 3) {
    appMain.toggleAttribute("data-compact-action", distance > 0);
    previousDepositScroll = position;
  }
}

appMain.addEventListener("scroll", () => updateDepositDock(true), { passive: true });

phone.addEventListener("input", (event) => {
  if (event.target.id === "save-card") state.saveCardFor = event.target.checked ? state.methodId : null;
  if (event.target.id === "bonus-opt-in") state.bonus = event.target.checked;
  if (event.target.id !== "amount") return;
  state.amount = event.target.value;
  if (!state.amount.trim() || !amountError()) state.wrong = false;
  window.clearTimeout(amountValidationTimer);
  updateAmount();
  if (state.amount.trim() && !state.wrong) amountValidationTimer = window.setTimeout(validateEditedAmount, 350);
});

phone.addEventListener("change", (event) => {
  const choice = event.target;
  if (choice.name !== "payment-method" || choice.disabled || !choice.checked) return;
  state.saveCardFor = null;
  state.methodId = choice.value;
  state.wrong = state.amount.trim() !== "" && Boolean(amountError());
  show("amount", `#${choice.id}`);
});

function validateEditedAmount() {
  window.clearTimeout(amountValidationTimer);
  if (state.phase !== "amount" || !state.amount.trim()) return;
  state.wrong = Boolean(amountError());
  updateAmount();
}

phone.addEventListener("focusout", (event) => {
  if (event.target.id === "amount") validateEditedAmount();
});

phone.addEventListener("keydown", (event) => {
  if (event.target.id === "amount" && event.key === "Enter") {
    event.preventDefault();
    phone.querySelector('[data-action="review"]').click();
  }
});

phone.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  switch (button.dataset.action) {
    case "preset":
    case "use-minimum": {
      const value = Number(button.dataset.amount ?? selected().min);
      state.amount = usdInput.format(value / 100);
      state.wrong = false;
      const field = document.querySelector("#amount");
      field.value = state.amount;
      updateAmount();
      field.focus({ preventScroll: true });
      break;
    }
    case "offer-terms":
      state.showBonus = !state.showBonus;
      button.setAttribute("aria-expanded", String(state.showBonus));
      document.querySelector("#bonus-terms").hidden = !state.showBonus;
      updateDepositDock();
      break;
    case "cancel": show("closed"); break;
    case "help": show("help"); break;
    case "return-help": show("amount"); break;
    case "review": {
      const quote = quoteFor();
      if (!quote) {
        state.wrong = true;
        updateAmount();
        document.querySelector("#amount").focus();
        break;
      }
      state.quote = quote;
      show("review");
      break;
    }
    case "edit":
      if (state.result === "declined") {
        state.reference = null;
        state.outcome = null;
        state.result = null;
      }
      show("amount");
      break;
    case "continue": show("handoff"); break;
    case "review-back": show("review"); break;
    case "sent":
      if (state.reference) break;
      state.reference = "DEP-DEMO-01";
      state.outcome = "credited";
      state.result = "pending";
      show("status");
      break;
    case "status-check":
      if (state.outcome === "credited") {
        state.result = "credited";
        show("status");
      } else {
        document.querySelector("#status-update").textContent = state.result === "unknown"
          ? "We’re still checking this payment. Your reference stays the same."
          : "Still pending. Your reference stays the same.";
      }
      break;
    case "retry-other":
      state.reference = null;
      state.outcome = null;
      state.quote = null;
      state.result = null;
      show("amount", `#method-${state.methodId}`);
      break;
    case "restart": reset("#screen-title"); break;
    case "reload-methods":
      setEligibilityScenario("za", state.amount);
      document.querySelector("#screen-title").focus({ preventScroll: true });
      break;
    case "verify": show("verify"); break;
    case "verification-complete": {
      const { verification, verifiedProfile } = profile();
      if (verification !== "needed" || !verifiedProfile) break;
      state.profile = verifiedProfile;
      if (phone.dataset.purpose === "eligibility") updateEligibilityControls(verifiedProfile);
      if (!selected()) state.methodId = profile().methods[0]?.id;
      state.verifiedNotice = true;
      state.wrong = state.amount.trim() !== "" && Boolean(amountError());
      show("amount", `#method-${state.methodId}`);
      break;
    }
  }
});

const demoDialog = document.querySelector("#demo-dialog");
const openDemo = document.querySelector("#open-demo");
openDemo.addEventListener("click", () => demoDialog.showModal());
document.querySelector("#close-demo").addEventListener("click", () => demoDialog.close());

demoDialog.addEventListener("click", event => {
  const button = event.target.closest("[data-demo-state]");
  if (!button) return;
  const example = button.dataset.demoState;
  demoDialog.close();
  state.profile = "za";
  prepareDeposit();
  if (example === "default") {
    show("amount");
    return;
  }
  const minimum = selected().min;
  if (example === "minimum") {
    state.amount = usdInput.format(minimum / 200);
    state.wrong = true;
    show("amount", "#amount");
    return;
  }
  state.amount = usdInput.format(minimum / 100);
  state.quote = quoteFor();
  if (example === "review") {
    show("review");
    return;
  }
  state.reference = "DEP-DEMO-01";
  state.outcome = state.result = example;
  show("status");
});

const eligibilityPage = document.querySelector("#methods-panel");
const fundingPage = document.querySelector("#deposit-panel");
const scenarioControl = document.querySelector("#scenario");
const scenarioNote = document.querySelector("#scenario-note");
const scenarios = {
  "za-verify": { amount: "200.00", note: `EFT i Ozow są dostępne do ${money("USD", limitedTransfer.max)}. Kłódka oznacza, że metoda wymaga weryfikacji.` },
  za: { amount: "200.00", note: `Dodatkowe metody i wyższe limity. Dla EFT maksymalna wpłata to ${money("USD", zaTransfer.max)}.` },
  "za-outage": { amount: "100.00", note: "EFT działa w dotychczasowym limicie do końca weryfikacji." },
  "za-blocked": { amount: "", note: "Weryfikacja jest wymagana, żeby wykonać wpłatę." },
  "za-remaining": { amount: "250.00", note: `Do wykorzystania pozostało ${money("USD", profiles["za-remaining"].remaining)}, mimo wyższego limitu metody.` },
  "za-unavailable": { amount: "100.00", note: "Ozow jest niedostępny. Wybierz inną metodę, aby zachować kwotę." },
  "za-methods-error": { amount: "100.00", note: "Użyj Try again, by ponowić pobranie dostępnych metod." },
  gb: { amount: "100.00", note: "Płatność jest w GBP, a rachunek nadal prowadzony w USD." }
};

function updateEligibilityControls(scenario) {
  scenarioControl.value = scenario;
  scenarioNote.textContent = scenarios[scenario].note;
}

function setEligibilityScenario(scenario, amount = scenarios[scenario].amount) {
  state.profile = scenario;
  prepareDeposit(amount);
  state.wrong = Boolean(selected() && state.amount && amountError());
  updateEligibilityControls(scenario);
  show("amount", null);
}

scenarioControl.addEventListener("change", () => setEligibilityScenario(scenarioControl.value));
let fundingSession;
let eligibilitySession;

function showPage(moveFocus = false) {
  const isEligibility = window.location.hash === "#metody-i-limity";
  const wasEligibility = phone.dataset.purpose === "eligibility";
  fundingPage.hidden = isEligibility;
  eligibilityPage.hidden = !isEligibility;
  for (const link of document.querySelectorAll(".client-nav a")) {
    if (link.hash === (isEligibility ? "#metody-i-limity" : "#wplata")) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (isEligibility && !wasEligibility) {
    fundingSession = { ...state };
    phone.dataset.purpose = "eligibility";
    if (eligibilitySession) {
      Object.assign(state, eligibilitySession);
      updateEligibilityControls(state.profile);
      render();
    } else {
      setEligibilityScenario("za-verify");
    }
  } else if (!isEligibility && wasEligibility) {
    eligibilitySession = { ...state };
    delete phone.dataset.purpose;
    Object.assign(state, fundingSession);
    render();
  }
  if (moveFocus) {
    window.scrollTo(0, 0);
    document.querySelector(isEligibility ? "#eligibility-title" : "#deposit-title").focus({ preventScroll: true });
  }
}
window.addEventListener("hashchange", () => showPage(true));

const clientMain = document.querySelector(".client-main");
const rail = document.querySelector(".client-rail");
const stage = document.querySelector(".client-stage");
const device = document.querySelector("#device-mock");
const deviceSlot = document.querySelector("#device-slot");
const stackedView = window.matchMedia("(max-width: 700px)");

function fitDevice() {
  const layout = getComputedStyle(clientMain);
  const verticalPadding = parseFloat(layout.paddingTop) + parseFloat(layout.paddingBottom);
  const controlsHeight = stackedView.matches ? rail.offsetHeight + parseFloat(layout.rowGap) : 0;
  const availableHeight = document.documentElement.clientHeight - verticalPadding - controlsHeight;
  const scale = Math.min(1, stage.clientWidth / device.offsetWidth, Math.max(.62, availableHeight / device.offsetHeight));
  deviceSlot.style.setProperty("--device-scale", String(scale));
  updateDepositDock();
}

render();
showPage();
fitDevice();
window.addEventListener("resize", fitDevice, { passive: true });
const deviceObserver = new ResizeObserver(fitDevice);
deviceObserver.observe(stage);
deviceObserver.observe(rail);
