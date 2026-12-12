(() => {
  const params = new URLSearchParams(window.location.search);
  const companyId = params.get('companyId') || sessionStorage.getItem('jewelerp-company-id');
  const banner = document.querySelector('#visitor-banner');
  if (companyId) {
    sessionStorage.setItem('jewelerp-company-id', companyId);
    if (!sessionStorage.getItem('jewelerp-session-id')) {
      sessionStorage.setItem('jewelerp-session-id', window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`);
    }
    banner.textContent = `Visiting as company ${companyId}`;
  } else if (banner) {
    banner.textContent = 'Demo preview. Open this site from a MarketPulse company record to enable activity tracking.';
    banner.classList.add('untracked');
  }
  const eventId = () => window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}-${Math.random()}`;
  const track = (eventType) => {
    if (!companyId) return;
    fetch('/demo/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
        keepalive: true,
      body: JSON.stringify({
        companyId,
        eventType,
        pageUrl: `${window.location.pathname}${window.location.search}`,
        sessionId: sessionStorage.getItem('jewelerp-session-id'),
        eventId: eventId(),
      }),
    }).catch(() => {});
  };
  const pageEvent = document.body.dataset.event;
  if (pageEvent) {
    track(pageEvent);
    if (pageEvent === 'homepage_visit') {
      if (sessionStorage.getItem('jewelerp-home-seen')) track('repeated_visit');
      sessionStorage.setItem('jewelerp-home-seen', 'true');
    }
  }
  document.querySelectorAll('[data-track]').forEach((link) => {
    link.addEventListener('click', () => track(link.dataset.track));
  });
  const form = document.querySelector('#contact-form');
  if (form) form.addEventListener('submit', (event) => {
    event.preventDefault();
    track('contact_form_submission');
    form.reset();
    document.querySelector('#form-result').textContent = 'Thank you. The JewelERP team will be in touch.';
  });
})();
