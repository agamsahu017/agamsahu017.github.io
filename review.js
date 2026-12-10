// Kodivo Google Review Reply demo: review -> Kodivo demo API /review -> 3 reply options + tip.
(function () {
  const $ = (id) => document.getElementById(id);

  $('year').textContent = new Date().getFullYear();
  const root = document.documentElement, themeBtn = $('themeToggle');
  const applyTheme = (t) => { root.setAttribute('data-theme', t); themeBtn.textContent = t === 'dark' ? '☀️' : '🌙'; };
  let saved = null; try { saved = localStorage.getItem('theme'); } catch (e) {}
  applyTheme(saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  themeBtn.addEventListener('click', () => { const t = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; applyTheme(t); try { localStorage.setItem('theme', t); } catch (e) {} });

  const API = (() => {
    const q = new URLSearchParams(location.search).get('api');
    return q && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(q) ? q : 'https://kodivo-demo-api.agamsahu017.workers.dev';
  })();

  // Fictional sample reviews for fictional sample businesses.
  const SAMPLES = [
    { type: 'Restaurant / Café', name: 'Zaika House Café (Sample)', stars: 5, tone: 'warm', review: 'Kya mast paneer tikka tha! Staff bhi bahut polite tha. Weekend pe thoda wait karna pada par worth it. - Rohit' },
    { type: 'Clinic / Doctor', name: 'CareWell Clinic (Sample)', stars: 1, tone: 'professional', review: 'Waited 2 hours even with an appointment. The receptionist was rude and nobody told us about the delay. The doctor was good but this is not acceptable.' },
    { type: 'Salon / Spa', name: 'Glow Studio (Sample)', stars: 3, tone: 'warm', review: 'हेयरकट अच्छा था लेकिन रेट बहुत ज़्यादा लगे और सफ़ाई पर थोड़ा और ध्यान देना चाहिए।' },
  ];
  const ERR = {
    need_review: 'Please paste the review first.',
    review_too_long: 'The review is too long. Please keep it under 1,500 characters.',
    not_a_review: 'That does not look like a customer review. Please paste a real review.',
    daily_limit: 'You have used today\'s 15 demo replies. Come back tomorrow, or WhatsApp us for a full trial.',
    demo_busy: 'The demo is very busy today. Please try again tomorrow.',
    slow_down: 'Too many tries in a minute. Please wait a moment.',
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let stars = 5, busy = false;

  function status(msg, err) { const s = $('status'); s.className = 'rr-status' + (err ? ' err' : ''); s.innerHTML = msg; }
  function setStars(n) {
    stars = n;
    document.querySelectorAll('#stars button').forEach((b) => { const on = +b.dataset.v <= n; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(+b.dataset.v === n)); });
  }
  document.querySelectorAll('#stars button').forEach((b) => { b.setAttribute('role', 'radio'); b.addEventListener('click', () => setStars(+b.dataset.v)); });
  setStars(5);

  document.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => {
    const s = SAMPLES[+b.dataset.s];
    $('type').value = s.type; $('name').value = s.name; $('tone').value = s.tone; $('review').value = s.review; setStars(s.stars);
    $('form').requestSubmit();
  }));

  function render(res) {
    const sentiment = { positive: '😊 Positive', mixed: '😐 Mixed', negative: '😠 Negative' }[res.sentiment] || res.sentiment;
    $('chips').innerHTML = `<span class="chip ${esc(res.sentiment)}">${sentiment}</span>` +
      (res.issues || []).map((i) => `<span class="chip">${esc(i)}</span>`).join('') +
      (res.follow_up ? '<span class="chip alert">📞 Call this customer</span>' : '') +
      (res.suspicious ? '<span class="chip alert">⚠️ May be fake or abusive</span>' : '');
    $('replies').innerHTML = res.replies.map((r, i) =>
      `<div class="card rr-card"><h3>✍️ Reply option ${i + 1}</h3><p class="reply">${esc(r)}</p>` +
      `<button type="button" class="btn btn-outline btn-sm" data-copy="${i}">📋 Copy reply</button></div>`).join('');
    $('replies').querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(res.replies[+b.dataset.copy]); b.textContent = '✅ Copied. Paste it on Google'; } catch (e) { b.textContent = '❌ Copy failed'; }
      setTimeout(() => { b.textContent = '📋 Copy reply'; }, 2200);
    }));
    $('tip').textContent = res.owner_tip || '';
  }

  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const body = { business_type: $('type').value, business_name: $('name').value.trim(), stars, review: $('review').value.trim(), tone: $('tone').value };
    if (body.review.length < 5) return status(ERR.need_review, true);
    busy = true; $('go').disabled = true;
    status('<span class="spinner"></span>Reading the review and writing replies…');
    try {
      const r = await fetch(API + '/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.result) throw new Error(ERR[d.error] || 'Sorry, the AI could not reply right now. Please try again.');
      render(d.result);
      $('out').hidden = false;
      status(`✅ Done. Pick a reply, copy it and post it on Google. (${d.remaining} left today)`);
      $('out').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      status(esc(err.message), true);
    } finally {
      busy = false; $('go').disabled = false;
    }
  });
})();
