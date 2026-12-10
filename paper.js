// Kodivo Question Paper Generator demo: form -> Kodivo demo API /paper -> printable paper + answer key.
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

  const SAMPLES = [
    { level: 'Class 10', subject: 'Science', topic: 'Light: Reflection by spherical mirrors', language: 'en', count: '10', difficulty: 'mixed' },
    { level: 'Class 12', subject: 'Physics', topic: "Current Electricity: Ohm's law and resistivity", language: 'hi', count: '10', difficulty: 'mixed' },
    { level: 'Competitive exam', subject: 'General Knowledge', topic: 'Indian Constitution: Fundamental Rights', language: 'hi', count: '10', difficulty: 'mixed' },
  ];
  const ERR = {
    need_topic: 'Please fill in the subject and topic.',
    notes_too_long: 'Notes are too long. Please keep them under 6,000 characters.',
    off_topic: 'That does not look like a study topic. Please try a school or exam topic.',
    daily_limit: 'You have made 5 papers today, the demo limit. Come back tomorrow, or WhatsApp us for a full trial.',
    demo_busy: 'The demo is very busy today. Please try again tomorrow.',
    slow_down: 'Too many tries in a minute. Please wait a moment.',
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const L = ['A', 'B', 'C', 'D'];
  let paper = null, busy = false;

  function status(msg, err) { const s = $('status'); s.className = 'qp-status' + (err ? ' err' : ''); s.innerHTML = msg; }

  document.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => {
    const s = SAMPLES[+b.dataset.s];
    for (const k of Object.keys(s)) $(k).value = s[k];
    $('notes').value = '';
    $('form').requestSubmit();
  }));

  function render() {
    const hi = paper.language === 'hi';
    const show = $('showKey').checked;
    const inst = $('inst').value.trim() || 'Practice Test';
    const marks = paper.questions.length;
    $('paper').innerHTML =
      `<h2>${esc(inst)}</h2><div class="sub">${esc(paper.title)}</div>` +
      `<div class="meta"><span>${hi ? 'कुल अंक' : 'Max. marks'}: ${marks}</span><span>${hi ? 'समय' : 'Time'}: ${Math.max(10, Math.round(marks * 1.5 / 5) * 5)} ${hi ? 'मिनट' : 'min'}</span></div>` +
      `<ol class="qs">${paper.questions.map((q) =>
        `<li><div class="q">${esc(q.q)}${show ? `<span class="lvl">${esc((hi ? { easy: 'आसान', medium: 'मध्यम', hard: 'कठिन' } : {})[q.difficulty] || q.difficulty || '')}</span>` : ''}</div>` +
        `<div class="opts">${q.options.map((o, i) => `<div class="opt${show && i === q.answer ? ' right' : ''}">(${L[i]}) ${esc(o)}</div>`).join('')}</div>` +
        (show && q.explanation ? `<div class="exp">✔ ${esc(q.explanation)}</div>` : '') + '</li>').join('')}</ol>` +
      (show ? `<div class="key"><b>${hi ? 'उत्तर कुंजी' : 'Answer key'}:</b> ${paper.questions.map((q, i) => `${i + 1}-${L[q.answer]}`).join(' &nbsp; ')}</div>` : '') +
      `<div class="foot">Made with Kodivo AI · kodivo.in</div>`;
  }

  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const body = {
      level: $('level').value, subject: $('subject').value.trim(), topic: $('topic').value.trim(), notes: $('notes').value.trim(),
      language: $('language').value, count: +$('count').value, difficulty: $('difficulty').value,
    };
    if (!body.subject || !body.topic) return status(ERR.need_topic, true);
    busy = true; $('go').disabled = true;
    status('<span class="spinner"></span>Writing your questions… (about 15-30 seconds)');
    try {
      const r = await fetch(API + '/paper', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.paper) throw new Error(ERR[d.error] || 'Sorry, the AI could not make this paper. Please try again or change the topic.');
      paper = d.paper;
      render();
      $('out').hidden = false;
      $('info').textContent = `${paper.questions.length} questions · ${d.remaining} paper${d.remaining === 1 ? '' : 's'} left today`;
      status('✅ Done. Check the questions, then print or save as PDF.');
      $('out').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      status(esc(err.message), true);
    } finally {
      busy = false; $('go').disabled = false;
    }
  });

  $('showKey').addEventListener('change', () => paper && render());
  $('inst').addEventListener('input', () => paper && render());
  $('printBtn').addEventListener('click', () => { document.body.classList.toggle('print-key', $('showKey').checked); window.print(); });
  $('copyBtn').addEventListener('click', async () => {
    if (!paper) return;
    const t = [$('inst').value.trim(), paper.title, '',
      ...paper.questions.map((q, i) => `${i + 1}. ${q.q}\n` + q.options.map((o, j) => `   (${L[j]}) ${o}`).join('\n')), '',
      'Answer key: ' + paper.questions.map((q, i) => `${i + 1}-${L[q.answer]}`).join(', ')].join('\n');
    try { await navigator.clipboard.writeText(t); $('copyBtn').textContent = '✅ Copied'; } catch (e) { $('copyBtn').textContent = '❌ Copy failed'; }
    setTimeout(() => { $('copyBtn').textContent = '📋 Copy text'; }, 1800);
  });
})();
