(function () {
  const content = document.querySelector("#admin-content");
  const nav = document.querySelector(".admin-nav");
  const views = {
    overview: "Overview",
    homepage: "Homepage",
    performers: "Performers",
    packages: "Packages",
    events: "Tour dates",
    testimonials: "Testimonials",
    bookings: "Enquiries",
    settings: "Settings & backup",
  };
  const fields = {
    performers: [
      ["name", "Name", "text", true],
      ["label", "Performer style", "text", true],
      ["city", "Home city", "text", true],
      ["rating", "Guest rating", "text", true],
      ["image", "Portrait image URL", "url", true, "field--wide"],
    ],
    packages: [
      ["name", "Package name", "text", true],
      ["price", "Price label", "text", true],
      ["detail", "Short details", "text", true],
      ["icon", "Icon / symbol", "text", false],
      ["description", "Description", "textarea", true, "field--wide"],
      ["featured", "Feature this package", "checkbox", false],
    ],
    events: [
      ["date", "Date", "date", true],
      ["city", "City", "text", true],
      ["venue", "Venue", "text", true],
      ["tickets", "Ticket link", "text", false, "field--wide"],
    ],
    testimonials: [
      ["name", "Guest name", "text", true],
      ["city", "City", "text", true],
      ["text", "Review text", "textarea", true, "field--wide"],
    ],
  };

  const safe = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
  const safeUrl = (value) => /^(https?:\/\/)/i.test(String(value || "").trim()) ? String(value).trim() : "#";
  const getData = () => window.MagicMenData.get();
  let currentView = "overview";
  let toastTimer;

  function notify(message, isError = false) {
    let toast = document.querySelector(".toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "toast";
      document.body.append(toast);
    }
    toast.textContent = message;
    toast.classList.toggle("toast--error", isError);
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast.hidden = true; }, 2500);
  }

  function reportError(error, action) {
    console.error(`Could not ${action}.`, error);
    notify(`Could not ${action}. Please try again.`, true);
  }

  function updateCounts(data) {
    document.querySelector("#performer-count").textContent = data.performers.length;
    const newBookings = data.bookings.filter((booking) => booking.status === "New").length;
    document.querySelector("#booking-count").textContent = newBookings;
  }

  function pageHeading(kicker, title, description, action = "") {
    return `<div class="page-heading"><div><div class="eyebrow">${safe(kicker)}</div><h1>${safe(title)}</h1><p>${safe(description)}</p></div>${action}</div>`;
  }

  function renderOverview() {
    const data = getData();
    const latestBookings = data.bookings.slice(0, 4);
    const nextEvents = data.events.slice().sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
    content.innerHTML = `
      ${pageHeading("GOOD EVENING", "Your control room.", "A quick pulse check on the Magic Men Australia website.")}
      <div class="stat-grid">
        <article class="stat-card"><div class="stat-card__top">Performers <span class="stat-icon">♙</span></div><strong>${data.performers.length}</strong><small>Profiles on the public site</small></article>
        <article class="stat-card"><div class="stat-card__top">Experiences <span class="stat-icon">✦</span></div><strong>${data.packages.length}</strong><small>Packages ready to explore</small></article>
        <article class="stat-card"><div class="stat-card__top">Upcoming dates <span class="stat-icon">◷</span></div><strong>${nextEvents.length}</strong><small>Tour dates on your calendar</small></article>
        <article class="stat-card"><div class="stat-card__top">New enquiries <span class="stat-icon">▤</span></div><strong>${data.bookings.filter((booking) => booking.status === "New").length}</strong><small>Waiting for a response</small></article>
      </div>
      <div class="dashboard-grid">
        <section class="panel"><div class="panel-heading"><h2>Upcoming tour dates</h2><button class="small-button" data-go="events">Manage dates ↗</button></div><div class="panel-body">
          ${nextEvents.length ? nextEvents.map((event) => {
            const date = new Date(`${event.date}T12:00:00`);
            return `<div class="event-mini"><div class="mini-date"><strong>${date.toLocaleDateString("en-AU", { day: "2-digit" })}</strong><small>${date.toLocaleDateString("en-AU", { month: "short" })}</small></div><div class="mini-main"><strong>${safe(event.city)} · ${safe(event.venue)}</strong><span>${date.toLocaleDateString("en-AU", { weekday: "long", year: "numeric" })}</span></div><span class="mini-tag">ON SALE</span></div>`;
          }).join("") : '<div class="empty-panel">No tour dates yet. Add one to start building your calendar.</div>'}
        </div></section>
        <section class="panel"><div class="panel-heading"><h2>Latest enquiries</h2><button class="small-button" data-go="bookings">Open inbox ↗</button></div><div class="panel-body">
          ${latestBookings.length ? latestBookings.map((booking) => `<div class="enquiry-mini"><div class="mini-main"><strong>${safe(booking.name)} · ${safe(booking.occasion)}</strong><span>${safe(booking.city)} · ${new Date(booking.createdAt).toLocaleDateString("en-AU")}</span></div><span class="status-pill status-pill--${safe(booking.status.toLowerCase())}">${safe(booking.status)}</span></div>`).join("") : '<div class="empty-panel">No enquiries just yet. New booking form submissions will appear here.</div>'}
        </div></section>
      </div>`;
  }

  function fieldControl(definition, value) {
    const [key, label, type, required, wide] = definition;
    const requiredAttr = required ? "required" : "";
    const wideClass = wide || "";
    if (type === "textarea") return `<label class="field ${wideClass}">${safe(label)}<textarea name="${safe(key)}" ${requiredAttr}>${safe(value)}</textarea></label>`;
    if (type === "checkbox") return `<label class="check-field ${wideClass}"><input type="checkbox" name="${safe(key)}" ${value ? "checked" : ""} /> ${safe(label)}</label>`;
    return `<label class="field ${wideClass}">${safe(label)}<input name="${safe(key)}" type="${safe(type)}" value="${safe(value)}" ${requiredAttr} /></label>`;
  }

  function renderEntity(view, editId) {
    const data = getData();
    const selected = data[view].find((item) => item.id === editId);
    const title = views[view];
    const action = `<button class="primary-button" data-new="${view}">＋ Add ${view === "events" ? "date" : view === "testimonials" ? "review" : view === "packages" ? "package" : "performer"}</button>`;
    const descriptions = {
      performers: "Manage the people guests can meet at a Magic Men event.",
      packages: "Set up the experiences guests can explore and enquire about.",
      events: "Keep live show dates, venues and ticket links up to date.",
      testimonials: "Share guest feedback and the cities they came from.",
    };
    const rows = data[view].map((item) => {
      const subtitle = view === "performers" ? `${item.label} · ${item.city}` :
        view === "packages" ? `${item.price} · ${item.detail}` :
          view === "events" ? `${item.venue} · ${new Date(`${item.date}T12:00:00`).toLocaleDateString("en-AU")}` :
            `${item.city} · “${item.text.slice(0, 70)}${item.text.length > 70 ? "…" : ""}”`;
      const image = view === "performers" ? `<img class="list-row__image" src="${safe(safeUrl(item.image))}" alt="" />` : "";
      return `<div class="list-row">${image}<div class="list-row__main"><strong>${safe(item.name || item.city)}</strong><span>${safe(subtitle)}</span></div><div class="list-row__actions"><button class="small-button" data-edit="${safe(item.id)}" data-entity="${view}">Edit</button><button class="small-button" data-delete="${safe(item.id)}" data-entity="${view}" aria-label="Delete ${safe(item.name || item.city)}">Delete</button></div></div>`;
    }).join("");
    const formFields = fields[view].map((definition) => fieldControl(definition, selected?.[definition[0]] ?? (definition[0] === "tickets" ? "#book" : ""))).join("");
    content.innerHTML = `
      ${pageHeading("SITE CONTENT", title, descriptions[view], action)}
      <div class="content-layout">
        <div>
          <section class="panel"><div class="panel-heading"><h2>Published ${safe(title.toLowerCase())}</h2><span>${data[view].length} total</span></div><div>${rows || '<div class="empty-panel">Nothing here yet. Use the add button to create your first item.</div>'}</div></section>
        </div>
        <form class="editor-card" id="entity-form" data-entity="${view}">
          <input type="hidden" name="id" value="${safe(selected?.id || "")}" />
          <h2>${selected ? "Edit item" : `Add ${view === "events" ? "tour date" : view === "testimonials" ? "testimonial" : view === "packages" ? "package" : "performer"}`}</h2>
          <p>Changes are saved to MongoDB and reflected on the public homepage.</p>
          <div class="form-grid">${formFields}</div>
          <div class="button-row"><button class="primary-button" type="submit">${selected ? "Save changes" : "Add to site"}</button>${selected ? '<button class="secondary-button" type="button" data-cancel-edit>Cancel</button>' : ""}</div>
        </form>
      </div>`;
  }

  function renderHomepage() {
    const settings = getData().settings;
    content.innerHTML = `
      ${pageHeading("SITE CONTENT", "Homepage story.", "Edit the hero message, the contact details and the announcement banner.")}
      <form class="editor-card" id="homepage-form">
        <h2>First impression</h2><p>These details appear in the homepage hero and booking section.</p>
        <div class="form-grid">
          ${[
            ["brand", "Brand name", settings.brand, "text"],
            ["eyebrow", "Short eyebrow", settings.eyebrow, "text"],
            ["headline", "Hero headline (use a new line for a second line)", settings.headline, "textarea"],
            ["intro", "Hero introduction", settings.intro, "textarea"],
            ["heroImage", "Hero image URL", settings.heroImage, "url"],
            ["announcement", "Announcement banner", settings.announcement, "text"],
            ["phone", "Contact phone", settings.phone, "tel"],
            ["email", "Contact email", settings.email, "email"],
          ].map(([name, label, value, type]) => fieldControl([name, label, type, true, "field--wide"], value)).join("")}
        </div>
        <div class="button-row"><button class="primary-button" type="submit">Save homepage</button><a class="secondary-button" href="index.html" target="_blank" rel="noreferrer">Preview site ↗</a></div>
      </form>`;
  }

  function renderBookings() {
    const bookings = getData().bookings;
    content.innerHTML = `
      ${pageHeading("INBOX", "Enquiries.", "Follow up with people planning an event. New forms from the public site appear here.")}
      <section class="panel"><div class="panel-heading"><h2>Booking enquiries</h2><span>${bookings.length} total</span></div>
        <div class="table-wrap"><table class="data-table"><thead><tr><th>Guest</th><th>Occasion / city</th><th>Message</th><th>Received</th><th>Status</th><th></th></tr></thead><tbody>
        ${bookings.length ? bookings.map((booking) => `<tr><td><strong>${safe(booking.name)}</strong><br /><a class="muted" href="mailto:${safe(booking.email)}">${safe(booking.email)}</a></td><td>${safe(booking.occasion)}<br /><span class="muted">${safe(booking.city)}</span></td><td class="message-cell">${safe(booking.message || "—")}</td><td class="muted">${new Date(booking.createdAt).toLocaleDateString("en-AU")}</td><td><select class="status-select" data-status="${safe(booking.id)}"><option ${booking.status === "New" ? "selected" : ""}>New</option><option ${booking.status === "Contacted" ? "selected" : ""}>Contacted</option><option ${booking.status === "Booked" ? "selected" : ""}>Booked</option></select></td><td><button class="small-button" data-delete-booking="${safe(booking.id)}">Delete</button></td></tr>`).join("") : '<tr><td colspan="6"><div class="empty-panel">Your inbox is clear. Enquiries submitted through the homepage form will be listed here.</div></td></tr>'}
        </tbody></table></div>
      </section>
      <p class="field-hint" style="margin-top:12px">Enquiries submitted on the public site are stored in the shared database.</p>`;
  }

  function renderSettings() {
    content.innerHTML = `
      ${pageHeading("SITE SETTINGS", "Settings & backup.", "Export your content, restore from a saved file, or return to the original sample content.")}
      <div class="settings-grid">
        <section class="editor-card"><h2>Content backup</h2><p>Keep a copy of your performers, experiences, tour dates, reviews, site details and enquiries.</p><div class="button-row"><button class="primary-button" data-export>Download JSON backup</button><label class="secondary-button upload-button">Restore JSON backup<input id="import-file" type="file" accept="application/json,.json" hidden /></label></div><p class="field-hint" style="margin-top:13px">Restoring replaces the current shared content and enquiries.</p></section>
        <section class="editor-card"><h2>Reset site content</h2><p>Reset the website to its original sample content. This will remove saved edits and enquiries from the database.</p><button class="danger-button" data-reset>Restore sample content</button></section>
        <section class="side-note"><strong>Where your data lives</strong>Site content and booking enquiries are stored in the shared MongoDB database. Keep your database credentials private and configure Render with a persistent MongoDB connection string.</section>
        <section class="side-note"><strong>Public homepage</strong><a href="index.html" target="_blank" rel="noreferrer">Open the public website in a new tab ↗</a></section>
      </div>`;
  }

  function render(view = currentView, editId) {
    currentView = view;
    document.querySelectorAll(".nav-item[data-view]").forEach((item) => item.classList.toggle("is-active", item.dataset.view === view));
    document.querySelector("#breadcrumb-current").textContent = views[view];
    updateCounts(getData());
    if (view === "overview") renderOverview();
    else if (view === "homepage") renderHomepage();
    else if (["performers", "packages", "events", "testimonials"].includes(view)) renderEntity(view, editId);
    else if (view === "bookings") renderBookings();
    else renderSettings();
  }

  nav.addEventListener("click", (event) => {
    const item = event.target.closest("[data-view]");
    if (item) render(item.dataset.view);
  });

  content.addEventListener("click", async (event) => {
    const target = event.target.closest("button");
    if (!target) return;
    if (target.dataset.go) return render(target.dataset.go);
    if (target.dataset.new) return render(target.dataset.new);
    if (target.hasAttribute("data-cancel-edit")) return render(currentView);
    if (target.dataset.edit) return render(target.dataset.entity, target.dataset.edit);
    if (target.dataset.delete) {
      if (!window.confirm("Delete this item from the public site?")) return;
      try {
        const data = getData();
        data[target.dataset.entity] = data[target.dataset.entity].filter((item) => item.id !== target.dataset.delete);
        await window.MagicMenData.save(data);
        render(currentView);
        notify("Item removed from the site.");
      } catch (error) {
        reportError(error, "remove this item");
      }
      return;
    }
    if (target.dataset.deleteBooking) {
      if (!window.confirm("Delete this enquiry?")) return;
      try {
        await window.MagicMenData.deleteBooking(target.dataset.deleteBooking);
        render("bookings");
        notify("Enquiry deleted.");
      } catch (error) {
        reportError(error, "delete the enquiry");
      }
      return;
    }
    if (target.hasAttribute("data-export")) {
      const blob = new Blob([JSON.stringify(getData(), null, 2)], { type: "application/json" });
      const anchor = document.createElement("a");
      anchor.href = URL.createObjectURL(blob);
      anchor.download = `magic-men-content-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(anchor.href);
      return notify("Backup downloaded.");
    }
    if (target.hasAttribute("data-reset")) {
      if (!window.confirm("Reset all content and remove saved enquiries? This cannot be undone without a backup.")) return;
      try {
        await window.MagicMenData.reset();
        render("settings");
        notify("Sample content restored.");
      } catch (error) {
        reportError(error, "restore sample content");
      }
      return;
    }
  });

  content.addEventListener("submit", async (event) => {
    const form = event.target;
    if (form.getAttribute("id") === "homepage-form") {
      event.preventDefault();
      const data = getData();
      new FormData(form).forEach((value, key) => { data.settings[key] = String(value).trim(); });
      try {
        await window.MagicMenData.save(data);
        render("homepage");
        notify("Homepage content saved.");
      } catch (error) {
        reportError(error, "save homepage content");
      }
      return;
    }
    if (form.getAttribute("id") !== "entity-form") return;
    event.preventDefault();
    if (!form.reportValidity()) return;
    const formData = new FormData(form);
    const entity = form.dataset.entity;
    const id = formData.get("id") || `${entity.slice(0, -1)}-${Date.now()}`;
    const values = {};
    fields[entity].forEach(([key, , type]) => {
      values[key] = type === "checkbox" ? form.elements[key].checked : String(formData.get(key) || "").trim();
    });
    const data = getData();
    const existing = data[entity].findIndex((item) => item.id === id);
    if (existing < 0) data[entity].push({ id, ...values });
    else data[entity][existing] = { ...data[entity][existing], ...values, id };
    try {
      await window.MagicMenData.save(data);
      render(entity);
      notify(existing < 0 ? "Added to the public site." : "Changes saved.");
    } catch (error) {
      reportError(error, "save site content");
    }
  });

  content.addEventListener("change", async (event) => {
    if (event.target.matches("[data-status]")) {
      try {
        await window.MagicMenData.updateBookingStatus(event.target.dataset.status, event.target.value);
        updateCounts(getData());
        notify("Enquiry status updated.");
      } catch (error) {
        reportError(error, "update enquiry status");
      }
    }
    if (event.target.id === "import-file" && event.target.files[0]) {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const imported = JSON.parse(reader.result);
          const arrays = ["performers", "packages", "events", "testimonials", "bookings"];
          if (!imported.settings || arrays.some((key) => !Array.isArray(imported[key]))) throw new Error("The backup is missing required content sections.");
          await window.MagicMenData.restore(imported);
          render("settings");
          notify("Backup restored.");
        } catch (error) {
          reportError(error, "restore the backup");
        }
      };
      reader.onerror = () => window.alert("Could not read the selected backup file.");
      reader.readAsText(event.target.files[0]);
    }
  });

  document.querySelector("#sidebar-toggle").addEventListener("click", () => {
    document.querySelector("#sidebar").classList.toggle("is-open");
  });
  document.addEventListener("click", (event) => {
    const sidebar = document.querySelector("#sidebar");
    if (window.innerWidth <= 740 && sidebar.classList.contains("is-open") &&
        !sidebar.contains(event.target) && !event.target.closest("#sidebar-toggle")) sidebar.classList.remove("is-open");
  });

  content.innerHTML = '<div class="empty-panel">Loading admin content…</div>';
  window.MagicMenData.getAdmin()
    .then(() => render("overview"))
    .catch((error) => {
      console.error("Could not load admin content.", error);
      content.innerHTML = '<div class="side-note"><strong>Could not load admin content</strong>Refresh the page. If your session expired, <a href="/admin/login">sign in again</a>.</div>';
    });
})();
