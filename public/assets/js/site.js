/* ValleyTech · sitio público: planes dinámicos, checkout con Wompi y utilidades. */
(function () {
  const SITE_VERSION = '1.0.5';
  console.info(`[valleytech-site] v${SITE_VERSION}`);
  const CFG = window.VT_CONFIG || { crmUrl: '', apiBase: '', whatsapp: '573225435157', metaBadge: 'tech_provider' };
  const API = (CFG.apiBase || '').replace(/\/$/, '');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const cop = (n) => `$${Math.round(n).toLocaleString('es-CO')}`;

  /* ---------- enlaces dinámicos ---------- */
  $$('[data-crm-login]').forEach((a) => { a.href = `${CFG.crmUrl}/login`; });
  $$('[data-wa]').forEach((a) => { a.href = `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(a.dataset.wa || 'Hola ValleyTech')}`; a.target = '_blank'; a.rel = 'noreferrer'; });
  // Casos: botón de WhatsApp directo al chatbot de cada cliente (número en data-wa-to).
  $$('[data-wa-to]').forEach((a) => { a.href = `https://wa.me/${a.dataset.waTo}?text=${encodeURIComponent(a.dataset.waText || 'Hola')}`; a.target = '_blank'; a.rel = 'noopener'; });
  // META_BADGE: tech_provider | member (miembro de Meta Business Partners) | business_partner (solo con la insignia oficial)
  const BADGE = { tech_provider: 'Meta Tech Provider', member: 'Miembro de Meta Business Partners', business_partner: 'Meta Business Partner' };
  $$('[data-meta-badge-text]').forEach((el) => { el.textContent = BADGE[CFG.metaBadge] || BADGE.tech_provider; });
  const year = $('#year'); if (year) year.textContent = new Date().getFullYear();
  const ver = $('#site-version'); if (ver) ver.textContent = `v${SITE_VERSION}`;
  const burger = $('#burger'); if (burger) burger.addEventListener('click', () => $('#nav-links').classList.toggle('open'));
  $$('#nav-links a').forEach((a) => a.addEventListener('click', () => $('#nav-links').classList.remove('open')));

  /* ---------- animación al hacer scroll ---------- */
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
    $$('.reveal').forEach((el) => io.observe(el));
  } else { $$('.reveal').forEach((el) => el.classList.add('in')); }

  /* ---------- API ---------- */
  async function api(path, { method, body } = {}) {
    method = method || (body ? 'POST' : 'GET'); // con datos siempre POST: el navegador no permite GET con cuerpo
    const res = await fetch(`${API}${path}`, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    let data = null;
    try { data = await res.json(); } catch { /* sin cuerpo */ }
    if (!res.ok) {
      const msg = data?.error?.message || data?.message || (data?.error?.details ? JSON.stringify(data.error.details) : `Error ${res.status}`);
      const err = new Error(msg); err.code = data?.error?.code; err.status = res.status; throw err;
    }
    return data;
  }

  /* ---------- planes ---------- */
  const FALLBACK_PLANS = [
    { code: 'starter', name: 'Starter', tagline: 'Para empezar a vender por WhatsApp sin perder pedidos', priceCop: 149000, setupFeeCop: 249000, trialDays: 3, features: ['1 número de WhatsApp Business', '1 chatbot con menús y catálogo', 'Bandeja compartida para 2 asesores', 'Hasta 2.000 contactos', 'Plantillas y respuestas rápidas', 'Onboarding personalizado (setup único)', 'Soporte por WhatsApp'] },
    { code: 'growth', name: 'Growth', tagline: 'El plan de los negocios que ya venden todos los días', priceCop: 249000, setupFeeCop: 249000, trialDays: 3, highlight: true, features: ['Hasta 2 números de WhatsApp', '2 chatbots con IA entrenada con tu información', 'Bandeja para 5 asesores', 'Hasta 10.000 contactos', 'Campañas masivas con plantillas', 'Reporte mensual de pedidos y respuesta', 'Soporte prioritario'] },
    { code: 'pro', name: 'Pro', tagline: 'Para equipos y varias sedes o marcas', priceCop: 449000, setupFeeCop: 0, trialDays: 3, features: ['Hasta 5 números o marcas', '5 chatbots con IA (Gemini o Claude)', 'Bandeja para 15 asesores', 'Hasta 50.000 contactos', 'Campañas, etiquetas y embudo', 'Instagram y Messenger (próximamente)', 'Gerente de cuenta y onboarding sin costo'] },
  ];
  let PLANS = FALLBACK_PLANS;
  let wompiReady = false;

  function renderPlans() {
    const box = $('#plans'); if (!box) return;
    box.innerHTML = PLANS.map((p) => `
      <article class="plan ${p.highlight ? 'hi' : ''} reveal in" data-plan="${p.code}">
        ${p.highlight ? '<span class="rec">Recomendado</span>' : ''}
        <h3>${p.name}</h3>
        <div class="tag">${p.tagline || ''}</div>
        <div class="price">${cop(p.priceCop)} <small>COP / mes</small></div>
        <div class="setup">${p.setupFeeCop ? `+ ${cop(p.setupFeeCop)} de onboarding, una sola vez` : 'Onboarding incluido'}</div>
        <ul>${(p.features || []).map((f) => `<li>${f}</li>`).join('')}</ul>
        <div class="acts">
          <button class="btn ${p.highlight ? 'primary' : 'blue'}" data-start="${p.code}" data-mode="trial">Probar ${p.trialDays || 3} días gratis</button>
          <button class="btn" data-start="${p.code}" data-mode="pay">Pagar ahora</button>
        </div>
      </article>`).join('');
    $$('[data-start]').forEach((b) => b.addEventListener('click', () => openCheckout(b.dataset.start, b.dataset.mode)));
  }
  renderPlans();
  if (API) {
    api('/api/public/plans').then((d) => { if (d.items?.length) { PLANS = d.items; wompiReady = Boolean(d.wompiReady); renderPlans(); } }).catch(() => {});
  }

  /* ---------- checkout ---------- */
  const overlay = $('#checkout');
  if (!overlay) return;
  const state = { plan: null, mode: 'trial', checkout: null, wompi: null };
  const els = {
    title: $('#co-plan'), summary: $('#co-summary'), amount: $('#co-amount'), form: $('#co-form'), error: $('#co-error'), submit: $('#co-submit'),
    card: $('#card-form'), cardError: $('#card-error'), cardSubmit: $('#card-submit'), modeBtns: $$('#co-mode button'),
  };
  const showErr = (el, msg) => { el.textContent = msg; el.hidden = !msg; };
  const busy = (btn, on, label) => { btn.disabled = on; btn.innerHTML = on ? `<span class="spin"></span> ${label || 'Un momento…'}` : btn.dataset.label; };

  function openCheckout(code, mode) {
    state.plan = PLANS.find((p) => p.code === code) || PLANS[0];
    state.mode = mode || 'trial';
    state.checkout = null;
    els.form.hidden = false; els.card.hidden = true;
    showErr(els.error, ''); showErr(els.cardError, '');
    els.title.textContent = state.plan.name;
    els.submit.dataset.label = 'Continuar'; busy(els.submit, false);
    els.cardSubmit.dataset.label = 'Activar prueba gratis'; busy(els.cardSubmit, false);
    syncMode();
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    setTimeout(() => els.form.businessName.focus(), 50);
  }
  function closeCheckout() { overlay.classList.remove('open'); document.body.style.overflow = ''; }
  function syncMode() {
    els.modeBtns.forEach((b) => b.classList.toggle('on', b.dataset.mode === state.mode));
    const p = state.plan;
    if (state.mode === 'trial') {
      els.summary.innerHTML = `<strong>${p.trialDays || 3} días gratis</strong> · luego ${cop(p.priceCop)}/mes${p.setupFeeCop ? ` + ${cop(p.setupFeeCop)} de onboarding en el primer cobro` : ''}. Guardas tu tarjeta, hoy no se cobra nada.`;
      els.amount.textContent = '$0 hoy';
      els.submit.dataset.label = 'Continuar'; busy(els.submit, false);
    } else {
      els.summary.innerHTML = `<strong>Primer pago</strong>: ${cop(p.priceCop)} del mes${p.setupFeeCop ? ` + ${cop(p.setupFeeCop)} de onboarding` : ''}. Paga con tarjeta, PSE, Nequi o Bancolombia.`;
      els.amount.textContent = cop(p.priceCop + (p.setupFeeCop || 0));
      els.submit.dataset.label = 'Ir a pagar con Wompi'; busy(els.submit, false);
    }
  }
  els.modeBtns.forEach((b) => b.addEventListener('click', () => { state.mode = b.dataset.mode; syncMode(); }));
  $$('[data-close]', overlay).forEach((b) => b.addEventListener('click', closeCheckout));
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeCheckout(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCheckout(); });

  els.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showErr(els.error, '');
    if (!els.form.reportValidity()) return;
    if (!API) return showErr(els.error, 'El sitio no está conectado al CRM (falta CRM_URL en el servidor).');
    const fd = new FormData(els.form);
    const body = { planCode: state.plan.code, mode: state.mode, businessName: fd.get('businessName').trim(), contactName: fd.get('contactName').trim(), email: fd.get('email').trim(), phone: fd.get('phone').trim(), city: (fd.get('city') || '').trim() || undefined, acceptTerms: true };
    busy(els.submit, true, state.mode === 'pay' ? 'Creando tu pago…' : 'Creando tu registro…');
    try {
      state.checkout = await api('/api/public/checkouts', { method: 'POST', body });
      try { localStorage.setItem('vt_checkout', JSON.stringify({ id: state.checkout.id, t: state.checkout.token })); } catch { /* sin storage */ }
      if (state.mode === 'pay') {
        if (!state.checkout.paymentUrl) throw new Error('No se pudo generar el enlace de pago.');
        window.location.href = state.checkout.paymentUrl;
        return;
      }
      // Prueba gratis: tokenizar tarjeta en el navegador con la llave pública de Wompi.
      state.wompi = await api('/api/public/wompi');
      $('#wompi-terms').href = state.wompi.acceptancePermalink || '#';
      $('#wompi-personal').href = state.wompi.personalAuthPermalink || '#';
      els.form.hidden = true; els.card.hidden = false;
      setTimeout(() => els.card.number.focus(), 50);
    } catch (err) {
      showErr(els.error, err.code === 'email_taken' ? `${err.message} ` : err.message);
      busy(els.submit, false);
    }
  });

  els.card.addEventListener('submit', async (e) => {
    e.preventDefault();
    showErr(els.cardError, '');
    if (!els.card.reportValidity()) return;
    const fd = new FormData(els.card);
    const number = String(fd.get('number')).replace(/\s+/g, '');
    const [mm, yy] = String(fd.get('exp')).split('/').map((s) => s.trim());
    if (!/^\d{13,19}$/.test(number)) return showErr(els.cardError, 'Número de tarjeta inválido.');
    if (!/^\d{2}$/.test(mm || '') || !/^\d{2}$/.test(yy || '')) return showErr(els.cardError, 'Vencimiento en formato MM/AA.');
    if (!/^\d{3,4}$/.test(String(fd.get('cvc')))) return showErr(els.cardError, 'CVC inválido.');
    busy(els.cardSubmit, true, 'Validando con Wompi…');
    try {
      const res = await fetch(`${state.wompi.apiBase}/tokens/cards`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${state.wompi.publicKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ number, cvc: String(fd.get('cvc')), exp_month: mm, exp_year: yy, card_holder: String(fd.get('holder')).trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data?.data?.id) {
        const m = data?.error?.messages ? Object.values(data.error.messages).flat().join(' ') : data?.error?.reason || 'Wompi no aceptó la tarjeta.';
        throw new Error(m);
      }
      busy(els.cardSubmit, true, 'Guardando tarjeta…');
      const updated = await api(`/api/public/checkouts/${state.checkout.id}/card`, { method: 'POST', body: { token: state.checkout.token, cardToken: data.data.id, acceptanceToken: state.wompi.acceptanceToken, personalAuthToken: state.wompi.personalAuthToken } });
      window.location.href = `/registro?checkout=${updated.id}&t=${updated.token}`;
    } catch (err) {
      showErr(els.cardError, err.message);
      busy(els.cardSubmit, false);
    }
  });

  // Formato amable del número de tarjeta y la fecha.
  els.card.number.addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 '); });
  els.card.exp.addEventListener('input', (e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); e.target.value = v.length > 2 ? `${v.slice(0, 2)}/${v.slice(2)}` : v; });

  // ?plan=growth&mode=trial abre el checkout directo (enlaces desde campañas).
  const qs = new URLSearchParams(location.search);
  if (qs.get('plan')) setTimeout(() => openCheckout(qs.get('plan'), qs.get('mode') || 'trial'), 300);
})();
