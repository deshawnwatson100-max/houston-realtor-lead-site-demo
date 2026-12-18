(() => {
  const splash = document.getElementById('splash');
  const enter = () => { if (!splash) return; splash.classList.add('hide'); setTimeout(() => splash.remove(), 700); };
  splash?.addEventListener('click', enter);
  splash?.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(); } });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || sessionStorage.getItem('atelier-entered')) enter();
  else setTimeout(() => { enter(); sessionStorage.setItem('atelier-entered','1'); }, 1900);
  document.getElementById('year').textContent = new Date().getFullYear();
  const toggle = document.getElementById('menu-button');
  const menu = document.getElementById('mobile-menu');
  toggle.addEventListener('click', () => { menu.hidden = !menu.hidden; toggle.setAttribute('aria-expanded', String(!menu.hidden)); toggle.setAttribute('aria-label', menu.hidden ? 'Open menu' : 'Close menu'); });
  menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => { menu.hidden = true; toggle.setAttribute('aria-expanded','false'); toggle.setAttribute('aria-label','Open menu'); }));
  const form = document.getElementById('project-form');
  const status = document.getElementById('form-status');
  if (new URLSearchParams(location.search).has('submitted')) { status.hidden = false; status.textContent = 'Thank you. Your project inquiry has been submitted.'; }
  form.addEventListener('submit', async e => {
    if (!form.reportValidity()) return;
    e.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    status.hidden = false;
    status.classList.remove('error');
    status.textContent = 'Submitting your inquiry…';
    try {
      const response = await fetch('/', { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body:new URLSearchParams(new FormData(form)).toString() });
      if (!response.ok) throw new Error('Submission failed');
      form.reset();
      status.textContent = 'Thank you. Your project inquiry has been submitted. We will follow up by email.';
    } catch (error) {
      status.classList.add('error');
      status.textContent = 'We could not submit your inquiry. Please try again shortly.';
    } finally { button.disabled = false; }
  });
})();
