// Measure contact intent only. Never pass link destinations or field values.
document.addEventListener('click', event => {
  const link = event.target.closest('a[href]');
  if (!link) return;
  if (link.hostname === 'wa.me' || link.hostname === 'api.whatsapp.com') {
    gtag('event', 'whatsapp_click');
  } else if (link.protocol === 'tel:') {
    gtag('event', 'phone_click');
  } else if (link.protocol === 'mailto:') {
    gtag('event', 'email_click');
  }
}, true);

document.addEventListener('submit', event => {
  const form = event.target;
  if (!form.matches('form[action="/contact/"][method="post"]')) return;
  const data = new FormData(form);
  if (!data.get('website') && ['name', 'phone', 'message'].every(key => data.get(key)?.trim())) {
    // The server opens a WhatsApp draft. Sending it is a separate user action.
    gtag('event', 'contact_draft_submit');
  }
}, true);
