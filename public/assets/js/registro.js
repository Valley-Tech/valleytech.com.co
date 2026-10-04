/* ValleyTech · registro tras el pago: verifica con el CRM/Wompi y crea el usuario Dueño. */
(function () {
  console.info('[valleytech-site] registro v1.0.3');
  const CFG = window.VT_CONFIG || { crmUrl: '', apiBase: '', whatsapp: '573225435157' };
  const API = (CFG.apiBase || '').replace(/\/$/, '');
  const $ = (s) => document.querySelector(s);
  const show = (id) => { ['st-wait', 'st-fail', 'st-form', 'st-info'].forEach((k) => { $(`#${k}`).hidden = k !== id; }); };
  document.querySelectorAll('[data-crm-login]').forEach((a) => { a.href = `${CFG.crmUrl}/login`; });
  document.querySelectorAll('[data-wa]').forEach((a) => { a.href = `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(a.dataset.wa)}`; a.target = '_blank'; });

  const qs = new URLSearchParams(location.search);
  let id = qs.get('checkout');
  let t = qs.get('t');
  const txnId = qs.get('id'); // lo añade Wompi al volver del Web Checkout
  if (!id || !t) {
    // Wompi vuelve a la redirect-url exacta; si se perdieron los parámetros, se recuperan del navegador.
    try { const saved = JSON.parse(localStorage.getItem('vt_checkout') || 'null'); if (saved) { id = id || saved.id; t = t || saved.t; } } catch { /* nada */ }
  }

  async function api(path, { method, body } = {}) {
    method = method || (body ? 'POST' : 'GET'); // con datos siempre POST: el navegador no permite GET con cuerpo
    const res = await fetch(`${API}${path}`, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    let data = null; try { data = await res.json(); } catch { /* sin cuerpo */ }
    if (!res.ok) { const e = new Error(data?.error?.message || data?.message || `Error ${res.status}`); e.code = data?.error?.code; throw e; }
    return data;
  }

  function info(title, text) { $('#info-title').textContent = title; $('#info-text').textContent = text; show('st-info'); }
  function fail(text, checkout) {
    $('#fail-text').textContent = text;
    const retry = $('#retry');
    if (checkout?.paymentUrl) { retry.href = checkout.paymentUrl; retry.hidden = false; } else { retry.href = `/?plan=${checkout?.plan?.code || ''}&mode=pay`; }
    show('st-fail');
  }
  function ready(checkout) {
    $('#p3').classList.add('on');
    $('#form-sub').textContent = checkout.mode === 'trial'
      ? `Tarjeta guardada (···${checkout.cardLast4 || ''}). Tus ${checkout.plan.trialDays || 3} días gratis del plan ${checkout.plan.name} empiezan al crear tu usuario.`
      : `Recibimos ${checkout.amountLabel} por el plan ${checkout.plan.name}. Crea tu usuario para entrar al CRM.`;
    const f = $('#reg-form');
    f.name.value = checkout.contactName || '';
    f.email.value = checkout.email || '';
    show('st-form');
    setTimeout(() => f.password.focus(), 50);
  }

  async function start() {
    if (!API || !id || !t) return info('No encontramos tu registro', 'Vuelve a la página de planes y empieza de nuevo. Si ya pagaste, escríbenos por WhatsApp y lo resolvemos.');
    try {
      let checkout = await api(`/api/public/checkouts/${id}?t=${encodeURIComponent(t)}`);
      if (checkout.status === 'registered') return info('Tu usuario ya existe', 'Este pago ya tiene una cuenta creada. Inicia sesión con tu correo y contraseña.');
      if (checkout.status === 'expired') return info('Este registro expiró', 'Pasaron más de 48 horas sin completar el pago. Puedes empezar de nuevo desde los planes.');
      if (checkout.status === 'paid') return ready(checkout);

      // Pendiente: si Wompi nos devolvió el id de la transacción, se verifica directo.
      if (txnId) {
        const r = await api(`/api/public/checkouts/${id}/verify`, { method: 'POST', body: { token: t, transactionId: txnId } });
        if (r.status === 'paid') return ready(r);
        if (['DECLINED', 'ERROR', 'VOIDED'].includes(r.transactionStatus)) return fail(`Wompi informó: ${r.transactionMessage || r.transactionStatus}.`, r);
      }
      // Si no, se espera al webhook unos segundos.
      let tries = 0;
      const timer = setInterval(async () => {
        tries += 1;
        try {
          checkout = await api(`/api/public/checkouts/${id}?t=${encodeURIComponent(t)}`);
          if (checkout.status === 'paid') { clearInterval(timer); ready(checkout); }
          else if (checkout.status === 'registered') { clearInterval(timer); info('Tu usuario ya existe', 'Inicia sesión con tu correo y contraseña.'); }
          else if (tries >= 30) { clearInterval(timer); fail('No recibimos la confirmación del pago todavía. Si ya pagaste, espera un minuto y recarga esta página; el registro queda guardado.', checkout); }
          else if (tries === 6) $('#wait-text').textContent = 'Wompi aún no confirma… seguimos intentando. Si pagaste con PSE puede tardar un poco más.';
        } catch (err) { clearInterval(timer); fail(err.message, checkout); }
      }, 3000);
    } catch (err) {
      info('Algo salió mal', err.message);
    }
  }

  $('#reg-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; const err = $('#reg-error'); err.hidden = true;
    if (!f.reportValidity()) return;
    if (f.password.value !== f.password2.value) { err.textContent = 'Las contraseñas no coinciden.'; err.hidden = false; return; }
    const btn = $('#reg-submit'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Creando tu cuenta…';
    try {
      const r = await api(`/api/public/checkouts/${id}/register`, { method: 'POST', body: { token: t, name: f.name.value.trim(), email: f.email.value.trim(), password: f.password.value } });
      try { localStorage.removeItem('vt_checkout'); } catch { /* nada */ }
      window.location.href = `${(r.crmUrl || CFG.crmUrl).replace(/\/$/, '')}/bienvenida?token=${encodeURIComponent(r.token)}`;
    } catch (ex) {
      err.textContent = ex.code === 'email_taken' ? 'Ya existe un usuario con ese correo. Usa otro o inicia sesión.' : ex.message;
      err.hidden = false; btn.disabled = false; btn.textContent = 'Crear mi usuario y entrar';
    }
  });

  start();
})();
