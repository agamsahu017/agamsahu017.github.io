// Simple math captcha for the website forms ("Quick check: 7 + 5 = ?").
// The Worker signs each question, so the answer is checked on the server.
// Usage: KodivoCaptcha.attach(form, beforeElement) → { data(), reset() }
(function () {
  const API = "https://kodivo-counter.agamsahu017.workers.dev/captcha";
  const hi = () => document.documentElement.lang === "hi";
  const T = {
    label: ["Quick check:", "जल्दी जाँच:"],
    refresh: ["New question", "नया सवाल"],
    loading: ["loading…", "लोड हो रहा है…"],
  };
  const t = (k) => T[k][hi() ? 1 : 0];
  let n = 0;

  function attach(form, before) {
    const id = "cap-" + ++n;
    const row = document.createElement("div");
    row.className = "captcha-row";
    row.innerHTML =
      `<label for="${id}"><span class="cap-label"></span> <b class="cap-q"></b> = ?</label>` +
      `<input id="${id}" name="captcha_answer" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" required />` +
      `<button type="button" class="cap-refresh" aria-label="">↻</button>`;
    (before && before.parentNode ? before.parentNode : form).insertBefore(row, before || null);
    const q = row.querySelector(".cap-q"), input = row.querySelector("input"), btn = row.querySelector(".cap-refresh");
    let token = "";

    async function load() {
      row.querySelector(".cap-label").textContent = t("label");
      btn.setAttribute("aria-label", t("refresh"));
      btn.title = t("refresh");
      q.textContent = t("loading");
      token = "";
      input.value = "";
      try {
        const r = await fetch(API, { cache: "no-store" });
        const d = await r.json();
        q.textContent = d.q;
        token = d.token;
      } catch (e) {
        q.textContent = "—";
      }
    }
    btn.addEventListener("click", load);
    load();
    return {
      data: () => ({ captcha_token: token, captcha_answer: input.value.trim() }),
      reset: () => load(),
      focus: () => input.focus(),
    };
  }

  window.KodivoCaptcha = { attach };
})();
