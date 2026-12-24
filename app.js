
/* =========================================
   CLEANPULSE HOUSEKEEPING
   Main Application JavaScript
   ========================================= */

(() => {
  "use strict";

  const CONFIG = window.CLEANPULSE_CONFIG || {};
  const SUPABASE_URL = CONFIG.SUPABASE_URL;
  const SUPABASE_KEY = CONFIG.SUPABASE_ANON_KEY;

  const DB_READY =
    typeof window.supabase !== "undefined" &&
    SUPABASE_URL?.startsWith("https://") &&
    SUPABASE_KEY?.length > 20;

  const db = DB_READY
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

  let currentUser = null;
  let customerRewardWallet = { points_balance: 0, total_earned: 0 };
  let customerRewardDiscountCap = 10;
  let customerWelcomeCoupon = null;
  let customerHasBookings = false;
  let isAdmin = false;
  let plans = [];
  let adminCustomers = [];
  let adminCoupons = [];
  let settings = {
    business_name: "Deba Cleaning Service",
    phone: "+91 7477569655",
    whatsapp: "+917477569655",
    email: "cleanpulsehousekeeping@gmail.com",
    address: "2 No Kalighat Road, Cooch Behar, West Bengal",
    theme_before_login: "midnight-gold",
    theme_after_login: "ocean-teal"
  };

  const $ = (id) => document.getElementById(id);

  const show = (id) => $(id)?.classList.remove("hidden");
  const hide = (id) => $(id)?.classList.add("hidden");

  const message = (id, text, error = false) => {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.style.color = error ? "#c62828" : "#16804a";
  };

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  const digits = (value) => String(value || "").replace(/\D/g, "");

  const notify = (text) => {
    const toast = $("toast");
    if (toast) {
      toast.textContent = text;
      toast.classList.add("show");
      setTimeout(() => toast.classList.remove("show"), 3000);
    } else {
      alert(text);
    }
  };

  const formValues = (form) =>
    Object.fromEntries(new FormData(form).entries());

  const whatsappURL = () =>
    "https://wa.me/" + digits(settings.whatsapp || settings.phone);

  const money = (value) =>
    "₹" + Number(value || 0).toLocaleString("en-IN");

  function setLink(id, url, text) {
    const el = $(id);
    if (!el) return;
    if (url) el.href = url;
    if (text !== undefined) {
      const valueEl = el.querySelector(".contact-copy strong");
      if (valueEl) valueEl.textContent = text;
      else el.textContent = text;
    }
  }

  /* =========================================
     SITE SETTINGS
     ========================================= */

  function applySettings() {
    const phone = settings.phone || "";
    const email = settings.email || "";
    const address = settings.address || "";

    setLink("heroCall", "tel:" + digits(phone));
    setLink("headerCall", "tel:" + digits(phone));
    setLink("contactPhone", "tel:" + digits(phone), phone);
    setLink("contactWhatsApp", whatsappURL());
    setLink("contactEmail", "mailto:" + email, email);

    const addressEl = $("contactAddress");
    if (addressEl) addressEl.textContent = address;

    document.querySelectorAll(".whatsapp-link").forEach((link) => {
      link.href = whatsappURL();
      link.target = "_blank";
      link.rel = "noopener";
    });

    const floating = $("floatingWhatsApp");
    if (floating) {
      floating.href = whatsappURL();
      floating.target = "_blank";
      floating.rel = "noopener";
    }

    document.querySelectorAll("[data-business-name]").forEach((el) => {
      el.textContent = settings.business_name || "Deba Cleaning Service";
    });
  }

  const SITE_THEMES = {
    "midnight-gold": { bg:"#08131b", panel:"#111f27", heading:"#fff3d6", body:"#c2cbd0", accent:"#edc66d", accent2:"#67e5df", priceBg:"#f5d98f", priceText:"#10212a", logoStart:"#fff1ca", logoEnd:"#67e5df" },
    "ocean-teal": { bg:"#06191d", panel:"#10282c", heading:"#e4fffb", body:"#b9d9d5", accent:"#58dfd1", accent2:"#9cece4", priceBg:"#c5f6ee", priceText:"#092b2d", logoStart:"#e4fffb", logoEnd:"#58dfd1" },
    "royal-violet": { bg:"#100d20", panel:"#201a34", heading:"#f5edff", body:"#cec4e1", accent:"#c8a6ff", accent2:"#8ecbff", priceBg:"#eadfff", priceText:"#28183d", logoStart:"#f5edff", logoEnd:"#c8a6ff" },
    emerald: { bg:"#081a15", panel:"#122b21", heading:"#eaffef", body:"#c1d9c8", accent:"#8de0aa", accent2:"#b4ebc7", priceBg:"#d8f8e1", priceText:"#103724", logoStart:"#eaffef", logoEnd:"#8de0aa" },
    rose: { bg:"#1b1018", panel:"#2a1b25", heading:"#fff0f5", body:"#ddc6d0", accent:"#f0a9c4", accent2:"#ffd3a8", priceBg:"#ffe2ec", priceText:"#421d30", logoStart:"#fff0f5", logoEnd:"#f0a9c4" }
  };

  function applySiteTheme() {
    const key = currentUser ? (settings.theme_after_login || "ocean-teal") : (settings.theme_before_login || "midnight-gold");
    const theme = SITE_THEMES[key] || SITE_THEMES["midnight-gold"];
    document.body.dataset.siteTheme = key;
    Object.entries({
      "--cp-bg":theme.bg, "--cp-panel":theme.panel, "--cp-heading":theme.heading,
      "--cp-body":theme.body, "--cp-accent":theme.accent, "--cp-accent-2":theme.accent2,
      "--cp-price-bg":theme.priceBg, "--cp-price-text":theme.priceText,
      "--cp-logo-start":theme.logoStart, "--cp-logo-end":theme.logoEnd
    }).forEach(([name,value]) => document.body.style.setProperty(name,value));
  }

  function setCustomerLoginDecoration(visible) {
    // The lamp belongs only to the login screen; the signed-in dashboard gets the mini game.
    document.querySelector(".login-heading")?.classList.toggle("hidden", !visible);
    const loginLamp = document.querySelector("#customer .login-layout > .login-art");
    loginLamp?.classList.toggle("hidden", !visible);
    $("memberMiniGame")?.classList.toggle("hidden", visible);
  }

  async function loadSettings() {
    if (!db) {
      applySettings();
      applySiteTheme();
      return;
    }

    const { data, error } = await db
      .from("site_settings")
      .select("key,value");

    if (error) {
      console.warn("Settings:", error.message);
      applySettings();
      applySiteTheme();
      return;
    }

    (data || []).forEach((item) => {
      if (item.key) settings[item.key] = item.value;
    });

    applySettings();
    applySiteTheme();
  }

  /* =========================================
     PRICING / PUBLIC PLANS
     ========================================= */

  async function loadPlans() {
    if (!db || !currentUser) {
      renderPlans();
      return;
    }

    const { data, error } = await db
      .from("pricing_plans")
      .select("*")
      .eq("active", true)
      .order("sort_order", { ascending: true });

    if (error) {
      console.error("Pricing:", error.message);
      return;
    }

    plans = data || [];
    renderPlans();
    updateBookingBillPreview();
  }

  function renderPlans() {
    const host = $("plans");
    if (!host) return;

    // Never expose service names, prices or booking options to signed-out visitors.
    if (!currentUser) {
      host.innerHTML = `<div class="plans-locked"><span class="lock-mark">⌑</span><strong>Members-only pricing</strong><p>Log in or create a Deba Cleaning Service account to unlock all service plans and prices.</p><a class="btn btn-primary" href="#customer">Login / Sign Up</a></div>`;
      const bookingSelect = $("bookingPlan");
      if (bookingSelect) bookingSelect.innerHTML = '<option value="">Log in to view plans</option>';
      return;
    }

    if (!plans.length) {
      host.innerHTML =
        '<p class="muted">No active plans are available right now. Please contact us.</p>';
    } else {
      host.innerHTML = plans.map((plan) => `
        <article class="plan-card">
          <span class="eyebrow">CLEANPULSE SERVICE</span>
          <h3>${escapeHTML(plan.name)}</h3>
          <p>${escapeHTML(plan.description || "")}</p>
          <div class="price">
            ${escapeHTML(plan.price_label || money(plan.price))}
          </div>
          <div class="rate">${escapeHTML(plan.unit || "Rate as discussed")}</div>
          <a class="btn btn-primary" href="#booking"
             data-select-plan="${escapeHTML(plan.id)}">
             Book this plan
          </a>
        </article>
      `).join("");
    }

    const options = plans.map((plan) => `
      <option value="${escapeHTML(plan.id)}">
        ${escapeHTML(plan.name)}
      </option>
    `).join("");

    const bookingSelect = $("bookingPlan");
    if (bookingSelect) {
      bookingSelect.innerHTML =
        '<option value="">Select a plan</option>' + options;
    }

    const inquirySelect =
      $("inquiryPlan") ||
      document.querySelector("#inquiryForm [name='plan']");

    if (inquirySelect) {
      inquirySelect.innerHTML =
        '<option value="">Select a service</option>' + options;
    }
    updateBookingBillPreview();
  }

  document.addEventListener("click", (event) => {
    const planLink = event.target.closest("[data-select-plan]");
    if (!planLink) return;

    const id = planLink.dataset.selectPlan;

    setTimeout(() => {
      if ($("bookingPlan")) $("bookingPlan").value = id;
      if ($("inquiryPlan")) $("inquiryPlan").value = id;
    }, 100);
  });

  /* =========================================
     CUSTOMER INQUIRY
     ========================================= */

  async function submitInquiry(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const v = formValues(form);

    if (!db) {
      message("inquiryMsg", "Database connection is not ready.", true);
      return;
    }
    if (v.website) {
      // Honeypot: silently reject basic automated form submissions.
      form.reset();
      return;
    }
    const inquiryPhoneDigits = digits(v.phone || v.inquiryPhone || "");
    if (inquiryPhoneDigits.length !== 10 || !/^[6-9]/.test(inquiryPhoneDigits)) {
      message("inquiryMsg", "Please enter a valid 10-digit Indian mobile number.", true);
      return;
    }
    if (String(v.name || v.inquiryName || "").trim().length < 2 ||
        String(v.address || v.inquiryAddress || "").trim().length < 5) {
      message("inquiryMsg", "Please enter your name and a complete address.", true);
      return;
    }

    if (!currentUser || isAdmin) {
      message("inquiryMsg", "Please log in with your customer account before sending an inquiry.", true);
      $("customer")?.scrollIntoView({ behavior: "smooth" });
      $("customerEmail")?.focus();
      return;
    }

    message("inquiryMsg", "Sending your enquiry...");

    const inquiry = {
      name: v.name || v.inquiryName || "",
      phone: v.phone || v.inquiryPhone || "",
      email: v.email || v.inquiryEmail || null,
      plan_id: v.plan || v.inquiryPlan || null,
      address: v.address || v.inquiryAddress || null,
      notes: v.notes || v.inquiryNotes || null
    };

    const { error } = await db.from("inquiries").insert(inquiry);

    if (error) {
      message("inquiryMsg", error.message, true);
      return;
    }

    // Send the notification securely from the Supabase Edge Function.
    const selectedPlan = plans.find((plan) => String(plan.id) === String(inquiry.plan_id));
    const { error: notifyError } = await db.functions.invoke("notify-inquiry", {
      body: {
        name: inquiry.name,
        phone: inquiry.phone,
        email: inquiry.email,
        plan: selectedPlan?.name || inquiry.plan_id || "",
        address: inquiry.address,
        notes: inquiry.notes
      }
    });

    if (notifyError) {
      console.error("Inquiry saved, but email notification failed:", notifyError);
      message("inquiryMsg", "Your enquiry was received, but the email notification could not be sent. Please contact us directly.", true);
    } else {
      message("Thank you! Your enquiry has been received.");
    }

    form.reset();
  }

  /* =========================================
     CUSTOMER AUTHENTICATION
     ========================================= */

  function setAuthMode(mode) {
    const signup = mode === "signup";
    document.querySelectorAll(".signup-only").forEach((field) => { field.style.display = signup ? "" : "none"; });
    const create = $("createAccountBtn");
    const login = $("loginBtn");
    const forgot = $("forgotPasswordBtn");
    if (create) create.style.display = signup ? "" : "none";
    if (login) login.style.display = signup ? "none" : "";
    if (forgot) forgot.style.display = signup ? "none" : "";
    if (signup) {
      hide("forgotPasswordMsg");
      hide("sendResetEmailBtn");
      hide("passwordRecoveryBox");
    }
    $("showLoginTab")?.classList.toggle("active", !signup);
    $("showSignupTab")?.classList.toggle("active", signup);
    message("authMsg", "");
  }

  async function customerSignup(event) {
    event.preventDefault();

    if (!db) {
      message("authMsg", "Database is not connected.", true);
      return;
    }

    const v = formValues(event.currentTarget);

    const name = v.customerName || v.full_name || "";
    const phone = v.customerPhone || v.phone || "";
    const email = v.customerEmail || v.email || "";
    const password = v.customerPassword || v.password || "";

    if (!email || !password) {
      message("authMsg", "Enter your email and password.", true);
      return;
    }

    message("authMsg", "Creating your account...");

    const { data, error } = await db.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: "https://cleanpulsehousekeeping-cpu.github.io/cleanpulse-housekeeping/",
        data: {
          full_name: name,
          phone,
          referral_code: String(v.referral_code || new URLSearchParams(window.location.search).get("ref") || "").trim().toUpperCase()
        }
      }
    });

    if (error) {
      message("authMsg", error.message, true);
      if (/already registered|email not confirmed|rate limit/i.test(error.message || "")) {
        show("resendConfirmationBtn");
      }
      return;
    }

    if (data.session) {
      hide("resendConfirmationBtn");
      message("authMsg", "Account created successfully.");
      await refreshAuth();
    } else {
      show("resendConfirmationBtn");
      message("authMsg", "Account created. Check your email to confirm it. If it does not arrive, use the button below.");
    }
  }

  /* =========================================
     RESEND SIGNUP CONFIRMATION EMAIL
     ========================================= */

  const RESEND_COOLDOWN_SECONDS = 60;
  const RESEND_COOLDOWN_KEY = "cleanpulse-confirmation-resend-v1";
  let resendCountdownTimer = null;

  function getResendCooldown(email) {
    try {
      const saved = JSON.parse(localStorage.getItem(RESEND_COOLDOWN_KEY) || "{}");
      const until = Number(saved[String(email || "").trim().toLowerCase()] || 0);
      return Math.max(0, Math.ceil((until - Date.now()) / 1000));
    } catch (_) {
      return 0;
    }
  }

  function startResendCooldown(email, persist = true) {
    const key = String(email || "").trim().toLowerCase();
    if (persist) {
      const until = Date.now() + RESEND_COOLDOWN_SECONDS * 1000;
      try {
        const saved = JSON.parse(localStorage.getItem(RESEND_COOLDOWN_KEY) || "{}");
        saved[key] = until;
        localStorage.setItem(RESEND_COOLDOWN_KEY, JSON.stringify(saved));
      } catch (_) {}
    }

    const button = $("resendConfirmationBtn");
    if (!button) return;
    button.disabled = true;
    if (resendCountdownTimer) clearInterval(resendCountdownTimer);

    const update = () => {
      const remaining = getResendCooldown(key);
      if (remaining <= 0) {
        clearInterval(resendCountdownTimer);
        resendCountdownTimer = null;
        button.disabled = false;
        button.textContent = "Resend Confirmation Email";
        return;
      }
      button.textContent = "Resend available in " + remaining + "s";
    };
    update();
    resendCountdownTimer = setInterval(update, 1000);
  }

  function restoreResendCooldown() {
    const email = $("customerEmail")?.value || "";
    const button = $("resendConfirmationBtn");
    if (!button || !email) return;
    const remaining = getResendCooldown(email);
    if (remaining > 0) startResendCooldown(email, false);
  }

  async function resendConfirmationEmail() {
    if (!db) {
      message("authMsg", "Database connection is not ready.", true);
      return;
    }
    const email = String($("customerEmail")?.value || "").trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      message("authMsg", "Enter the same valid email address you used to sign up.", true);
      $("customerEmail")?.focus();
      return;
    }
    const remaining = getResendCooldown(email);
    if (remaining > 0) {
      message("authMsg", "Please wait " + remaining + " second(s) before requesting another confirmation email.", true);
      startResendCooldown(email);
      return;
    }

    const button = $("resendConfirmationBtn");
    if (button) button.disabled = true;
    startResendCooldown(email);
    message("authMsg", "Requesting a new confirmation email...");

    const { error } = await db.auth.resend({
      type: "signup",
      email,
      options: {
        emailRedirectTo: "https://cleanpulsehousekeeping-cpu.github.io/cleanpulse-housekeeping/"
      }
    });

    if (error) {
      message("authMsg", "Could not resend confirmation email: " + error.message, true);
      return;
    }
    message("authMsg", "Confirmation email requested. Check your Inbox and Spam folder.");
  }

  /* PASSWORD RESET FLOW */
  async function requestPasswordReset() {
    const email = String($("customerEmail")?.value || "").trim();
    if (!email || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
      message("forgotPasswordMsg", "Enter your registered email address first.", true);
      show("forgotPasswordMsg");
      $("customerEmail")?.focus();
      return;
    }
    if (!db) { message("forgotPasswordMsg", "Database is not connected.", true); show("forgotPasswordMsg"); return; }
    const button = $("sendResetEmailBtn");
    if (button) { button.disabled = true; button.textContent = "Sending..."; }
    message("forgotPasswordMsg", "Sending password reset link...");
    show("forgotPasswordMsg");
    const redirectTo = window.location.origin + window.location.pathname + "#customer";
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo });
    if (button) { button.disabled = false; button.textContent = "Send Password Reset Link"; }
    if (error) {
      message("forgotPasswordMsg", "Could not send reset email: " + error.message, true);
      return;
    }
    message("forgotPasswordMsg", "Password reset link sent. Check your Inbox and Spam folder.");
  }

  async function saveRecoveredPassword() {
    const password = String($("newCustomerPassword")?.value || "");
    if (password.length < 6) {
      message("passwordRecoveryMsg", "Password must be at least 6 characters.", true);
      return;
    }
    const button = $("saveNewPasswordBtn");
    if (button) { button.disabled = true; button.textContent = "Updating..."; }
    const { error } = await db.auth.updateUser({ password });
    if (button) { button.disabled = false; button.textContent = "Update Password"; }
    if (error) {
      message("passwordRecoveryMsg", "Could not update password: " + error.message, true);
      return;
    }
    $("newCustomerPassword").value = "";
    hide("passwordRecoveryBox");
    message("authMsg", "Password updated successfully. You can now log in with your new password.");
    await db.auth.signOut();
    currentUser = null;
    isAdmin = false;
    show("customerAuthBox");
    setAuthMode("login");
  }

  /* =========================================
     LOGIN RATE LIMIT / ESCALATING WAIT
     ========================================= */

  const AUTH_LOCK_KEY = "cleanpulse-auth-lock-v1";
  const AUTH_WAIT_SECONDS = [10, 30, 60, 300, 900];

  function readAuthLock(email) {
    const key = String(email || "").trim().toLowerCase();
    if (!key) return { attempts: 0, until: 0 };
    try {
      const all = JSON.parse(localStorage.getItem(AUTH_LOCK_KEY) || "{}");
      const item = all[key] || { attempts: 0, until: 0 };
      return {
        attempts: Math.max(0, Number(item.attempts) || 0),
        until: Math.max(0, Number(item.until) || 0)
      };
    } catch (_) {
      return { attempts: 0, until: 0 };
    }
  }

  function authWaitRemaining(email) {
    return Math.max(0, readAuthLock(email).until - Date.now());
  }

  function recordAuthFailure(email) {
    const key = String(email || "").trim().toLowerCase();
    if (!key) return 0;
    const previous = readAuthLock(key);
    const attempts = previous.attempts + 1;
    const seconds = AUTH_WAIT_SECONDS[Math.min(attempts - 1, AUTH_WAIT_SECONDS.length - 1)];
    try {
      const all = JSON.parse(localStorage.getItem(AUTH_LOCK_KEY) || "{}");
      all[key] = { attempts, until: Date.now() + seconds * 1000 };
      localStorage.setItem(AUTH_LOCK_KEY, JSON.stringify(all));
    } catch (_) {}
    return seconds;
  }

  function clearAuthFailures(email) {
    const key = String(email || "").trim().toLowerCase();
    if (!key) return;
    try {
      const all = JSON.parse(localStorage.getItem(AUTH_LOCK_KEY) || "{}");
      delete all[key];
      localStorage.setItem(AUTH_LOCK_KEY, JSON.stringify(all));
    } catch (_) {}
  }

  function isCredentialFailure(error) {
    const msg = String(error?.message || "").toLowerCase();
    return /invalid login credentials|invalid password|email or password|invalid email or password/.test(msg);
  }

  function showAuthWait(targetId, remainingMs) {
    const seconds = Math.max(1, Math.ceil(remainingMs / 1000));
    message(targetId, "Too many incorrect attempts. Please wait " + seconds + " second(s) before trying again.", true);
  }

  async function customerLogin() {
    if (!db) {
      message("authMsg", "Database is not connected.", true);
      return;
    }

    const form = $("authForm");
    if (!form) return;

    const v = formValues(form);
    const email = v.customerEmail || v.email || "";
    const password = v.customerPassword || v.password || "";

    if (!email || !password) {
      message("authMsg", "Enter your email and password.", true);
      return;
    }

    const remaining = authWaitRemaining(email);
    if (remaining > 0) {
      showAuthWait("authMsg", remaining);
      return;
    }

    message("authMsg", "Logging in...");

    const { error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      if (/email not confirmed/i.test(error.message || "")) show("resendConfirmationBtn");
      if (isCredentialFailure(error)) {
        const waitSeconds = recordAuthFailure(email);
        message("authMsg", error.message + " Next attempt allowed after " + waitSeconds + " second(s).", true);
      } else {
        message("authMsg", error.message, true);
      }
      return;
    }

    clearAuthFailures(email);
    hide("resendConfirmationBtn");
    message("authMsg", "Login successful.");
    await refreshAuth();
  }

  async function googleLogin() {
    if (!db) {
      message("authMsg", "Database is not connected.", true);
      return;
    }

    const button = $("googleLoginBtn");
    if (button) {
      button.disabled = true;
      button.textContent = "Connecting...";
    }

    message("authMsg", "Redirecting to Google...");

    const { error } = await db.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin + window.location.pathname
      }
    });

    if (error) {
      message("authMsg", error.message, true);
      if (button) {
        button.disabled = false;
        button.textContent = "Continue with Google";
      }
    }
  }

  async function logout() {
    if (!db) return;

    const { error } = await db.auth.signOut();

    if (error) {
      notify(error.message);
      return;
    }

    currentUser = null;
    isAdmin = false;
    hide("resendConfirmationBtn");
    hide("customerDash");
    hide("booking");
    hide("adminDashboard");
    show("customer");
    setCustomerLoginDecoration(true);
    show("customerAuthBox");
    show("adminLoginBox");
    applySiteTheme();
    const plansLink = $("heroPlansLink");
    if (plansLink) { plansLink.textContent = "Login to View Plans"; plansLink.href = "#customer"; }
    renderPlans();

    notify("Logged out successfully.");
  }

  /* =========================================
     AUTH STATE / ADMIN SECURITY
     ========================================= */

  async function refreshAuth() {
    if (!db) return;

    const { data, error } = await db.auth.getUser();

    if (error) {
      console.warn(error.message);
      return;
    }

    currentUser = data.user || null;
    isAdmin = currentUser?.app_metadata?.role === "admin";
    if (currentUser && !isAdmin && currentUser.user_metadata?.referral_code) {
      const { error: referralError } = await db.rpc("cp_claim_referral", { p_referral_code: String(currentUser.user_metadata.referral_code).toUpperCase() });
      if (referralError && !/already|invalid|self/i.test(referralError.message)) console.warn("Referral claim:", referralError.message);
    }
    applySiteTheme();

    // Admin panel remains hidden unless role is verified.
    hide("adminDashboard");
    hide("customerDash");
    hide("booking");

    if (!currentUser) {
      show("customer");
      setCustomerLoginDecoration(true);
      show("customerAuthBox");
      show("adminLoginBox");
      const plansLink = $("heroPlansLink");
      if (plansLink) { plansLink.textContent = "Login to View Plans"; plansLink.href = "#customer"; }
      renderPlans();
      return;
    }

    // Keep the customer area available for its dashboard; hide only the login artwork.
    const plansLink = $("heroPlansLink");
    if (plansLink) { plansLink.textContent = "View Service Plans"; plansLink.href = "#pricing"; }

    // Prefill customer contact fields from the signed-in account.
    const accountName = currentUser.user_metadata?.full_name || currentUser.user_metadata?.name || "";
    const accountPhone = currentUser.user_metadata?.phone || "";
    if ($("bookingPhone") && accountPhone) $("bookingPhone").value = accountPhone;
    if ($("inquiryName") && accountName) $("inquiryName").value = accountName;
    if ($("inquiryPhone") && accountPhone) $("inquiryPhone").value = accountPhone;
    if ($("inquiryEmail") && currentUser.email) $("inquiryEmail").value = currentUser.email;

    if (isAdmin) {
      hide("customer");
      hide("customerAuthBox");
      hide("adminLoginBox");
      hide("customerDash");
      show("adminDashboard");
      await loadAdmin();
    } else {
      show("customer");
      setCustomerLoginDecoration(false);
      hide("adminDashboard");
      hide("adminLoginBox");
      hide("customerAuthBox");
      show("customerDash");
      await loadPlans();
      show("booking");
      await loadCustomer();
    }
  }

  async function adminLogin(event) {
    event.preventDefault();

    if (!db) {
      message("adminMsg", "Database is not connected.", true);
      return;
    }

    const v = formValues(event.currentTarget);
    const adminEmail = String(v.adminEmail || "").trim();

    const remaining = authWaitRemaining(adminEmail);
    if (remaining > 0) {
      showAuthWait("adminMsg", remaining);
      return;
    }

    message("adminMsg", "Checking admin account...");

    const { error } = await db.auth.signInWithPassword({
      email: adminEmail,
      password: v.adminPassword
    });

    if (error) {
      if (isCredentialFailure(error)) {
        const waitSeconds = recordAuthFailure(adminEmail);
        message("adminMsg", error.message + " Next attempt allowed after " + waitSeconds + " second(s).", true);
      } else {
        message("adminMsg", error.message, true);
      }
      return;
    }

    clearAuthFailures(adminEmail);
    const { data } = await db.auth.getUser();
    const account = data.user;

    if (account?.app_metadata?.role !== "admin") {
      await db.auth.signOut();
      currentUser = null;
      isAdmin = false;
      message("adminMsg", "Access denied. This account is not an Admin.", true);
      hide("adminDashboard");
      show("adminLoginBox");
      return;
    }

    currentUser = account;
    isAdmin = true;

    hide("adminLoginBox");
    show("adminDashboard");

    message("adminMsg", "Admin login successful.");
    await loadAdmin();
  }

  /* =========================================
     CUSTOMER DASHBOARD / BOOKINGS
     ========================================= */

  async function loadRewardWallet() {
    if (!db || !currentUser || isAdmin) return;
    const { data, error } = await db.from("customer_reward_wallets")
      .select("points_balance,total_earned").eq("user_id", currentUser.id).maybeSingle();
    if (error) { console.warn("Reward wallet is not ready:", error.message); return; }
    customerRewardWallet = data || { points_balance: 0, total_earned: 0 };
    const points = Number(customerRewardWallet.points_balance || 0);
    const { data: capData, error: capError } = await db.rpc("cp_get_my_reward_discount_cap");
    const discountCap = capError ? 10 : Math.max(10, Math.min(100, Number(capData || 10)));
    customerRewardDiscountCap = discountCap;
    if ($("rewardPointsBalance")) $("rewardPointsBalance").textContent = points.toLocaleString("en-IN") + " Points";
    if ($("rewardRupeeBalance")) $("rewardRupeeBalance").textContent = "Worth " + money(points / 100);
    if ($("rewardTotalEarned")) $("rewardTotalEarned").textContent = Number(customerRewardWallet.total_earned || 0).toLocaleString("en-IN") + " total earned";
    if ($("rewardUseHint")) $("rewardUseHint").textContent = "Available discount: up to " + money(Math.min(discountCap, points / 100)) + " on this booking. Current limit: " + money(discountCap) + ". Each referred customer’s completed booking adds ₹10, up to ₹100.";
    updateBookingBillPreview();
  }

  async function loadCustomer() {
    if (!db || !currentUser) return;
    const name = currentUser.user_metadata?.full_name || currentUser.user_metadata?.name || currentUser.email || "Customer";
    if ($("customerWelcome")) $("customerWelcome").textContent = "Welcome, " + name;
    const { data, error } = await db.from("bookings")
      .select("*, pricing_plans(name, price)")
      .eq("customer_id", currentUser.id)
      .order("created_at", { ascending: false });
    const host = $("customerBookings");
    if (!host) return;
    if (error) { host.textContent = "Could not load bookings: " + error.message; return; }
    const rows = data || [];
    customerHasBookings = rows.length > 0;
    customerWelcomeCoupon = null;
    if (!customerHasBookings) {
      const { data: welcomeCoupon, error: welcomeCouponError } = await db.from("welcome_coupons")
        .select("code, percent, max_discount, used_at, active, expires_at")
        .eq("user_id", currentUser.id)
        .like("code", "CP20-%")
        .maybeSingle();
      if (welcomeCouponError) console.warn("Welcome offer:", welcomeCouponError.message);
      if (welcomeCoupon?.active && !welcomeCoupon.used_at &&
          welcomeCoupon.expires_at && new Date(welcomeCoupon.expires_at).getTime() > Date.now()) {
        customerWelcomeCoupon = welcomeCoupon;
        if ($("couponCode")) $("couponCode").value = welcomeCoupon.code;
      }
    }
    host.innerHTML = rows.length ? rows.map((booking) => {
      const base = Number(booking.pricing_plans?.price || 0);
      const gameDiscount = Number(booking.reward_discount_amount || 0);
      // discount_amount stores the combined coupon + game discount in the booking SQL.
      // Subtract the separately stored game amount to avoid displaying it twice.
      const couponDiscount = Math.max(0, Number(booking.discount_amount || 0) - gameDiscount);
      const totalDiscount = couponDiscount + gameDiscount;
      const finalBill = Number.isFinite(Number(booking.final_amount))
        ? Number(booking.final_amount)
        : Math.max(0, base - totalDiscount);
      return '<article class="history-item"><b>' + escapeHTML(booking.pricing_plans?.name || "Housekeeping service") +
      '</b><span class="badge">' + escapeHTML(booking.status || "Pending") +
      '</span><p>' + escapeHTML(booking.address || "") +
      '</p><p>Date: ' + escapeHTML(booking.start_date || "To be confirmed") +
      '</p><div class="customer-bill"><p>Service price: <strong>' + money(base) +
      '</strong></p><p>Coupon / other discount: −' + money(couponDiscount) +
      '</p><p>Game points discount: −' + money(gameDiscount) +
      '</p><p>Total discount: <strong>' + money(totalDiscount) +
      '</strong></p><p class="bill-final"><strong>Final bill: ' + money(finalBill) +
      '</strong></p></div></article>';
    }).join("") : "<p>No bookings yet.</p>";
    await loadRewardWallet();
    await loadReferralCode();
  }

  async function loadReferralCode() {
    if (!db || !currentUser || isAdmin) return;
    const { data, error } = await db.rpc("cp_get_my_referral_code");
    if (error) {
      if ($("referralStatus")) $("referralStatus").textContent = "Referral feature needs the updated rewards SQL.";
      console.warn("Referral code:", error.message);
      return;
    }
    const code = String(data || "");
    if ($("myReferralCode")) $("myReferralCode").textContent = code;
    const link = window.location.origin + window.location.pathname + "?ref=" + encodeURIComponent(code) + "#customer";
    const button = $("shareReferralBtn");
    if (button && button.dataset.ready !== "yes") {
      button.dataset.ready = "yes";
      button.addEventListener("click", async () => {
        const invite = "Join Deba Cleaning Service with my referral code " + code + ": " + link;
        try {
          if (navigator.share) await navigator.share({ title: "Deba Cleaning Service referral", text: invite, url: link });
          else { await navigator.clipboard.writeText(invite); notify("Referral link copied."); }
        } catch (e) {
          if (e?.name !== "AbortError") {
            try { await navigator.clipboard.writeText(invite); notify("Referral link copied."); }
            catch (_) { notify("Share this link: " + link); }
          }
        }
      });
    }
    if ($("referralStatus")) $("referralStatus").textContent = "You earn +₹10 discount limit only after your referred friend completes a booking. Starts at ₹10; maximum ₹100.";
  }

  function updateBookingBillPreview() {
    const planId = $("bookingPlan")?.value;
    const plan = plans.find((item) => String(item.id) === String(planId));
    const base = Number(plan?.price || 0);
    const pointsBalance = Number(customerRewardWallet.points_balance || 0);
    const eligiblePoints = Math.min(customerRewardDiscountCap * 100, pointsBalance);
    const usePoints = $("useRewardPoints")?.checked && eligiblePoints >= 500;
    const pointsToUse = usePoints ? eligiblePoints : 0;
    const rewardDiscount = pointsToUse / 100;
    const couponCode = $("couponCode")?.value.trim().toUpperCase() || "";
    const offer = customerWelcomeCoupon &&
      couponCode === String(customerWelcomeCoupon.code).toUpperCase() &&
      !customerHasBookings &&
      new Date(customerWelcomeCoupon.expires_at).getTime() > Date.now()
        ? customerWelcomeCoupon : null;
    const welcomeDiscount = offer
      ? Math.min(base * Number(offer.percent || 20) / 100, Number(offer.max_discount || 100), base)
      : 0;
    const finalAmount = Math.max(0, base - rewardDiscount - welcomeDiscount);
    if ($("previewBase")) $("previewBase").textContent = plan ? money(base) : "Select a plan";
    if ($("previewReward")) $("previewReward").textContent = "−" + money(rewardDiscount);
    if ($("previewFinal")) $("previewFinal").textContent = plan ? money(finalAmount) : "—";
    const note = $("previewCouponNote");
    if (note) note.textContent = offer
      ? "New account offer: 20% off (maximum ₹100). Valid until " + new Date(offer.expires_at).toLocaleDateString("en-IN") + ". Estimated offer saving: " + money(welcomeDiscount) + "."
      : (couponCode
        ? "This coupon is not currently eligible or could not be verified. Its discount is not included."
        : "Your new-account 20% offer (maximum ₹100) will appear here when available. Game points are shown separately.");
    const hint = $("rewardUseHint");
    if (hint && $("useRewardPoints")?.checked && pointsBalance > 0 && eligiblePoints < 500) {
      hint.textContent = "At least 500 points (₹5) are required before you can redeem game points.";
    }
  }

  async function submitBooking(event) {
    event.preventDefault();

    if (!db || !currentUser) {
      message("bookingMsg", "Please log in before booking.", true);
      return;
    }

    const form = event.currentTarget;
    const v = formValues(form);
    if (v.website) {
      form.reset();
      return;
    }

    const planId = v.bookingPlan || v.plan_id || "";
    const propertyType = v.propertyType || v.property_type || "";
    const startDate = v.startDate || v.start_date || "";
    const address = v.bookingAddress || v.address || "";
    const notes = v.bookingNotes || v.notes || "";
    const couponCode = v.couponCode || v.coupon_code || "";
    const customerPhone = String(v.customerPhone || v.bookingPhone || "").trim();
    const phoneDigits = digits(customerPhone);

    if (!currentUser || isAdmin) {
      message("bookingMsg", "Please log in with your customer account before booking.", true);
      $("customer")?.scrollIntoView({ behavior: "smooth" });
      $("customerEmail")?.focus();
      return;
    }

    if (!planId || !address || phoneDigits.length !== 10 || !/^[6-9]/.test(phoneDigits)) {
      message("bookingMsg", "Select a plan, enter your address and a valid 10-digit Indian mobile number.", true);
      return;
    }

    // Keep the customer's latest contact number in their secure Supabase Auth profile.
    const { data: updatedUser, error: phoneError } = await db.auth.updateUser({
      data: {
        ...(currentUser.user_metadata || {}),
        phone: customerPhone
      }
    });
    if (phoneError) {
      message("bookingMsg", "Could not save your phone number: " + phoneError.message, true);
      return;
    }
    currentUser = updatedUser.user || currentUser;

    message("bookingMsg", "Submitting your booking...");

    const { data: capData, error: capError } = await db.rpc("cp_get_my_reward_discount_cap");
    if (capError) { message("bookingMsg", "Could not check your reward discount limit: " + capError.message, true); return; }
    const currentCap = Math.max(10, Math.min(100, Number(capData || 10)));
    const availablePoints = Math.min(currentCap * 100, Number(customerRewardWallet.points_balance || 0));
    const rewardPoints = $("useRewardPoints")?.checked && availablePoints >= 500
      ? availablePoints
      : 0;
    const { error } = await db.rpc("cp_create_booking_with_rewards", {
      p_plan_id: planId,
      p_property_type: propertyType,
      p_start_date: startDate || null,
      p_address: address,
      p_notes: notes,
      p_coupon_code: couponCode || null,
      p_reward_points: rewardPoints
    });

    if (error) {
      message("bookingMsg", error.message, true);
      return;
    }

    const { error: phoneSaveError } = await db.rpc("save_customer_booking_phone", {
      p_phone: customerPhone
    });
    if (phoneSaveError) {
      console.error("Booking saved but phone could not be attached:", phoneSaveError.message);
      message("bookingMsg", "Booking submitted, but phone saving needs setup. Please contact us to confirm your number.", true);
      return;
    }

    message("bookingMsg", "Your booking request was submitted successfully. " + (rewardPoints > 0 ? (rewardPoints + " game points used for " + money(rewardPoints / 100) + " off.") : ""));
    form.reset();
    updateBookingBillPreview();
    await loadCustomer();
  }

  /* =========================================
     ADMIN DASHBOARD
     ========================================= */

  async function loadAdmin() {
    if (!db || !isAdmin || !currentUser) return;

    hide("adminDashboard");

    // Verify role again before loading private admin data.
    const { data: authData } = await db.auth.getUser();

    if (authData.user?.app_metadata?.role !== "admin") {
      await logout();
      return;
    }

    show("adminDashboard");

    const results = await Promise.all([
      db.from("bookings").select("*, pricing_plans(name)")
        .order("created_at", { ascending: false }),
      db.from("profiles").select("*")
        .order("created_at", { ascending: false }),
      db.from("inquiries").select("*")
        .order("created_at", { ascending: false }),
      db.from("pricing_plans").select("*")
        .order("sort_order", { ascending: true }),
      db.from("welcome_coupons").select("*")
        .order("created_at", { ascending: false })
    ]);

    const bookings = results[0].data || [];
    const customers = results[1].data || [];
    const inquiries = results[2].data || [];
    const allPlans = results[3].data || [];
    adminCustomers = customers;
    adminCoupons = results[4].data || [];

    if (results.some((result) => result.error)) {
      console.warn("Admin data:", results.map((r) => r.error?.message).filter(Boolean));
    }

    if ($("statBookings")) $("statBookings").textContent = bookings.length;
    if ($("statStaff")) {
      const { count } = await db.from("staff").select("*", { count: "exact", head: true });
      $("statStaff").textContent = count ?? "—";
    }
    if ($("statInquiries")) $("statInquiries").textContent = inquiries.length;
    if ($("statCustomers")) $("statCustomers").textContent = customers.length;

    await renderAdminPricing(allPlans);
    await renderAdminBookings(bookings, customers, allPlans);
    await renderAdminInquiries(inquiries, allPlans);
    await renderAdminCustomers(customers);
    await renderAdminCoupons();
    await loadStaff();
    await loadAdminSettings();
  }

  /* =========================================
     ADMIN PRICING
     ========================================= */

  async function renderAdminPricing(allPlans) {
    const host = $("adminPricingList");
    if (!host) return;

    host.innerHTML = allPlans.length
      ? allPlans.map((p) => `
        <article class="admin-plan">
          <label>
            Plan name
            <input data-plan-name="${escapeHTML(p.id)}"
              value="${escapeHTML(p.name)}">
          </label>
          <label>
            Price
            <input type="number" min="0" data-plan-price="${escapeHTML(p.id)}"
              value="${Number(p.price || 0)}">
          </label>
          <label>
            Price label
            <input data-plan-label="${escapeHTML(p.id)}"
              value="${escapeHTML(p.price_label || "")}">
          </label>
          <label>
            Duration / unit
            <input data-plan-unit="${escapeHTML(p.id)}"
              value="${escapeHTML(p.unit || "")}">
          </label>
          <label>
            Description
            <textarea data-plan-description="${escapeHTML(p.id)}">${escapeHTML(p.description || "")}</textarea>
          </label>
          <label>
            Status
            <select data-plan-active="${escapeHTML(p.id)}">
              <option value="true" ${p.active ? "selected" : ""}>Active</option>
              <option value="false" ${!p.active ? "selected" : ""}>Inactive</option>
            </select>
          </label>
          <button type="button" class="btn btn-primary"
            data-save-plan="${escapeHTML(p.id)}">Save changes</button>
          <button type="button" class="btn btn-outline"
            data-delete-plan="${escapeHTML(p.id)}">Delete plan</button>
        </article>
      `).join("")
      : "<p>No pricing plans found.</p>";

    host.querySelectorAll("[data-save-plan]").forEach((button) => {
      button.addEventListener("click", () => savePlan(button.dataset.savePlan));
    });

    host.querySelectorAll("[data-delete-plan]").forEach((button) => {
      button.addEventListener("click", () => deletePlan(button.dataset.deletePlan));
    });
  }

  async function savePlan(id) {
    if (!isAdmin) return;

    const name = document.querySelector(`[data-plan-name="${CSS.escape(id)}"]`)?.value;
    const price = Number(document.querySelector(`[data-plan-price="${CSS.escape(id)}"]`)?.value);
    const priceLabel = document.querySelector(`[data-plan-label="${CSS.escape(id)}"]`)?.value;
    const unit = document.querySelector(`[data-plan-unit="${CSS.escape(id)}"]`)?.value;
    const description = document.querySelector(`[data-plan-description="${CSS.escape(id)}"]`)?.value;
    const active = document.querySelector(`[data-plan-active="${CSS.escape(id)}"]`)?.value === "true";

    if (!name || !Number.isFinite(price) || price < 0) {
      notify("Enter a valid plan name and price.");
      return;
    }

    const { error } = await db.from("pricing_plans").update({
      name,
      price,
      price_label: priceLabel || null,
      unit: unit || null,
      description: description || "",
      active
    }).eq("id", id);

    if (error) {
      notify("Could not save: " + error.message);
      return;
    }

    notify("Pricing updated.");
    await loadPlans();
    dPlans();
  }

  async function deletePlan(id) {
    if (!isAdmin || !confirm("Delete this pricing plan?")) return;
    const { error } = await db.from("pricing_plans").delete().eq("id", id);
    if (error) return notify("Could not delete plan: " + error.message);
    notify("Plan deleted.");
    await loadPlans();
    await loadAdmin();
  }

  async function renderAdminBookings(rows, customers = [], allPlans = []) {
    const host = $("adminBookingsList");
    if (!host) return;

    if (!rows.length) {
      host.innerHTML = "<tr><td>No bookings yet.</td></tr>";
      return;
    }

    const customerById = new Map(
      customers.map((customer) => [String(customer.id), customer])
    );

    host.innerHTML = `
      <tr>
        <th>Booking</th>
        <th>Customer</th>
        <th>Service</th>
        <th>Address</th>
        <th>Status</th>
        <th>Date</th>
        <th>Service Price</th><th>Coupon Discount</th><th>Game Discount</th><th>Total Discount</th><th>Final Bill</th>
      </tr>
      ` + rows.map((booking) => {
        const customer = customerById.get(String(booking.customer_id));
        const customerName = customer?.full_name || customer?.name || customer?.email || "Customer";
        const customerContact = [booking.customer_phone || customer?.phone, customer?.email].filter(Boolean).join(" · ");
        const planName = booking.pricing_plans?.name ||
          allPlans.find((plan) => String(plan.id) === String(booking.plan_id))?.name ||
          "Housekeeping service";
        const shortId = String(booking.id || "").slice(0, 8).toUpperCase();
        const basePrice = Number(allPlans.find((plan) => String(plan.id) === String(booking.plan_id))?.price || 0);
        const gameDiscount = Number(booking.reward_discount_amount || 0);
        // discount_amount stores the combined coupon + game discount in the booking SQL.
        const couponDiscount = Math.max(0, Number(booking.discount_amount || 0) - gameDiscount);
        const totalDiscount = couponDiscount + gameDiscount;
        const finalBill = Number.isFinite(Number(booking.final_amount))
          ? Number(booking.final_amount)
          : Math.max(0, basePrice - totalDiscount);

        return `
          <tr>
            <td>#${escapeHTML(shortId || "—")}</td>
            <td><strong>${escapeHTML(customerName)}</strong><br><small>${escapeHTML(customerContact || "Contact not available")}</small></td>
            <td>${escapeHTML(planName)}</td>
            <td>${escapeHTML(booking.address || "—")}</td>
            <td>
              <select data-booking-status="${escapeHTML(booking.id)}" aria-label="Booking status">
                ${["Pending", "Confirmed", "Completed", "Cancelled"].map((status) =>
                  `<option value="${status}" ${(booking.status || "Pending") === status ? "selected" : ""}>${status}</option>`
                ).join("")}
              </select>
              <button type="button" class="btn btn-primary" data-save-booking="${escapeHTML(booking.id)}">Save</button>
            </td>
            <td>${escapeHTML(booking.start_date || "To be confirmed")}</td>
            <td>${money(basePrice)}</td><td>${money(couponDiscount)}</td><td>${money(gameDiscount)}</td><td>${money(totalDiscount)}</td><td><strong>${money(finalBill)}</strong></td>
          </tr>
        `;
      }).join("");
  }

  async function saveBookingStatus(id) {
    if (!db || !isAdmin || !id) return;
    const field = document.querySelector(`[data-booking-status="${CSS.escape(String(id))}"]`);
    if (!field) return;
    const { error } = await db.from("bookings")
      .update({ status: field.value })
      .eq("id", id);
    if (error) {
      notify("Could not update booking: " + error.message);
      return;
    }
    notify("Booking status updated to " + field.value + ".");
    await loadAdmin();
  }

  async function renderAdminInquiries(rows) {
    const host = $("adminInquiriesList");
    if (!host) return;
    host.innerHTML = rows.length ? rows.map((x) => `<article class="history-item"><b>${escapeHTML(x.name || "Inquiry")}</b><p>${escapeHTML(x.phone || "")} · ${escapeHTML(x.email || "")}</p><p>${escapeHTML(x.address || "")}</p><p>${escapeHTML(x.notes || "")}</p></article>`).join("") : "<p>No inquiries yet.</p>";
  }

  async function renderAdminCustomers(rows) {
    const host = $("adminCustomersList");
    if (!host) return;
    host.innerHTML = rows.length ? rows.map((x) => `
      <article class="history-item admin-customer-row">
        <div><b>${escapeHTML(x.full_name || x.email || "Customer")}</b>
        <p>${escapeHTML(x.phone || "")} · ${escapeHTML(x.email || "")}</p></div>
        ${String(x.id) !== String(currentUser?.id) ? `<button type="button" class="btn btn-outline btn-small" data-delete-customer="${escapeHTML(x.id)}" style="border-color:#c62828;color:#c62828">Delete Account</button>` : '<span class="eyebrow">Current admin</span>'}
      </article>`).join("") : "<p>No customer profiles found.</p>";
    host.querySelectorAll("[data-delete-customer]").forEach((button) => {
      button.addEventListener("click", () => deleteCustomerAccount(button.dataset.deleteCustomer));
    });
  }

  async function deleteCustomerAccount(userId) {
    if (!isAdmin || !userId || String(userId) === String(currentUser?.id)) return;
    const customer = adminCustomers.find((x) => String(x.id) === String(userId));
    const label = customer?.full_name || customer?.email || "this customer";
    const approved = window.confirm(
      `Permanently delete ${label}'s account? They will no longer be able to log in. This action cannot be undone.`
    );
    if (!approved) return;

    const buttons = document.querySelectorAll(`[data-delete-customer="${CSS.escape(String(userId))}"]`);
    buttons.forEach((button) => { button.disabled = true; button.textContent = "Deleting…"; });
    const { data, error } = await db.functions.invoke("admin-delete-user", {
      body: { user_id: userId }
    });
    if (error || data?.error) {
      notify("Account could not be deleted: " + (data?.error || error?.message || "Unknown error"));
      buttons.forEach((button) => { button.disabled = false; button.textContent = "Delete Account"; });
      return;
    }
    notify("Customer account deleted successfully.");
    await loadAdmin();
  }


  /* =========================================
     ADMIN CUSTOMER COUPONS
     ========================================= */

  function makeCouponCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "CP";
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    const field = $("couponCodeAdmin");
    if (field) field.value = code;
  }

  async function renderAdminCoupons() {
    const customerSelect = $("couponCustomer");
    const host = $("adminCouponsList");
    if (customerSelect) {
      const current = customerSelect.value;
      customerSelect.innerHTML = '<option value="">Choose a customer</option>' +
        adminCustomers.map((c) => {
          const label = c.full_name || c.email || c.id;
          return `<option value="${escapeHTML(c.id)}">${escapeHTML(label)} — ${escapeHTML(c.email || c.phone || "")}</option>`;
        }).join("");
      if (current) customerSelect.value = current;
    }
    if (!host) return;

    host.innerHTML = adminCoupons.length ? adminCoupons.map((c) => {
      const customer = adminCustomers.find((x) => String(x.id) === String(c.user_id));
      const customerName = customer?.full_name || customer?.email || "Customer";
      const status = c.active === false ? "Inactive" : (c.used_at ? "Used" : "Active");
      return `
        <article class="history-item">
          <div class="dashboard-heading">
            <div><b>${escapeHTML(c.code)}</b><p>${escapeHTML(customerName)}</p></div>
            <span class="badge">${status}</span>
          </div>
          <p>${Number(c.percent || 0)}% off · Maximum discount ${money(c.max_discount)}</p>
          <p>${c.used_at ? "Used on " + escapeHTML(new Date(c.used_at).toLocaleDateString("en-IN")) : "Not used yet"}</p>
          <div class="auth-actions">
            <button type="button" class="btn btn-outline btn-small" data-edit-coupon="${escapeHTML(c.user_id)}|${escapeHTML(c.code)}">Edit</button>
            <button type="button" class="btn btn-outline btn-small" data-toggle-coupon="${escapeHTML(c.user_id)}|${escapeHTML(c.code)}">${c.active === false ? "Activate" : "Deactivate"}</button>
            <button type="button" class="btn btn-outline btn-small" data-delete-coupon="${escapeHTML(c.user_id)}|${escapeHTML(c.code)}">Delete</button>
          </div>
        </article>`;
    }).join("") : "<p>No coupons created yet.</p>";
  }

  function resetCouponForm() {
    $("couponForm")?.reset();
    if ($("couponCodeAdmin")) $("couponCodeAdmin").value = "";
    if ($("couponActive")) $("couponActive").checked = true;
    if ($("couponOriginalCode")) $("couponOriginalCode").value = "";
    if ($("couponOriginalUser")) $("couponOriginalUser").value = "";
    message("couponMsg", "");
  }

  async function saveCoupon(event) {
    event.preventDefault();
    if (!db || !isAdmin) return;
    const form = event.currentTarget;
    const v = formValues(form);
    const userId = v.user_id;
    const code = String(v.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const percent = Number(v.percent);
    const maxDiscount = Number(v.max_discount);
    const originalCode = $("couponOriginalCode")?.value || "";
    const originalUser = $("couponOriginalUser")?.value || "";

    if (!userId || !code || !(percent > 0 && percent <= 100) || !(maxDiscount > 0)) {
      message("couponMsg", "Choose a customer and enter a valid code, discount (1–100%) and maximum amount.", true);
      return;
    }

    message("couponMsg", "Saving coupon...");
    if (originalCode && originalUser && (originalCode !== code || originalUser !== userId)) {
      const { error: deleteError } = await db.from("welcome_coupons")
        .delete().eq("user_id", originalUser).eq("code", originalCode);
      if (deleteError) { message("couponMsg", deleteError.message, true); return; }
    }

    const record = {
      user_id: userId,
      code,
      percent,
      max_discount: maxDiscount,
      active: $("couponActive")?.checked ?? true
    };
    const { error } = await db.from("welcome_coupons").upsert(record, { onConflict: "user_id,code" });
    if (error) { message("couponMsg", error.message, true); return; }

    message("couponMsg", "Coupon saved successfully.");
    resetCouponForm();
    await reloadAdminCoupons();
  }

  async function reloadAdminCoupons() {
    const { data, error } = await db.from("welcome_coupons").select("*").order("created_at", { ascending: false });
    if (error) { notify("Could not load coupons: " + error.message); return; }
    adminCoupons = data || [];
    await renderAdminCoupons();
  }

  async function handleCouponAction(event) {
    const edit = event.target.closest("[data-edit-coupon]");
    const toggle = event.target.closest("[data-toggle-coupon]");
    const remove = event.target.closest("[data-delete-coupon]");
    const button = edit || toggle || remove;
    if (!button || !isAdmin) return;
    const [userId, code] = button.dataset[edit ? "editCoupon" : toggle ? "toggleCoupon" : "deleteCoupon"].split("|");
    const coupon = adminCoupons.find((c) => String(c.user_id) === userId && c.code === code);
    if (!coupon) return;

    if (edit) {
      $("couponCustomer").value = coupon.user_id;
      $("couponCodeAdmin").value = coupon.code;
      $("couponPercent").value = coupon.percent;
      $("couponMaxDiscount").value = coupon.max_discount;
      $("couponActive").checked = coupon.active !== false;
      $("couponOriginalCode").value = coupon.code;
      $("couponOriginalUser").value = coupon.user_id;
      message("couponMsg", "Edit the coupon details and save.");
      $("couponForm")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (toggle) {
      const { error } = await db.from("welcome_coupons")
        .update({ active: coupon.active === false })
        .eq("user_id", userId).eq("code", code);
      if (error) { notify("Could not update coupon: " + error.message); return; }
      notify(coupon.active === false ? "Coupon activated." : "Coupon deactivated.");
      await reloadAdminCoupons();
      return;
    }

    if (remove && window.confirm("Delete coupon " + code + "?")) {
      const { error } = await db.from("welcome_coupons")
        .delete().eq("user_id", userId).eq("code", code);
      if (error) { notify("Could not delete coupon: " + error.message); return; }
      notify("Coupon deleted.");
      await reloadAdminCoupons();
    }
  }

  async function loadStaff() {
    const host = $("adminStaffList");
    if (!db || !host) return;
    const { data, error } = await db.from("staff").select("*").order("created_at", { ascending: false });
    if (error) { host.textContent = "Could not load staff: " + error.message; return; }
    host.innerHTML = (data || []).map((s) => `<article class="history-item"><b>${escapeHTML(s.full_name || "")}</b><p>${escapeHTML(s.phone || "")} · ${escapeHTML(s.job_title || "Housekeeping Staff")} · ${escapeHTML(s.status || "")}</p></article>`).join("") || "<p>No staff added yet.</p>";
  }

  async function loadAdminSettings() {
    if (!db || !isAdmin) return;
    const { data, error } = await db.from("site_settings").select("key,value");
    if (error) { console.warn("Admin settings:", error.message); return; }
    (data || []).forEach((x) => { if (x.key) settings[x.key] = x.value; });
    const form = $("settingsForm");
    if (form) ["business_name","phone","whatsapp","email","address","theme_before_login","theme_after_login"].forEach((key) => {
      const field = form.elements.namedItem(key);
      if (field) field.value = settings[key] || "";
    });
    applySettings();
  }

  async function saveSettings(event) {
    event.preventDefault();
    if (!isAdmin) return;
    const values = formValues(event.currentTarget);
    for (const [key, value] of Object.entries(values)) {
      const { error } = await db.from("site_settings").upsert({ key, value }, { onConflict: "key" });
      if (error) { message("settingsMsg", error.message, true); return; }
      settings[key] = value;
    }
    applySettings();
    applySiteTheme();
    message("settingsMsg", "Website settings saved.");
  }

  async function saveStaff(event) {
    event.preventDefault();
    if (!isAdmin) return;
    const v = formValues(event.currentTarget);
    const record = { full_name: v.full_name, phone: v.phone, job_title: v.job_title || "Housekeeping Staff", status: v.status || "Active" };
    const id = $("staffId")?.value;
    const result = id ? await db.from("staff").update(record).eq("id", id) : await db.from("staff").insert(record);
    if (result.error) { message("staffMsg", result.error.message, true); return; }
    event.currentTarget.reset();
    if ($("staffId")) $("staffId").value = "";
    message("staffMsg", "Staff saved successfully.");
    await loadStaff();
  }

  async function loadGa4Analytics() {
    if (!db || !isAdmin || !currentUser) return;
    const button = $("refreshGa4Btn");
    const range = $("ga4Range")?.value === "30days" ? "30days" : "7days";
    if (button) { button.disabled = true; button.textContent = "Loading…"; }
    message("ga4AnalyticsMsg", "Loading website analytics…");
    const { data, error } = await db.functions.invoke("ga4-analytics", { body: { range } });
    if (button) { button.disabled = false; button.textContent = "Refresh"; }
    if (error || data?.error) {
      let detail = data?.error || "";
      if (!detail && error?.context) {
        try {
          const responseBody = await error.context.clone().json();
          detail = responseBody?.error || responseBody?.message || "";
        } catch {
          try { detail = await error.context.clone().text(); } catch { /* keep fallback */ }
        }
      }
      message("ga4AnalyticsMsg", detail || error?.message || "Could not load analytics.", true);
      return;
    }
    $("ga4Users").textContent = Number(data.activeUsers || 0).toLocaleString("en-IN");
    $("ga4Sessions").textContent = Number(data.sessions || 0).toLocaleString("en-IN");
    $("ga4PageViews").textContent = Number(data.pageViews || 0).toLocaleString("en-IN");
    const pages = Array.isArray(data.topPages) ? data.topPages : [];
    $("ga4TopPages").innerHTML = pages.length
      ? pages.map((page) => `<div class="ga4-page-row"><span>${escapeHTML(page.path)}</span><strong>${Number(page.views || 0).toLocaleString("en-IN")}</strong></div>`).join("")
      : "<p>No page-view data for this period yet.</p>";
    $("ga4UpdatedAt").textContent = data.generatedAt
      ? "Updated: " + new Date(data.generatedAt).toLocaleString("en-IN")
      : "";
    message("ga4AnalyticsMsg", "Analytics data loaded successfully.");
  }

  function switchAdminTab(tab) {
    document.querySelectorAll("[data-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.panel !== tab));
    document.querySelectorAll("[data-tab]").forEach((button) => button.classList.toggle("active", button.dataset.tab === tab));
    if (tab === "analytics") loadGa4Analytics();
  }

  $("inquiryForm")?.addEventListener("submit", submitInquiry);
  restoreResendCooldown();
  $("authForm")?.addEventListener("submit", customerSignup);
  $("showLoginTab")?.addEventListener("click", () => setAuthMode("login"));
  $("showSignupTab")?.addEventListener("click", () => setAuthMode("signup"));
  $("loginBtn")?.addEventListener("click", customerLogin);
  $("resendConfirmationBtn")?.addEventListener("click", resendConfirmationEmail);
  $("customerEmail")?.addEventListener("input", restoreResendCooldown);
  $("forgotPasswordBtn")?.addEventListener("click", () => {
    show("forgotPasswordMsg");
    show("sendResetEmailBtn");
    message("forgotPasswordMsg", "Enter your registered email above, then request a reset link.");
  });
  $("sendResetEmailBtn")?.addEventListener("click", requestPasswordReset);
  $("saveNewPasswordBtn")?.addEventListener("click", saveRecoveredPassword);
  $("googleLoginBtn")?.addEventListener("click", googleLogin);
  $("adminLoginForm")?.addEventListener("submit", adminLogin);
  $("bookingForm")?.addEventListener("submit", submitBooking);
  ["bookingPlan", "useRewardPoints", "couponCode"].forEach((id) => {
    $(id)?.addEventListener("change", updateBookingBillPreview);
    $(id)?.addEventListener("input", updateBookingBillPreview);
  });
  $("customerLogoutBtn")?.addEventListener("click", logout);
  $("adminLogoutBtn")?.addEventListener("click", logout);
  $("settingsForm")?.addEventListener("submit", saveSettings);
  $("staffForm")?.addEventListener("submit", saveStaff);
  $("couponForm")?.addEventListener("submit", saveCoupon);
  $("couponGenerateBtn")?.addEventListener("click", makeCouponCode);
  $("couponResetBtn")?.addEventListener("click", resetCouponForm);
  $("adminCouponsList")?.addEventListener("click", handleCouponAction);
  $("adminBookingsList")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-save-booking]");
    if (button) saveBookingStatus(button.dataset.saveBooking);
  });
  $("refreshGa4Btn")?.addEventListener("click", loadGa4Analytics);
  $("ga4Range")?.addEventListener("change", loadGa4Analytics);
  $("adminTabs")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-tab]");
    if (button) switchAdminTab(button.dataset.tab);
  });
  $("resetPricingBtn")?.addEventListener("click", () => $("pricingForm")?.reset());
  $("resetStaffBtn")?.addEventListener("click", () => { $("staffForm")?.reset(); if ($("staffId")) $("staffId").value = ""; });
  $("pricingForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isAdmin) return;
    const v = formValues(event.currentTarget);
    const record = { name: v.name, price: Number(v.price), unit: v.unit, sort_order: Number(v.sort_order || 1), description: v.description, active: $("planActive")?.checked ?? true };
    const id = $("planId")?.value;
    const result = id ? await db.from("pricing_plans").update(record).eq("id", id) : await db.from("pricing_plans").insert(record);
    if (result.error) { message("pricingMsg", result.error.message, true); return; }
    event.currentTarget.reset();
    if ($("planId")) $("planId").value = "";
    message("pricingMsg", "Pricing plan saved.");
    await loadPlans();
    await loadAdmin();
  });
  $("menuToggle")?.addEventListener("click", () => $("mainNav")?.classList.toggle("open"));
  if ($("year")) $("year").textContent = new Date().getFullYear();



  /* Customer-only Car Racing rewards game: fixed 10 points per completed win. */
  (() => {
    const hub=$("memberMiniGame"),stage=$("arcadeGameStage");
    if(!hub||!stage||hub.dataset.arcadeReady==="yes")return;
    hub.dataset.arcadeReady="yes";
    const record=$("arcadeGameRecord");
    if(record)record.textContent="Survive 25 seconds without crashing to earn 10 points · 100 points = ₹1";
    stage.innerHTML='<div class="arcade-instructions">Use the LEFT and RIGHT buttons to steer. Avoid the traffic for 25 seconds to win 10 reward points.</div><div class="arcade-stats">Time left <b id="raceTime">25</b><span> · Score </span><b id="raceScore">0</b></div><div class="race-track" id="raceTrack"><div class="race-road-mark"></div><div class="race-car race-player" id="racePlayer" aria-label="Your car"></div><div class="race-car race-obstacle" id="raceObstacle" aria-label="Traffic car"></div><div class="race-car race-obstacle race-obstacle-two" id="raceObstacleTwo" aria-label="Traffic car"></div><span class="race-lane-label">CLEANPULSE RACING</span></div><div class="race-controls"><button type="button" class="btn btn-outline" id="raceLeft">◀ LEFT</button><button type="button" class="btn btn-outline" id="raceRight">RIGHT ▶</button></div><button type="button" class="btn btn-primary arcade-start" id="arcadeStart">Start Car Racing</button><p class="arcade-feedback" id="arcadeFeedback">Ready, driver?</p>';
    const track=$("raceTrack"),player=$("racePlayer"),obstacles=[$("raceObstacle"),$("raceObstacleTwo")];
    const feedback=(s,bad=false)=>{const e=$("arcadeFeedback");if(e){e.textContent=s;e.classList.toggle("is-error",bad);}};
    let lane=1,active=false,started=0,last=0,raf=0,score=0,obstacleData=[];
    const lanes=[18,50,82],duration=25000;
    const place=()=>{player.style.left=lanes[lane]+"%";};
    const reset=()=>{
      lane=1;score=0;started=0;last=0;obstacleData=[{lane:0,y:-35,speed:190},{lane:2,y:-180,speed:220}];
      obstacles.forEach((o,i)=>{o.style.top=obstacleData[i].y+"px";o.style.left=lanes[obstacleData[i].lane]+"%";});
      place();$("raceTime").textContent="25";$("raceScore").textContent="0";
    };
    const finish=async won=>{
      active=false;cancelAnimationFrame(raf);$("arcadeStart").classList.remove("hidden");$("arcadeStart").textContent="Race Again";
      if(!won){feedback("Crash! Try again and dodge the traffic.",true);return;}
      feedback("Finish line! Claiming your 10 reward points…");
      if(!db||!currentUser||isAdmin){feedback("Please log in as a customer to earn points.",true);return;}
      const session=await db.rpc("cp_start_match3_round");
      if(session.error){feedback("Race won, but reward session failed: "+session.error.message,true);return;}
      const result=await db.rpc("cp_finish_match3_round",{p_session_id:session.data,p_score:10});
      if(result.error){feedback("Reward could not be credited: "+result.error.message,true);return;}
      feedback("You won the race! +10 reward points (₹0.10).");await loadRewardWallet();
    };
    const frame=(now)=>{
      if(!active)return;
      if(!last)last=now;
      const dt=Math.min((now-last)/1000,.05);last=now;
      const elapsed=now-started,left=Math.max(0,Math.ceil((duration-elapsed)/1000));
      $("raceTime").textContent=left;
      score=Math.floor(elapsed/1000);$("raceScore").textContent=score;
      obstacleData.forEach((ob,i)=>{
        ob.y+=ob.speed*dt;
        if(ob.y>track.clientHeight+45){ob.y=-70-Math.random()*100;ob.lane=Math.floor(Math.random()*3);ob.speed=185+Math.random()*85;}
        obstacles[i].style.top=ob.y+"px";obstacles[i].style.left=lanes[ob.lane]+"%";
        const playerY=track.clientHeight-65;
        if(ob.lane===lane&&ob.y>playerY-34&&ob.y<playerY+34){finish(false);return;}
      });
      if(elapsed>=duration){finish(true);return;}
      raf=requestAnimationFrame(frame);
    };
    const move=d=>{if(!active)return;lane=Math.max(0,Math.min(2,lane+d));place();};
    $("raceLeft").addEventListener("click",()=>move(-1));
    $("raceRight").addEventListener("click",()=>move(1));
    $("arcadeStart").addEventListener("click",()=>{
      if(active)return;
      reset();active=true;started=performance.now();last=0;
      $("arcadeStart").classList.add("hidden");feedback("Go! Dodge the cars and reach the finish line.");
      raf=requestAnimationFrame(frame);
    });
    document.addEventListener("keydown",e=>{if(!active)return;if(e.key==="ArrowLeft"||e.key.toLowerCase()==="a")move(-1);if(e.key==="ArrowRight"||e.key.toLowerCase()==="d")move(1);});
    if(!db||!currentUser||isAdmin)feedback("Log in with your customer account to play and earn points.",true);
    reset();
  })();

  /* Interactive lamp pull-cord: each pull toggles the lamp and cycles the site accent. */
  const lampThemes = ["teal", "blue", "violet"];
  let lampThemeIndex = 0;
  let lampIsOn = true;
  function applyLampSettings() {
    document.querySelectorAll(".login-art").forEach((lampArt) => {
      lampArt.dataset.lightTheme = lampThemes[lampThemeIndex];
      lampArt.classList.toggle("lamp-off", !lampIsOn);
    });
    try {
      localStorage.setItem("cleanpulse-lamp-theme", lampThemes[lampThemeIndex]);
      localStorage.setItem("cleanpulse-lamp-on", String(lampIsOn));
    } catch (_) {}
    document.querySelectorAll("#lampPullCord, #memberLampPullCord").forEach((cord) => {
      cord.setAttribute("aria-label", "Touch cord. Lamp is " + (lampIsOn ? "on" : "off") + ". Touch to switch the light and change its colour.");
    });
  }
  function pullLampCord() {
    // Each touch toggles the lamp on/off and advances its next light colour.
    lampIsOn = !lampIsOn;
    lampThemeIndex = (lampThemeIndex + 1) % lampThemes.length;
    document.querySelectorAll("#lampPullCord, #memberLampPullCord").forEach((cord) => {
      cord.classList.remove("pulling");
      void cord.getBoundingClientRect();
      cord.classList.add("pulling");
      window.setTimeout(() => cord.classList.remove("pulling"), 380);
    });
    applyLampSettings();
  }
  try {
    const savedTheme = localStorage.getItem("cleanpulse-lamp-theme");
    const savedIndex = lampThemes.indexOf(savedTheme);
    if (savedIndex >= 0) lampThemeIndex = savedIndex;
    const savedLamp = localStorage.getItem("cleanpulse-lamp-on");
    if (savedLamp !== null) lampIsOn = savedLamp === "true";
  } catch (_) {}
  applyLampSettings();
  // A normal click is the mobile tap: no dragging is required.
  // The cord AND the visible "TOUCH IT" labels trigger the same lamp action.
  document.querySelectorAll("#lampPullCord, #memberLampPullCord, .lamp-touch-label, .lamp-touch-hint").forEach((lampControl) => {
    if (lampControl.matches(".lamp-touch-label, .lamp-touch-hint")) {
      lampControl.setAttribute("role", "button");
      lampControl.setAttribute("tabindex", "0");
      lampControl.setAttribute("aria-label", "Touch it to change the lamp light colour and switch it on or off");
    }
    lampControl.addEventListener("click", (event) => {
      event.preventDefault();
      pullLampCord();
    });
    lampControl.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        pullLampCord();
      }
    });
  });

  async function initialize() {
    setAuthMode("login");
    if (!db) {
      message("authMsg", "Database connection is not ready. Check config.js and Supabase.", true);
      message("adminMsg", "Database connection is not ready. Check config.js and Supabase.", true);
      await loadSettings();
      await loadPlans();
      return;
    }
    await loadSettings();
    await loadPlans();
    db.auth.onAuthStateChange((event, session) => {
      currentUser = session?.user || null;
      if (session) hide("resendConfirmationBtn");
      if (event === "PASSWORD_RECOVERY") {
        hide("customerAuthBox");
        show("passwordRecoveryBox");
        message("passwordRecoveryMsg", "Enter your new password below.");
      }
      setTimeout(() => refreshAuth(), 0);
    });
    await refreshAuth();
  }

  initialize().catch((error) => {
    console.error("CleanPulse initialization:", error);
    message("authMsg", error.message || "Could not initialize login.", true);
  });
})();