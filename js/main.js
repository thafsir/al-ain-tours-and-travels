(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const cfg = window.AL_AIN_CONFIG || {};
  const header = $(".site-header"), nav = $("#nav"), burger = $("#burger");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  $("#year").textContent = new Date().getFullYear();

  /* header shadow + mobile menu */
  const onScroll = () => header.classList.toggle("scrolled", scrollY > 12);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();
  const setMenu = (open) => { nav.classList.toggle("open", open); burger.setAttribute("aria-expanded", open); burger.setAttribute("aria-label", open ? "Close menu" : "Open menu"); };
  burger.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));

  /* smooth scrolling for every in-page link (CSS handles offset via scroll-padding) */
  const goTo = (hash) => {
    const el = hash === "#top" ? document.body : $(hash);
    if (!el) return;
    const y = hash === "#top" ? 0 : el.getBoundingClientRect().top + scrollY - (header.offsetHeight - 2);
    scrollTo({ top: Math.max(0, y), behavior: reduce ? "auto" : "smooth" });
    history.replaceState(null, "", hash === "#top" ? location.pathname : hash);
  };
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute("href") === "#") return;
    e.preventDefault(); setMenu(false);
    if (a.dataset.service) { setService(a.dataset.service); goTo("#contact"); return; }
    goTo(a.getAttribute("href"));
  });

  /* highlight the current section in the nav */
  const links = $$(".nav a");
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) links.forEach((l) => l.classList.toggle("active", l.getAttribute("href") === "#" + en.target.id));
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  $$("main section[id]").forEach((s) => spy.observe(s));

  /* enquiry form */
  const form = $("#enquiry-form"), select = $("#service_required"), travel = $("#travel-fields");
  const btn = $("#submit-btn"), formError = $("#form-error"), success = $("#success");
  const TRAVEL = ["Flight Ticket Booking", "Bus Ticket Booking", "Train Ticket Booking"];
  const today = new Date(); today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
  $("#travel_date").min = today.toISOString().slice(0, 10);

  const syncTravel = () => { travel.hidden = !TRAVEL.includes(select.value); };
  function setService(v) {
    select.value = v; syncTravel(); clearErr(select);
    setTimeout(() => $("#full_name").focus({ preventScroll: true }), reduce ? 0 : 700);
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-service]");
    if (b) { setService(b.dataset.service); goTo("#contact"); }
  });
  select.addEventListener("change", syncTravel);

  const err = (el, msg) => { el.classList.add("invalid"); const n = $(`[data-for="${el.id}"]`); if (n) n.textContent = msg; };
  const clearErr = (el) => { el.classList.remove("invalid"); const n = $(`[data-for="${el.id}"]`); if (n) n.textContent = ""; };
  $$("input,select,textarea", form).forEach((el) => el.addEventListener("input", () => clearErr(el)));

  const clean = (v) => v.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim();
  const cleanMsg = (v) => v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/g, "").trim();

  function validate() {
    let first = null, ok = true;
    const bad = (el, m) => { err(el, m); ok = false; first = first || el; };
    const name = clean($("#full_name").value), phone = $("#phone_number").value.trim(), mail = $("#email").value.trim();
    if (name.length < 2) bad($("#full_name"), "Please enter your full name.");
    if (!/^[0-9+()\s-]{7,20}$/.test(phone)) bad($("#phone_number"), "Enter a valid phone number (7 to 20 digits).");
    if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) bad($("#email"), "Enter a valid email address or leave it blank.");
    if (!select.value) bad(select, "Please choose a service.");
    const p = $("#passengers").value;
    if (!travel.hidden && p && (!Number.isInteger(+p) || +p < 1 || +p > 50)) bad($("#passengers"), "Enter 1 to 50 passengers.");
    if (first) first.focus();
    return ok;
  }

  let sending = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sending) return;
    formError.hidden = true;
    $$(".invalid", form).forEach(clearErr);
    if (form.website.value) return; // honeypot: bots only
    if (!validate()) return;

    const isTravel = !travel.hidden;
    const opt = (v, n) => { const c = clean(v).slice(0, n); return c || null; };
    const payload = {
      full_name: clean($("#full_name").value).slice(0, 100),
      phone_number: $("#phone_number").value.trim(),
      email: opt($("#email").value, 254),
      service_required: select.value,
      travel_from: isTravel ? opt($("#travel_from").value, 100) : null,
      travel_to: isTravel ? opt($("#travel_to").value, 100) : null,
      travel_date: isTravel && $("#travel_date").value ? $("#travel_date").value : null,
      passengers: isTravel && $("#passengers").value ? parseInt($("#passengers").value, 10) : null,
      message: cleanMsg($("#message").value).slice(0, 2000) || null,
    };

    sending = true; btn.disabled = true; $(".label", btn).textContent = "Sending…";
    try {
      const res = await fetch(`${cfg.supabaseUrl}/rest/v1/customer_enquiries`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: cfg.supabaseAnonKey,
          Authorization: `Bearer ${cfg.supabaseAnonKey}`,
          Prefer: "return=minimal",
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("status " + res.status);
      form.reset(); syncTravel();
      success.hidden = false;
      $("#again").focus({ preventScroll: true });
    } catch (_) {
      // Details stay out of the UI on purpose.
      formError.textContent = "We could not send your enquiry right now. Please try again, or call us or WhatsApp +91 9663412578.";
      formError.hidden = false;
    } finally {
      sending = false; btn.disabled = false; $(".label", btn).textContent = "Send enquiry";
    }
  });
  $("#again").addEventListener("click", () => { success.hidden = true; $("#full_name").focus(); });
})();
