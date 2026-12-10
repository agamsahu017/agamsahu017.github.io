// Kodivo Team portal: login, attendance and daily updates.
(function () {
  const API = "https://kodivo-team.agamsahu017.workers.dev";
  const TOKEN_KEY = "kodivo-team-token";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
    set(v) { try { v ? localStorage.setItem(TOKEN_KEY, v) : localStorage.removeItem(TOKEN_KEY); } catch {} },
  };
  let token = store.get();
  let me = null;
  let people = [];

  // ---------- theme ----------
  const root = document.documentElement;
  const themeBtn = $("themeToggle");
  const applyTheme = (t) => { root.setAttribute("data-theme", t); themeBtn.textContent = t === "dark" ? "☀️" : "🌙"; };
  let savedTheme = null;
  try { savedTheme = localStorage.getItem("theme"); } catch {}
  applyTheme(savedTheme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  themeBtn.addEventListener("click", () => {
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem("theme", next); } catch {}
  });

  // ---------- utils ----------
  let toastTimer;
  function toast(msg, isErr) {
    const t = $("toast");
    t.textContent = msg;
    t.className = "toast show" + (isErr ? " err" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.className = "toast"), 3200);
  }

  async function api(path, opts = {}) {
    const res = await fetch(API + path, {
      method: opts.method || "GET",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    if (opts.raw && res.ok) return res;
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && token && path !== "/api/login") { logout(); throw new Error(data.error || "Please log in again."); }
    if (!res.ok) throw new Error(data.error || "Something went wrong.");
    return data;
  }

  // Run an async action from a form/button with a busy state and a toast.
  async function act(btn, fn, okMsg) {
    if (btn) btn.disabled = true;
    try { await fn(); if (okMsg) toast(okMsg); }
    catch (e) { toast(e.message, true); }
    finally { if (btn) btn.disabled = false; }
  }

  const istNow = () => new Date(Date.now() + 5.5 * 3600000);
  const thisMonth = () => istNow().toISOString().slice(0, 7);
  const timeOf = (ts) => ts ? new Date(ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "";
  const hhmm = (ts) => ts ? new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }) : "";
  const hoursOf = (a, b) => a && b ? ((new Date(b) - new Date(a)) / 3600000).toFixed(1) : "";
  const niceDate = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const LABEL = { present: "Present", half_day: "Half day", absent: "Absent", leave: "Leave", leave_requested: "Leave requested", holiday: "Holiday", sunday: "Sunday", none: "Not yet" };
  const badge = (s) => `<span class="badge b-${esc(s)}">${esc(LABEL[s] || s)}</span>`;

  function show(view) {
    ["loginView", "setupView", "staffView", "adminView"].forEach((v) => $(v).classList.toggle("hidden", v !== view));
    $("logoutBtn").classList.toggle("hidden", !me);
    $("whoami").textContent = me ? `${me.name}${me.role === "admin" ? " · Admin" : ""}` : "";
  }

  function logout() {
    token = null; me = null; store.set(null);
    show("loginView");
  }
  $("logoutBtn").addEventListener("click", logout);

  // ---------- month table (shared) ----------
  function daysOfMonth(month) {
    const [y, m] = month.split("-").map(Number);
    const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  }

  function renderMonth(data, summaryEl, tableEl, editable) {
    const s = data.summary;
    summaryEl.innerHTML = [
      ["Present", s.present], ["Half day", s.half_day], ["Leave", s.leave], ["Absent", s.absent],
      ["Working days", s.working_days], ["Hours", s.hours],
    ].map(([k, v]) => `<div class="chip"><b>${v}</b>${k}</div>`).join("");
    const att = Object.fromEntries(data.attendance.map((r) => [r.day, r]));
    const upd = Object.fromEntries(data.updates.map((r) => [r.day, r]));
    const today = istNow().toISOString().slice(0, 10);
    const rows = daysOfMonth(data.month).filter((d) => d <= today || att[d]).reverse().map((d) => {
      const a = att[d], u = upd[d];
      const sunday = new Date(d + "T00:00:00Z").getUTCDay() === 0;
      const status = a ? a.status : sunday ? "sunday" : d < today ? "absent" : "none";
      const notes = [a?.note && `📝 ${a.note}`, a?.admin_note && `🛡️ ${a.admin_note}`].filter(Boolean).map(esc).join("<br>");
      const work = u ? `${esc(u.did)}${u.plan ? `\n<b>Next:</b> ${esc(u.plan)}` : ""}${u.blockers ? `\n<span class="blocker"><b>Blocker:</b> ${esc(u.blockers)}</span>` : ""}${u.admin_comment ? `\n<b>💬 Admin:</b> ${esc(u.admin_comment)}` : ""}` : "";
      const edit = editable ? `<td><button class="link-btn" data-edit="${d}">Edit</button></td>` : "";
      return `<tr${d > today ? ' class="future"' : ""}><td>${niceDate(d)}${d > today ? '<div class="small muted">upcoming</div>' : ""}</td><td>${badge(status)}${notes ? `<div class="small muted">${notes}</div>` : ""}</td><td>${timeOf(a?.check_in)}</td><td>${timeOf(a?.check_out)}</td><td>${hoursOf(a?.check_in, a?.check_out)}</td><td class="upd">${work}</td>${edit}</tr>`;
    });
    tableEl.innerHTML = `<thead><tr><th>Date</th><th>Status</th><th>In</th><th>Out</th><th>Hours</th><th>Work done</th>${editable ? "<th></th>" : ""}</tr></thead><tbody>${rows.join("") || `<tr><td colspan="7" class="muted">No days yet.</td></tr>`}</tbody>`;
    if (editable) {
      tableEl.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => {
        const d = b.dataset.edit;
        openEdit(data.user, d, att[d], loadAdminMonth);
      }));
    }
  }

  // ---------- staff ----------
  async function loadStaff() {
    const data = await api("/api/me");
    const a = data.attendance, u = data.update;
    $("todayLabel").textContent = niceDate(data.today);
    const status = a ? a.status : "none";
    $("todayStatus").innerHTML = `<div>Status: ${badge(status)}</div>
      <div>Check in: <b>${timeOf(a?.check_in) || "—"}</b> · Check out: <b>${timeOf(a?.check_out) || "—"}</b>${a?.check_in && a?.check_out ? ` · ${hoursOf(a.check_in, a.check_out)} hrs` : ""}</div>`;
    $("checkinBtn").disabled = !!a?.check_in;
    $("checkoutBtn").disabled = !a?.check_in || !!a?.check_out;
    const f = $("updateForm");
    if (u) { f.did.value = u.did || ""; f.plan.value = u.plan || ""; f.blockers.value = u.blockers || ""; }
    $("todayComment").classList.toggle("hidden", !u?.admin_comment);
    $("todayComment").textContent = u?.admin_comment ? `💬 Admin: ${u.admin_comment}` : "";
    await loadMyMonth();
  }

  async function loadMyMonth() {
    const data = await api("/api/my?month=" + ($("myMonth").value || thisMonth()));
    renderMonth(data, $("mySummary"), $("myTable"), false);
  }

  $("checkinBtn").addEventListener("click", (e) => act(e.currentTarget, async () => { await api("/api/checkin", { method: "POST", body: {} }); await loadStaff(); }, "Checked in. Have a good day!"));
  $("checkoutBtn").addEventListener("click", (e) => act(e.currentTarget, async () => { await api("/api/checkout", { method: "POST", body: {} }); await loadStaff(); }, "Checked out. See you tomorrow!"));
  $("updateForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    act(f.querySelector("button"), async () => {
      await api("/api/update", { method: "POST", body: { did: f.did.value, plan: f.plan.value, blockers: f.blockers.value } });
      await loadStaff();
    }, "Update saved.");
  });
  $("leaveForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    act(f.querySelector("button"), async () => {
      await api("/api/leave", { method: "POST", body: { day: f.day.value, reason: f.reason.value } });
      f.reset(); await loadMyMonth();
    }, "Leave request sent.");
  });
  $("pwForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    act(f.querySelector("button"), async () => {
      await api("/api/password", { method: "POST", body: { current: f.current.value, password: f.password.value } });
      f.reset();
    }, "Password changed.");
  });
  $("myMonth").addEventListener("change", () => act(null, loadMyMonth));

  // ---------- admin ----------
  document.querySelectorAll("#adminView .tab").forEach((t) => t.addEventListener("click", () => {
    document.querySelectorAll("#adminView .tab").forEach((x) => x.classList.toggle("active", x === t));
    ["day", "month", "enquiries", "leads", "certs", "people"].forEach((k) => $("tab-" + k).classList.toggle("hidden", k !== t.dataset.tab));
    if (t.dataset.tab === "certs") act(null, loadCerts);
    if (t.dataset.tab === "enquiries") act(null, loadEnquiries);
    if (t.dataset.tab === "day") act(null, loadAdminDay);
    if (t.dataset.tab === "month") act(null, loadAdminMonth);
    if (t.dataset.tab === "leads") { $("tab-leads").appendChild($("leadsPanel")); act(null, loadLeads); }
    if (t.dataset.tab === "people") act(null, loadPeople);
  }));
  document.querySelectorAll("#staffView .tab").forEach((t) => t.addEventListener("click", () => {
    document.querySelectorAll("#staffView .tab").forEach((x) => x.classList.toggle("active", x === t));
    ["day", "leads"].forEach((k) => $("stab-" + k).classList.toggle("hidden", k !== t.dataset.stab));
    if (t.dataset.stab === "day") act(null, loadStaff);
    if (t.dataset.stab === "leads") { $("stab-leads").appendChild($("leadsPanel")); act(null, loadLeads); }
  }));

  // ---------- website enquiries (admin) ----------
  const ENQ_STATUS = [["new", "New"], ["contacted", "Contacted"], ["converted", "Converted 🎉"], ["not_interested", "Not interested"], ["spam", "Spam"]];
  const ENQ_KIND = { business: "Business enquiry", session: "Workshop sign-up", quiz: "AI quiz" };
  let enqStatus = "", enqTimer;
  async function loadEnquiries() {
    const q = new URLSearchParams({ q: $("enqSearch").value.trim(), kind: $("enqKind").value, status: enqStatus });
    const data = await api("/api/admin/enquiries?" + q);
    const total = Object.values(data.counts).reduce((a, b) => a + b, 0);
    $("enqChips").innerHTML = `<div class="chip clickable${!enqStatus ? " on" : ""}" data-es=""><b>${total}</b>All</div>` +
      ENQ_STATUS.map(([v, l]) => `<div class="chip clickable${enqStatus === v ? " on" : ""}" data-es="${v}"><b>${data.counts[v] || 0}</b>${l}</div>`).join("");
    $("enqChips").querySelectorAll("[data-es]").forEach((c) => c.addEventListener("click", () => { enqStatus = c.dataset.es; act(null, loadEnquiries); }));
    const rows = data.enquiries.map((e) => {
      const d = e.details || {};
      const info = [d.need && `Need: ${d.need}`, d.budget && `Budget: ${d.budget}`, d.message, d.profile && `Profile: ${d.profile}`, d.org && `College/company: ${d.org}`,
        d.interest && `Interest: ${d.interest}`, d.score && `Quiz: ${d.score} (${d.level || ""})`, d.goal && `Goal: ${d.goal}`].filter(Boolean).map(esc).join("<br>");
      const ph = digits10(e.phone);
      return `<tr>
        <td class="lead-name"><b>${esc(e.name)}</b><span class="small muted">${esc(e.city || "")}</span><br>
          <a href="tel:+91${ph}">📞 ${esc(e.phone)}</a><a href="https://wa.me/91${ph}" target="_blank" rel="noopener">💬 WhatsApp</a></td>
        <td><span class="badge b-new">${esc(ENQ_KIND[e.kind] || e.kind)}</span><div class="small muted">${esc(e.created_ist)}</div>${e.ref ? `<div class="small muted">via ${esc(e.ref)}</div>` : ""}</td>
        <td class="notes-cell">${info}</td>
        <td><select class="inline" data-enq="${e.id}">${ENQ_STATUS.map(([v, l]) => `<option value="${v}"${v === e.status ? " selected" : ""}>${l}</option>`).join("")}</select></td>
        <td><button class="link-btn" data-toleads="${e.id}">→ Lead sheet</button></td></tr>`;
    });
    $("enqTable").innerHTML = `<thead><tr><th>Name</th><th>Form / date</th><th>Details</th><th>Status</th><th></th></tr></thead>
      <tbody>${rows.join("") || '<tr><td colspan="5" class="muted">No enquiries here yet.</td></tr>'}</tbody>`;
  }
  $("enqTable").addEventListener("change", (e) => {
    const id = e.target.dataset.enq; if (!id) return;
    act(null, async () => { await api("/api/admin/enquiries/" + id, { method: "PATCH", body: { status: e.target.value } }); await loadEnquiries(); }, "Saved.");
  });
  $("enqTable").addEventListener("click", (e) => {
    const id = e.target.dataset.toleads; if (!id) return;
    act(e.target, async () => { await api("/api/admin/enquiries/" + id + "/to-lead", { method: "POST", body: {} }); await loadEnquiries(); }, "Added to the lead sheet.");
  });
  $("enqSearch").addEventListener("input", () => { clearTimeout(enqTimer); enqTimer = setTimeout(() => act(null, loadEnquiries), 350); });
  $("enqKind").addEventListener("change", () => act(null, loadEnquiries));

  // ---------- certificates (admin) ----------
  let certTimer;
  async function loadCerts() {
    const data = await api("/api/admin/certificates?q=" + encodeURIComponent($("certSearch").value.trim()));
    $("certTotal").textContent = "(" + data.total + " total)";
    const rows = data.certificates.map((c) => `<tr>
      <td><b>${esc(c.id)}</b><div class="small"><a href="../verify.html?id=${encodeURIComponent(c.id)}" target="_blank" rel="noopener">Open verify page ↗</a></div></td>
      <td>${esc(c.name)}<div class="small muted">${esc(c.college || "")}</div></td>
      <td>${esc(c.course)}<div class="small muted">${esc(c.type)} · issued ${esc(c.issued)}</div></td>
      <td>${c.status === "revoked" ? `<span class="badge b-absent">Cancelled</span><div class="small muted">${esc(c.revoked_reason || "")}</div>` : '<span class="badge b-present">Valid</span>'}</td>
      <td><button class="link-btn" data-cert="${esc(c.id)}" data-st="${c.status === "revoked" ? "valid" : "revoked"}">${c.status === "revoked" ? "Restore" : "Cancel"}</button></td></tr>`);
    $("certTable").innerHTML = `<thead><tr><th>ID</th><th>Name</th><th>Course</th><th>Status</th><th></th></tr></thead>
      <tbody>${rows.join("") || '<tr><td colspan="5" class="muted">No certificates yet. Import a batch above.</td></tr>'}</tbody>`;
  }
  $("certSearch").addEventListener("input", () => { clearTimeout(certTimer); certTimer = setTimeout(() => act(null, loadCerts), 350); });
  $("certTable").addEventListener("click", (e) => {
    const id = e.target.dataset.cert; if (!id) return;
    const status = e.target.dataset.st;
    let reason = "";
    if (status === "revoked") { reason = prompt("Why are you cancelling " + id + "? (shown on the verify page)"); if (!reason) return; }
    act(e.target, async () => { await api("/api/admin/certificates/" + encodeURIComponent(id), { method: "PATCH", body: { status, reason } }); await loadCerts(); },
      status === "revoked" ? "Certificate cancelled." : "Certificate restored.");
  });
  $("certImportForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    let list;
    try { list = JSON.parse(f.data.value.trim()); } catch { toast("That text isn't valid. Copy it again from the Certificate Maker.", true); return; }
    if (!Array.isArray(list)) { toast("That text isn't a certificate list. Use \"Copy for import\" in the Certificate Maker.", true); return; }
    act(f.querySelector("button"), async () => {
      const r = await api("/api/admin/certificates", { method: "POST", body: { certificates: list } });
      $("certImportMsg").textContent = `Imported ${r.added}.` + (r.skipped.length ? ` Skipped ${r.skipped.length}: ${r.skipped.slice(0, 5).join(", ")}${r.skipped.length > 5 ? "…" : ""}` : "");
      if (r.added) f.reset();
      await loadCerts();
    }, "Import finished.");
  });

  // ---------- leads (shared) ----------
  const LEAD_STATUS = [["new", "New"], ["contacted", "Contacted"], ["interested", "Interested"], ["meeting", "Meeting booked"], ["quoted", "Quote sent"], ["won", "Won 🎉"], ["lost", "Not interested"]];
  const leadLabel = Object.fromEntries(LEAD_STATUS);
  const statusOptions = (sel) => LEAD_STATUS.map(([v, l]) => `<option value="${v}"${v === sel ? " selected" : ""}>${l}</option>`).join("");
  $("leadStatus").innerHTML += statusOptions("");
  $("leadForm").status.innerHTML = statusOptions("new");
  let leadsCache = [];
  let leadTimer;
  const digits10 = (p) => String(p || "").replace(/\D/g, "").slice(-10);

  async function loadLeads() {
    const q = new URLSearchParams({ q: $("leadSearch").value.trim(), status: $("leadStatus").value, due: $("leadDue").checked ? "1" : "" });
    const data = await api("/api/leads?" + q);
    leadsCache = data.leads;
    $("leadsCsvBtn").classList.toggle("hidden", me.role !== "admin");
    const total = Object.values(data.counts).reduce((a, b) => a + b, 0);
    const st = $("leadStatus").value;
    $("leadChips").innerHTML = `<div class="chip clickable${!st ? " on" : ""}" data-st=""><b>${total}</b>All</div>` +
      LEAD_STATUS.map(([v, l]) => `<div class="chip clickable${st === v ? " on" : ""}" data-st="${v}"><b>${data.counts[v] || 0}</b>${l}</div>`).join("") +
      `<div class="chip clickable due${$("leadDue").checked ? " on" : ""}" data-due="1"><b>${data.due}</b>Follow-up due</div>`;
    $("leadChips").querySelectorAll("[data-st]").forEach((c) => c.addEventListener("click", () => { $("leadStatus").value = c.dataset.st; $("leadDue").checked = false; act(null, loadLeads); }));
    $("leadChips").querySelector("[data-due]").addEventListener("click", () => { $("leadDue").checked = !$("leadDue").checked; act(null, loadLeads); });
    const rows = data.leads.map((l) => {
      const ph = digits10(l.phone);
      const overdue = l.next_followup && l.next_followup <= data.today && !["won", "lost"].includes(l.status);
      return `<tr class="${overdue ? "overdue" : ""}">
        <td class="lead-name"><b>${esc(l.business)}</b>${l.contact_name ? `<span class="small muted">${esc(l.contact_name)}</span><br>` : ""}
          ${ph ? `<a href="tel:+91${ph}">📞 ${esc(l.phone)}</a><a href="https://wa.me/91${ph}" target="_blank" rel="noopener">💬 WhatsApp</a>` : ""}</td>
        <td>${esc(l.area || "")}<div class="small muted">${esc(l.category || "")}</div></td>
        <td><select class="inline" data-lead="${l.id}" data-k="status">${statusOptions(l.status)}</select></td>
        <td><input class="inline" type="date" data-lead="${l.id}" data-k="next_followup" value="${l.next_followup || ""}" /></td>
        <td>${l.value ? "₹" + Number(l.value).toLocaleString("en-IN") : ""}</td>
        <td class="notes-cell">${esc((l.notes || "").slice(0, 160))}</td>
        <td class="small muted">${esc(l.updated_by_name || "")}<br>${new Date(l.updated_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</td>
        <td><button class="link-btn" data-editlead="${l.id}">Edit</button></td></tr>`;
    });
    $("leadTable").innerHTML = `<thead><tr><th>Name</th><th>Area / type</th><th>Status</th><th>Follow-up</th><th>Value</th><th>Notes</th><th>Updated</th><th></th></tr></thead>
      <tbody>${rows.join("") || '<tr><td colspan="8" class="muted">No leads here yet. Tap "+ Add lead".</td></tr>'}</tbody>`;
  }
  $("leadTable").addEventListener("change", (e) => {
    const t = e.target; if (!t.dataset.lead) return;
    act(null, async () => { await api("/api/leads/" + t.dataset.lead, { method: "PATCH", body: { [t.dataset.k]: t.value } }); await loadLeads(); }, "Saved.");
  });
  $("leadTable").addEventListener("click", (e) => {
    const id = e.target.dataset.editlead; if (!id) return;
    openLead(leadsCache.find((l) => String(l.id) === id));
  });
  $("leadSearch").addEventListener("input", () => { clearTimeout(leadTimer); leadTimer = setTimeout(() => act(null, loadLeads), 350); });
  $("leadStatus").addEventListener("change", () => act(null, loadLeads));
  $("leadDue").addEventListener("change", () => act(null, loadLeads));
  $("addLeadBtn").addEventListener("click", () => openLead(null));

  let leadEditing = null;
  function openLead(l) {
    leadEditing = l;
    const f = $("leadForm");
    f.reset();
    $("leadDlgTitle").textContent = l ? "Edit lead" : "Add lead";
    for (const k of ["business", "contact_name", "phone", "area", "category", "source", "next_followup", "value", "notes"]) f[k].value = l?.[k] ?? "";
    f.status.value = l?.status || "new";
    if (!l) f.next_followup.value = istNow().toISOString().slice(0, 10);
    $("leadDelete").classList.toggle("hidden", !l || me.role !== "admin");
    $("leadDlg").showModal();
  }
  $("leadCancel").addEventListener("click", () => $("leadDlg").close());
  $("leadForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const body = Object.fromEntries(["business", "contact_name", "phone", "area", "category", "source", "status", "next_followup", "value", "notes"].map((k) => [k, f[k].value]));
    act(f.querySelector("button[value=save]"), async () => {
      if (leadEditing) await api("/api/leads/" + leadEditing.id, { method: "PATCH", body });
      else await api("/api/leads", { method: "POST", body });
      $("leadDlg").close(); await loadLeads();
    }, leadEditing ? "Lead updated." : "Lead added.");
  });
  $("leadDelete").addEventListener("click", (e) => {
    if (!leadEditing || !confirm("Delete this lead? This can't be undone.")) return;
    act(e.currentTarget, async () => { await api("/api/leads/" + leadEditing.id, { method: "DELETE" }); $("leadDlg").close(); await loadLeads(); }, "Lead deleted.");
  });
  $("leadsCsvBtn").addEventListener("click", () => {
    const head = ["Business", "Contact", "Phone", "Area", "Type", "Source", "Status", "Next follow-up", "Value", "Notes", "Added by", "Last updated by"];
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = leadsCache.map((l) => [l.business, l.contact_name, l.phone, l.area, l.category, l.source, leadLabel[l.status], l.next_followup, l.value, l.notes, l.created_by_name, l.updated_by_name].map(q).join(","));
    const url = URL.createObjectURL(new Blob(["\uFEFF" + [head.map(q).join(","), ...lines].join("\r\n")], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "kodivo-leads.csv" });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  async function loadAdminDay() {
    const data = await api("/api/admin/day?day=" + ($("adminDay").value || ""));
    $("adminDay").value = data.day;
    $("dayLabel").textContent = niceDate(data.day);
    const sunday = new Date(data.day + "T00:00:00Z").getUTCDay() === 0;

    $("leaveRequests").innerHTML = data.leave_requests.map((r) => `
      <div class="leave-req"><span>🗓️ <b>${esc(r.name)}</b> asked for leave on <b>${niceDate(r.day)}</b>: ${esc(r.note)}</span>
      <span class="row-btns"><button class="btn btn-primary btn-sm" data-leave="${r.id}|${r.day}|leave">Approve</button>
      <button class="btn btn-outline btn-sm" data-leave="${r.id}|${r.day}|clear">Reject</button></span></div>`).join("");
    $("leaveRequests").querySelectorAll("[data-leave]").forEach((b) => b.addEventListener("click", () => {
      const [id, day, status] = b.dataset.leave.split("|");
      act(b, async () => { await api("/api/admin/attendance", { method: "PUT", body: { user_id: Number(id), day, status } }); await loadAdminDay(); },
        status === "leave" ? "Leave approved." : "Leave rejected.");
    }));

    if (!data.people.length) {
      $("dayCards").innerHTML = `<div class="panel muted">No team members yet. Add people in the 👥 People tab.</div>`;
      return;
    }
    $("dayCards").innerHTML = data.people.map((p) => {
      const status = p.status || (sunday ? "sunday" : data.day < data.today ? "absent" : "none");
      return `<article class="panel person-card">
        <div class="top"><div><h3>${esc(p.name)}</h3><div class="small muted">${esc(p.title || "")}</div></div>${badge(status)}</div>
        <div class="times">In: <b>${timeOf(p.check_in) || "—"}</b> · Out: <b>${timeOf(p.check_out) || "—"}</b>${p.check_in && p.check_out ? ` · ${hoursOf(p.check_in, p.check_out)} hrs` : ""}
          <button class="link-btn" data-edit="${p.id}">Edit</button></div>
        <div class="lead-stat">📇 Leads: <b>+${p.leads_added}</b> added · <b>${p.leads_worked}</b> updated</div>
        ${p.note ? `<div class="small muted">📝 ${esc(p.note)}</div>` : ""}
        ${p.admin_note ? `<div class="small muted">🛡️ ${esc(p.admin_note)}</div>` : ""}
        ${p.did ? `<div class="text"><b>Did:</b> ${esc(p.did)}</div>${p.plan ? `<div class="text"><b>Next:</b> ${esc(p.plan)}</div>` : ""}${p.blockers ? `<div class="text blocker"><b>Blocker:</b> ${esc(p.blockers)}</div>` : ""}
          <form class="cmt" data-cmt="${p.id}"><input name="comment" placeholder="Your comment / feedback" value="${esc(p.admin_comment || "")}" maxlength="1000" /><button class="btn btn-outline btn-sm" type="submit">Save</button></form>`
          : `<div class="small muted">No update posted.</div>`}
      </article>`;
    }).join("");
    $("dayCards").querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => {
      const p = data.people.find((x) => String(x.id) === b.dataset.edit);
      openEdit({ id: p.id, name: p.name }, data.day, p.status ? p : null, loadAdminDay);
    }));
    $("dayCards").querySelectorAll("[data-cmt]").forEach((f) => f.addEventListener("submit", (e) => {
      e.preventDefault();
      act(f.querySelector("button"), () => api("/api/admin/comment", { method: "POST", body: { user_id: Number(f.dataset.cmt), day: data.day, comment: f.comment.value } }), "Comment saved.");
    }));
  }
  $("adminDay").addEventListener("change", () => act(null, loadAdminDay));

  async function loadPeopleList() {
    people = (await api("/api/admin/users")).users;
    const staff = people.filter((p) => p.active && p.role === "staff");
    const sel = $("monthUser"), keep = sel.value;
    sel.innerHTML = staff.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("") || `<option value="">No team members</option>`;
    if (keep && staff.some((p) => String(p.id) === keep)) sel.value = keep;
  }

  async function loadAdminMonth() {
    if (!people.length) await loadPeopleList();
    const id = $("monthUser").value;
    if (!id) { $("monthSummary").innerHTML = ""; $("monthTable").innerHTML = ""; return; }
    const data = await api(`/api/admin/month?user=${id}&month=${$("adminMonth").value || thisMonth()}`);
    renderMonth(data, $("monthSummary"), $("monthTable"), true);
  }
  $("monthUser").addEventListener("change", () => act(null, loadAdminMonth));
  $("adminMonth").addEventListener("change", () => act(null, loadAdminMonth));
  $("exportBtn").addEventListener("click", (e) => act(e.currentTarget, async () => {
    const month = $("adminMonth").value || thisMonth();
    const res = await api("/api/admin/export?month=" + month, { raw: true });
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: `kodivo-attendance-${month}.csv` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }));

  async function loadPeople() {
    await loadPeopleList();
    $("peopleList").innerHTML = people.map((p) => `
      <div class="person-row">
        <div><b>${esc(p.name)}</b> ${p.role === "admin" ? '<span class="badge b-leave">Admin</span>' : ""} ${p.active ? "" : '<span class="badge b-absent">Inactive</span>'}
          <div class="small muted">@${esc(p.username)}${p.title ? " · " + esc(p.title) : ""}</div></div>
        <div class="row-btns">
          <button class="btn btn-outline btn-sm" data-reset="${p.id}">Reset password</button>
          ${p.id === me.id ? "" : `<button class="btn btn-outline btn-sm" data-active="${p.id}|${p.active ? 0 : 1}">${p.active ? "Deactivate" : "Activate"}</button>`}
        </div>
      </div>`).join("");
    $("peopleList").querySelectorAll("[data-reset]").forEach((b) => b.addEventListener("click", () => {
      const pw = prompt("New password for this person (8+ characters):");
      if (!pw) return;
      act(b, () => api("/api/admin/users/" + b.dataset.reset, { method: "PATCH", body: { password: pw } }), "Password reset. Share it with them on WhatsApp.");
    }));
    $("peopleList").querySelectorAll("[data-active]").forEach((b) => b.addEventListener("click", () => {
      const [id, on] = b.dataset.active.split("|");
      if (on === "0" && !confirm("Deactivate this person? They won't be able to log in. Their records are kept.")) return;
      act(b, async () => { await api("/api/admin/users/" + id, { method: "PATCH", body: { active: on === "1" } }); await loadPeople(); }, "Saved.");
    }));
  }
  $("addUserForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    act(f.querySelector("button"), async () => {
      await api("/api/admin/users", { method: "POST", body: { name: f.name.value, title: f.title.value, username: f.username.value.trim().toLowerCase(), password: f.password.value, role: f.role.value } });
      f.reset(); await loadPeople();
    }, "Person added.");
  });

  // Edit dialog
  let editCtx = null;
  function openEdit(user, day, rec, reload) {
    editCtx = { user, day, reload };
    const f = $("editForm");
    $("editTitle").textContent = `${user.name} · ${niceDate(day)}`;
    f.status.value = rec?.status || "present";
    f.check_in.value = hhmm(rec?.check_in);
    f.check_out.value = hhmm(rec?.check_out);
    f.admin_note.value = rec?.admin_note || "";
    $("editDlg").showModal();
  }
  $("editCancel").addEventListener("click", () => $("editDlg").close());
  $("editForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.currentTarget, ctx = editCtx;
    act(f.querySelector("button[value=save]"), async () => {
      await api("/api/admin/attendance", { method: "PUT", body: {
        user_id: ctx.user.id, day: ctx.day, status: f.status.value,
        check_in: f.check_in.value, check_out: f.check_out.value, admin_note: f.admin_note.value } });
      $("editDlg").close();
      await ctx.reload();
    }, "Attendance saved.");
  });

  // ---------- login / setup ----------
  $("loginForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    act(f.querySelector("button"), async () => {
      const data = await api("/api/login", { method: "POST", body: { username: f.username.value.trim().toLowerCase(), password: f.password.value } });
      token = data.token; store.set(token);
      f.reset();
      await start();
    });
  });
  $("setupForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    act(f.querySelector("button"), async () => {
      await api("/api/setup", { method: "POST", body: { code: f.code.value.trim(), name: f.name.value, username: f.username.value.trim().toLowerCase(), password: f.password.value } });
      history.replaceState(null, "", location.pathname);
      f.reset(); show("loginView");
    }, "Admin created. Now log in.");
  });

  async function start() {
    if (!token) { show(new URLSearchParams(location.search).has("setup") ? "setupView" : "loginView"); return; }
    try {
      me = (await api("/api/me")).user;
    } catch (e) {
      if (!me) { show("loginView"); if (token) toast(e.message, true); }
      return;
    }
    if (me.role === "admin") {
      show("adminView");
      $("adminMonth").value = thisMonth();
      await loadAdminDay();
    } else {
      show("staffView");
      $("myMonth").value = thisMonth();
      await loadStaff();
    }
  }
  start().catch((e) => toast(e.message, true));
})();
