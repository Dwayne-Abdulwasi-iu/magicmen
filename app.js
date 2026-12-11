(function () {
  let data;
  const $ = (selector) => document.querySelector(selector);
  const safe = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character]);
  const safeUrl = (value, fallback = "#") => {
    const url = String(value || "").trim();
    return /^(https?:\/\/|#)/i.test(url) ? url : fallback;
  };

  function setText(selector, value) {
    const element = $(selector);
    if (element && value) element.textContent = value;
  }

  function renderSettings() {
    const settings = data.settings;
    setText("#brand-name", settings.brand);
    setText("#footer-brand", settings.brand);
    setText("#announcement-text", settings.announcement);
    setText("#hero-eyebrow", settings.eyebrow);
    $("#hero-title").innerHTML = safe(settings.headline).replace(/\n/g, "<br />");
    setText("#hero-intro", settings.intro);
    $("#hero-image").style.backgroundImage = `url("${safeUrl(settings.heroImage, "")}")`;
    setText("#booking-email", settings.email);
    $("#booking-email-link").href = `mailto:${encodeURIComponent(settings.email)}`;
    $("#footer-phone").href = `tel:${settings.phone.replace(/[^\d+]/g, "")}`;
    setText("#footer-phone", `Call ${settings.phone}`);
    $("#current-year").textContent = new Date().getFullYear();
  }

  function renderPerformers() {
    $("#performer-grid").innerHTML = data.performers.map((person, index) => `
      <article class="performer-card">
        <div class="performer-card__image">
          <img src="${safe(safeUrl(person.image))}" alt="${safe(person.name)}, ${safe(person.label)}" loading="lazy" />
          <span class="performer-card__number">0${index + 1}</span>
          <span class="performer-card__rating">★ ${safe(person.rating)}</span>
          <a href="#book" class="performer-card__arrow" aria-label="Ask about ${safe(person.name)}">↗</a>
        </div>
        <div class="performer-card__details"><div><h3>${safe(person.name)}</h3><span>${safe(person.label)}</span></div><small>${safe(person.city)}</small></div>
      </article>
    `).join("");
  }

  function renderPackages() {
    $("#package-grid").innerHTML = data.packages.map((item, index) => `
      <article class="package-card ${item.featured ? "package-card--featured" : ""}">
        <div class="package-card__top"><span class="package-card__icon">${safe(item.icon || "✦")}</span><span class="package-card__index">0${index + 1}</span></div>
        <h3>${safe(item.name)}</h3>
        <p>${safe(item.description)}</p>
        <div class="package-card__meta"><span>${safe(item.detail)}</span><strong>${safe(item.price)}</strong></div>
        <a href="#book" class="package-card__link">Explore this experience <span>↗</span></a>
      </article>
    `).join("");
  }

  function renderEvents() {
    if (!data.events.length) {
      $("#tour-list").innerHTML = '<div class="empty-state">New dates are on the way. Join the list and we’ll let you know.</div>';
      return;
    }
    $("#tour-list").innerHTML = data.events.slice().sort((a, b) => a.date.localeCompare(b.date)).map((event) => {
      const date = new Date(`${event.date}T12:00:00`);
      return `
        <article class="tour-row">
          <div class="tour-row__date"><strong>${date.toLocaleDateString("en-AU", { day: "2-digit" })}</strong><span>${date.toLocaleDateString("en-AU", { month: "short" })}</span></div>
          <div class="tour-row__place"><h3>${safe(event.city)}</h3><span>${safe(event.venue)}</span></div>
          <a class="tour-row__ticket" href="${safe(safeUrl(event.tickets, "#book"))}">Tickets <span>↗</span></a>
        </article>
      `;
    }).join("");
  }

  function renderTestimonials() {
    $("#testimonial-grid").innerHTML = data.testimonials.map((review) => `
      <article class="testimonial-card">
        <div class="testimonial-card__stars" aria-label="5 out of 5 stars">★★★★★</div>
        <blockquote>“${safe(review.text)}”</blockquote>
        <div class="testimonial-card__author"><span class="review-avatar">${safe(review.name.charAt(0))}</span><span><strong>${safe(review.name)}</strong><small>${safe(review.city)} · Verified guest</small></span><span class="review-check">✓</span></div>
      </article>
    `).join("");
  }

  const nav = $("#main-nav");
  const menuToggle = $("#menu-toggle");
  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    nav.classList.toggle("is-open", !isOpen);
  });
  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      nav.classList.remove("is-open");
      menuToggle.setAttribute("aria-expanded", "false");
    }
  });

  $("#booking-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const formData = new FormData(form);
    const feedback = $("#form-feedback");
    feedback.textContent = "Sending your enquiry…";
    try {
      await window.MagicMenData.submitBooking({
        name: formData.get("name").trim(),
        email: formData.get("email").trim(),
        occasion: formData.get("occasion"),
        city: formData.get("city").trim(),
        message: formData.get("message").trim(),
      });
      feedback.textContent = "Thanks! Your enquiry has been sent — our team will be in touch shortly.";
      form.reset();
    } catch (error) {
      console.error("Could not submit booking enquiry.", error);
      feedback.textContent = "We couldn’t send your enquiry just now. Please try again or email us directly.";
    }
  });

  async function initialize() {
    try {
      data = await window.MagicMenData.getPublic();
      renderSettings();
      renderPerformers();
      renderPackages();
      renderEvents();
      renderTestimonials();
    } catch (error) {
      console.error("Could not load public site content.", error);
      const notice = document.querySelector("#site-error");
      notice.hidden = false;
      notice.textContent = "We’re having trouble loading the site right now. Please refresh in a moment or contact our team.";
    }
  }

  initialize();
})();
