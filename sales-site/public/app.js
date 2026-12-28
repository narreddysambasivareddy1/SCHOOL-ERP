(function () {
  "use strict";
  var cfg = window.SALES_CONFIG || {};
  // Empty apiBase = same address as this page (the Docker setup proxies /api). On a server where the ERP has its own
  // address, config.js sets apiBase to it.
  var API = String(cfg.apiBase || "").replace(/\/+$/, "") + "/api/public/sales/demo-requests";
  var $ = function (s) { return document.querySelector(s); };

  // Sign-in links point at the ERP.
  var appUrl = String(cfg.appUrl || (location.protocol + "//" + location.hostname + ":8380")).replace(/\/+$/, "");
  Array.prototype.forEach.call(document.querySelectorAll("[data-app]"), function (a) {
    a.href = appUrl + a.getAttribute("data-app");
  });
  $("#year").textContent = new Date().getFullYear();

  // Contact lines come from config.js; empty values stay hidden.
  var list = $("#contact-list");
  function line(icon, text, href) {
    var d = document.createElement("div");
    d.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-' + icon + '"/></svg> ';
    var node = document.createElement(href ? "a" : "span");
    node.textContent = text;
    if (href) { node.href = href; node.style.color = "inherit"; }
    d.appendChild(node);
    list.appendChild(d);
  }
  if (cfg.contactEmail) line("mail", cfg.contactEmail, "mailto:" + cfg.contactEmail);
  if (cfg.contactPhone) line("phone", cfg.contactPhone, "tel:" + String(cfg.contactPhone).replace(/[^+\d]/g, ""));
  if (cfg.contactNote) line("pin", cfg.contactNote);

  var form = $("#demo-form");
  var stepDetails = $("#step-details"), stepCode = $("#step-code"), stepDone = $("#step-done");
  var errBox = $("#demo-error"), sendBtn = $("#send-btn"), verifyBtn = $("#verify-btn"), resendBtn = $("#resend-btn");
  var challengeId = null, timer = null, busy = false;

  function showError(msg) { errBox.textContent = msg; errBox.hidden = !msg; }
  function field(n) { return form.elements[n]; }

  function post(path, body) {
    return fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok, status: r.status, data: data }; });
      });
  }

  function startCooldown(seconds) {
    clearInterval(timer);
    var left = seconds;
    resendBtn.disabled = true;
    function tick() {
      resendBtn.textContent = left > 0 ? "Send a new code in " + left + "s" : "Send a new code";
      if (left <= 0) { resendBtn.disabled = false; clearInterval(timer); }
      left--;
    }
    tick();
    timer = setInterval(tick, 1000);
  }

  function validateDetails() {
    var ok = true;
    ["contactName", "schoolName", "phone", "email"].forEach(function (n) {
      var el = field(n), bad = !el.value.trim() || (n === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(el.value.trim()));
      el.setAttribute("aria-invalid", bad ? "true" : "false");
      if (bad) ok = false;
    });
    if (!ok) { showError("Please fill your name, school name, a valid mobile number and a valid email."); return false; }
    if (!field("consent").checked) { showError("Please tick the consent box so we can contact you."); return false; }
    return true;
  }

  function requestCode(isResend) {
    if (busy) return;
    showError("");
    if (!isResend && !validateDetails()) return;
    busy = true; sendBtn.disabled = true; resendBtn.disabled = true;
    var students = field("studentCount").value.trim();
    post("/otp", {
      contactName: field("contactName").value, schoolName: field("schoolName").value,
      phone: field("phone").value, email: field("email").value,
      studentCount: students === "" ? null : parseInt(students, 10),
      notes: field("notes").value, hp: field("hp").value
    }).then(function (res) {
      busy = false; sendBtn.disabled = false;
      if (!res.ok) {
        var wait = res.data && res.data.retryAfterSeconds;
        showError((res.data && res.data.error) || "Could not send the code. Please try again.");
        if (isResend) startCooldown(wait || 30);
        return;
      }
      challengeId = res.data.challengeId;
      stepDetails.hidden = true; stepCode.hidden = false;
      var demo = $("#demo-code");
      if (res.data.sandboxOtp) { demo.hidden = false; demo.innerHTML = "Demo mode · your code is <b></b>"; demo.querySelector("b").textContent = res.data.sandboxOtp; }
      else demo.hidden = true;
      $("#code-hint").textContent = res.data.message || "Enter the 6-digit code we sent you.";
      field("otp").value = ""; field("otp").focus();
      startCooldown(30);
    }).catch(function () {
      busy = false; sendBtn.disabled = false;
      showError("Could not reach the server. Please check your connection and try again.");
    });
  }

  function verify() {
    if (busy) return;
    showError("");
    var code = field("otp").value.trim();
    if (!/^\d{6}$/.test(code)) { showError("Enter the 6-digit code."); return; }
    busy = true; verifyBtn.disabled = true;
    post("/otp/verify", { challengeId: challengeId, otp: code }).then(function (res) {
      busy = false; verifyBtn.disabled = false;
      if (!res.ok) { showError((res.data && res.data.error) || "Could not verify the code. Please try again."); return; }
      clearInterval(timer);
      stepCode.hidden = true; stepDone.hidden = false;
      $("#done-text").textContent = res.data.message || "Thank you. Our team will contact you shortly.";
      stepDone.focus();
    }).catch(function () {
      busy = false; verifyBtn.disabled = false;
      showError("Could not reach the server. Please check your connection and try again.");
    });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!stepDetails.hidden) requestCode(false); else if (!stepCode.hidden) verify();
  });
  resendBtn.addEventListener("click", function () { requestCode(true); });
  $("#edit-btn").addEventListener("click", function () {
    clearInterval(timer); stepCode.hidden = true; stepDetails.hidden = false; showError(""); challengeId = null;
  });
})();
