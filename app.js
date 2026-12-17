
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
  let isAdmin = false;
  let plans = [];
  let adminCustomers = [];
  let adminCoupons = [];
  let settings = {
    business_name: "CleanPulse Housekeeping",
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
      el.textContent = settings.business_name || "CleanPulse Housekeeping";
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
  }

  function renderPlans() {
    const host = $("plans");
    if (!host) return;

    // Never expose service names, prices or booking options to signed-out visitors.
    if (!currentUser) {
      host.innerHTML = `<div class="plans-locked"><span class="lock-mark">⌑</span><strong>Members-only pricing</strong><p>Log in or create a CleanPulse account to unlock all service plans and prices.</p><a class="btn btn-primary" href="#customer">Login / Sign Up</a></div>`;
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
      message("Your enquiry was received, but the email notification could not be sent. Please contact us directly.", true);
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
    if (create) create.style.display = signup ? "" : "none";
    if (login) login.style.display = signup ? "none" : "";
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
          phone
        }
      }
    });

    if (error) {
      message("authMsg", error.message, true);
      return;
    }

    if (data.session) {
      message("authMsg", "Account created successfully.");
      await refreshAuth();
    } else {
      message("authMsg", "Account created. Check your email to confirm it.");
    }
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

    message("authMsg", "Logging in...");

    const { error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      message("authMsg", error.message, true);
      return;
    }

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

    message("adminMsg", "Checking admin account...");

    const { error } = await db.auth.signInWithPassword({
      email: v.adminEmail,
      password: v.adminPassword
    });

    if (error) {
      message("adminMsg", error.message, true);
      return;
    }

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

  async function loadCustomer() {
    if (!db || !currentUser) return;

    const name =
      currentUser.user_metadata?.full_name ||
      currentUser.user_metadata?.name ||
      currentUser.email ||
      "Customer";

    if ($("customerWelcome")) {
      $("customerWelcome").textContent = "Welcome, " + name;
    }

    const { data, error } = await db
      .from("bookings")
      .select("*, pricing_plans(name)")
      .eq("customer_id", currentUser.id)
      .order("created_at", { ascending: false });

    const host = $("customerBookings");
    if (!host) return;

    if (error) {
      host.textContent = "Could not load bookings: " + error.message;
      return;
    }

    const rows = data || [];

    host.innerHTML = rows.length
      ? rows.map((booking) => `
          <article class="history-item">
            <b>${escapeHTML(booking.pricing_plans?.name || "Housekeeping service")}</b>
            <span class="badge">${escapeHTML(booking.status || "Pending")}</span>
            <p>${escapeHTML(booking.address || "")}</p>
            <p>Date: ${escapeHTML(booking.start_date || "To be confirmed")}</p>
            <p>Estimated amount: ${money(booking.final_amount)}</p>
          </article>
        `).join("")
      : "<p>No bookings yet.</p>";
  }

  async function submitBooking(event) {
    event.preventDefault();

    if (!db || !currentUser) {
      message("bookingMsg", "Please log in before booking.", true);
      return;
    }

    const form = event.currentTarget;
    const v = formValues(form);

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

    if (!planId || !address || phoneDigits.length < 10 || phoneDigits.length > 15) {
      message("bookingMsg", "Select a plan, enter your address and a valid phone number (10–15 digits).", true);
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

    const { error } = await db.rpc("create_customer_booking", {
      p_plan_id: planId,
      p_property_type: propertyType,
      p_start_date: startDate || null,
      p_address: address,
      p_notes: notes,
      p_coupon_code: couponCode || null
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

    message("bookingMsg", "Your booking request was submitted successfully.");
    form.reset();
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
        <th>Amount</th>
      </tr>
      ` + rows.map((booking) => {
        const customer = customerById.get(String(booking.customer_id));
        const customerName = customer?.full_name || customer?.name || customer?.email || "Customer";
        const customerContact = [booking.customer_phone || customer?.phone, customer?.email].filter(Boolean).join(" · ");
        const planName = booking.pricing_plans?.name ||
          allPlans.find((plan) => String(plan.id) === String(booking.plan_id))?.name ||
          "Housekeeping service";
        const shortId = String(booking.id || "").slice(0, 8).toUpperCase();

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
            <td>${money(booking.final_amount)}</td>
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
    host.innerHTML = rows.length ? rows.map((x) => `<article class="history-item"><b>${escapeHTML(x.full_name || x.email || "Customer")}</b><p>${escapeHTML(x.phone || "")} · ${escapeHTML(x.email || "")}</p></article>`).join("") : "<p>No customer profiles found.</p>";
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

  function switchAdminTab(tab) {
    document.querySelectorAll("[data-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.panel !== tab));
    document.querySelectorAll("[data-tab]").forEach((button) => button.classList.toggle("active", button.dataset.tab === tab));
  }

  $("inquiryForm")?.addEventListener("submit", submitInquiry);
  $("authForm")?.addEventListener("submit", customerSignup);
  $("showLoginTab")?.addEventListener("click", () => setAuthMode("login"));
  $("showSignupTab")?.addEventListener("click", () => setAuthMode("signup"));
  $("loginBtn")?.addEventListener("click", customerLogin);
  $("googleLoginBtn")?.addEventListener("click", googleLogin);
  $("adminLoginForm")?.addEventListener("submit", adminLogin);
  $("bookingForm")?.addEventListener("submit", submitBooking);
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



  /* Customer-only five-game arcade. Games run locally in the browser. */
  (() => {
    const hub = $("memberMiniGame");
    const stage = $("arcadeGameStage");
    if (!hub || !stage || hub.dataset.arcadeReady === "yes") return;
    hub.dataset.arcadeReady = "yes";
    const names = {bubble:"Bubble Pop",clean:"Cleaning Rush",memory:"Memory Match",runner:"Neon Runner",match:"Match 3"};
    let active = "bubble", timers = [], best = {};
    try { best = JSON.parse(localStorage.getItem("cpArcadeBest") || "{}"); } catch (_) {}
    const clearTimers = () => { timers.forEach(clearInterval); timers.forEach(clearTimeout); timers=[]; };
    const later = (fn,ms) => { const t=setTimeout(fn,ms); timers.push(t); return t; };
    const every = (fn,ms) => { const t=setInterval(fn,ms); timers.push(t); return t; };
    const saveBest = (game,score) => {
      best[game]=Math.max(Number(best[game]||0),score);
      try { localStorage.setItem("cpArcadeBest",JSON.stringify(best)); } catch (_) {}
      const rec=$("arcadeGameRecord"); if(rec) rec.textContent="Best "+names[game]+": "+best[game]+" points · saved on this device";
    };
    const shell = (intro,stats,board,button="Start Game") => {
      stage.innerHTML='<div class="arcade-instructions">'+intro+'</div><div class="arcade-stats">'+stats+'</div>'+board+'<button type="button" class="btn btn-primary arcade-start" id="arcadeStart">'+button+'</button><p class="arcade-feedback" id="arcadeFeedback">Ready when you are!</p>';
    };
    const feedback = (s) => { const el=$("arcadeFeedback"); if(el) el.textContent=s; };
    function choose(game) {
      clearTimers(); active=game;
      hub.querySelectorAll("[data-game]").forEach(b=>b.classList.toggle("active",b.dataset.game===game));
      const rec=$("arcadeGameRecord"); if(rec) rec.textContent="Best "+names[game]+": "+(best[game]||0)+" points · saved on this device";
      if(game==="bubble") bubble();
      if(game==="clean") clean();
      if(game==="memory") memory();
      if(game==="runner") runner();
      if(game==="match") match3();
    }
    function bubble() {
      shell("Pop as many bubbles as you can in 20 seconds. Tap each bubble!","Score <b id='gScore'>0</b> &nbsp; Time <b id='gTime'>20</b>s","<div class='bubble-field' id='bubbleField'><span class='game-placeholder'>Bubbles will appear here</span></div>");
      $("arcadeStart").onclick=()=>{
        clearTimers(); let score=0,left=20; const field=$("bubbleField"); field.innerHTML="";
        const spawn=()=>{ if(!field)return; const b=document.createElement("button"); b.type="button"; b.className="pop-bubble"; b.textContent="●"; b.style.left=(4+Math.random()*82)+"%"; b.style.top=(4+Math.random()*72)+"%"; b.style.setProperty("--bubble-hue",Math.floor(Math.random()*360)); b.onclick=()=>{score++;$("gScore").textContent=score;b.remove();}; field.appendChild(b); later(()=>b.remove(),2100); };
        for(let i=0;i<5;i++)spawn(); every(spawn,650);
        every(()=>{left--;$("gTime").textContent=left;if(left<=0){clearTimers();field.querySelectorAll("button").forEach(b=>b.disabled=true);feedback("Time! You popped "+score+" bubbles.");saveBest("bubble",score);}},1000);
        $("arcadeStart").disabled=true; feedback("Go! Pop, pop, pop!");
      };
    }
    function clean() {
      shell("Tap every bit of dust and clutter before the timer runs out. Clean the whole room!","Cleaned <b id='gScore'>0</b>/18 &nbsp; Time <b id='gTime'>25</b>s","<div class='clean-room' id='cleanRoom'><span class='room-label'>LIVING ROOM</span></div>");
      $("arcadeStart").onclick=()=>{
        clearTimers();let score=0,left=25,room=$("cleanRoom");room.innerHTML='<span class="room-label">LIVING ROOM</span>';
        const icons=["🧹","🧽","✨","🫧","🧺","🧴"];
        for(let i=0;i<18;i++){const b=document.createElement("button");b.className="clean-dirt";b.type="button";b.textContent=icons[i%icons.length];b.style.left=(5+Math.random()*82)+"%";b.style.top=(15+Math.random()*70)+"%";b.onclick=()=>{if(b.disabled)return;b.disabled=true;b.classList.add("cleaned");b.textContent="✨";score++;$("gScore").textContent=score;if(score===18){clearTimers();feedback("Room spotless! Perfect cleaning!");saveBest("clean",score);}};room.appendChild(b);}
        every(()=>{left--;$("gTime").textContent=left;if(left<=0){clearTimers();room.querySelectorAll("button").forEach(b=>b.disabled=true);feedback("Time! You cleaned "+score+" of 18 spots.");saveBest("clean",score);}},1000);
        $("arcadeStart").disabled=true;feedback("Ready, set, clean!");
      };
    }
    function memory() {
      shell("Find all 8 matching pairs. Flip two cards at a time.","Pairs <b id='gScore'>0</b>/8","<div class='memory-grid' id='memoryGrid'></div>","Shuffle & Play");
      const icons=["🧼","🧽","🪣","🧹","🫧","🧤","🧴","✨"];
      $("arcadeStart").onclick=()=>{
        clearTimers();let cards=[...icons,...icons].sort(()=>Math.random()-.5),open=[],locked=false,pairs=0,moves=0;
        const grid=$("memoryGrid");grid.innerHTML="";
        cards.forEach((v,i)=>{const b=document.createElement("button");b.type="button";b.className="memory-card";b.dataset.value=v;b.dataset.index=i;b.textContent="?";b.onclick=()=>{if(locked||b.classList.contains("matched")||b.classList.contains("flipped"))return;b.classList.add("flipped");b.textContent=v;open.push(b);if(open.length===2){moves++;if(open[0].dataset.value===open[1].dataset.value){open.forEach(x=>x.classList.add("matched"));pairs++;$("gScore").textContent=pairs;open=[];if(pairs===8){feedback("All pairs found in "+moves+" moves!");saveBest("memory",Math.max(1,100-moves));}}else{locked=true;later(()=>{open.forEach(x=>{x.classList.remove("flipped");x.textContent="?";});open=[];locked=false;},700);}}};grid.appendChild(b);});
        $("arcadeStart").disabled=true;feedback("Good luck! Match all eight pairs.");
      };
    }
    function runner() {
      shell("Tap JUMP to leap over the neon blocks. How far can you run?","Distance <b id='gScore'>0</b> &nbsp; Best <b id='gBest'>"+(best.runner||0)+"</b>","<div class='runner-track' id='runnerTrack'><span class='runner-player' id='runnerPlayer'>🏃</span><span class='runner-obstacle' id='runnerObstacle'>▰</span><span class='runner-distance'>RUN!</span></div><button type='button' class='btn btn-outline runner-jump' id='runnerJump'>JUMP ⤴</button>");
      $("arcadeStart").onclick=()=>{
        clearTimers();let score=0,jumping=false,obX=100,ended=false;const player=$("runnerPlayer"),ob=$("runnerObstacle"),track=$("runnerTrack");
        $("arcadeStart").disabled=true;feedback("Tap JUMP to avoid the blocks!");
        const jump=()=>{if(ended||jumping)return;jumping=true;player.classList.add("jumping");later(()=>{jumping=false;player.classList.remove("jumping");},550);};
        $("runnerJump").onclick=jump;track.onclick=jump;
        every(()=>{if(ended)return;score++;$("gScore").textContent=score;obX-=5.2;if(obX< -8){obX=100+Math.random()*35;}ob.style.left=obX+"%";if(obX<19&&obX>8&&!jumping){ended=true;clearTimers();feedback("Crash! You ran "+score+" metres. Try again!");saveBest("runner",score);$("arcadeStart").disabled=false;$("arcadeStart").textContent="Run Again";}},100);
      };
    }
    function match3() {
      shell("Swap two neighbouring gems. Match 3 or more of the same colour to score!","Score <b id='gScore'>0</b>","<div class='match3-grid' id='match3Grid'></div>","New Board");
      $("arcadeStart").onclick=()=>{
        clearTimers();let score=0,first=null,grid=$("match3Grid"),cells=[];
        const gems=["💎","🔷","🟣","🟢","🟡","🔴"];
        const make=()=>Array.from({length:36},()=>gems[Math.floor(Math.random()*gems.length)]);
        cells=make();
        const draw=()=>{grid.innerHTML="";cells.forEach((v,i)=>{const b=document.createElement("button");b.type="button";b.className="match-gem";b.textContent=v;b.dataset.i=i;if(first===i)b.classList.add("selected");b.onclick=()=>tap(i);grid.appendChild(b);});};
        const findMatches=()=>{let set=new Set();for(let r=0;r<6;r++)for(let c=0;c<6;c++){let i=r*6+c;if(c<4&&cells[i]===cells[i+1]&&cells[i]===cells[i+2]){let n=c;while(n<6&&cells[r*6+n]===cells[i])set.add(r*6+n++);}if(r<4&&cells[i]===cells[i+6]&&cells[i]===cells[i+12]){let n=r;while(n<6&&cells[n*6+c]===cells[i])set.add(n++*6+c);}}return set;};
        const resolve=()=>{let m=findMatches();if(!m.size)return false;score+=m.size*10;$("gScore").textContent=score;m.forEach(i=>cells[i]=null);for(let c=0;c<6;c++){let col=[];for(let r=5;r>=0;r--)if(cells[r*6+c])col.push(cells[r*6+c]);while(col.length<6)col.push(gems[Math.floor(Math.random()*gems.length)]);for(let r=5;r>=0;r--)cells[r*6+c]=col[5-r];}return true;};
        const tap=(i)=>{if(first===null){first=i;draw();return;}if(first===i){first=null;draw();return;}let adjacent=Math.abs(first-i)===6||(Math.floor(first/6)===Math.floor(i/6)&&Math.abs(first-i)===1);if(!adjacent){first=i;draw();return;}const from=first;[cells[from],cells[i]]=[cells[i],cells[from]];first=null;if(!resolve())[cells[from],cells[i]]=[cells[i],cells[from]];while(resolve()){}draw();saveBest("match",score);};
        while(resolve()){}draw();$("arcadeStart").disabled=true;feedback("Select a gem, then a neighbour to swap.");
      };
    }
    hub.querySelectorAll("[data-game]").forEach(b=>b.addEventListener("click",()=>choose(b.dataset.game)));
    choose("bubble");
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
    db.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;
      setTimeout(() => refreshAuth(), 0);
    });
    await refreshAuth();
  }

  initialize().catch((error) => {
    console.error("CleanPulse initialization:", error);
    message("authMsg", error.message || "Could not initialize login.", true);
  });
})();