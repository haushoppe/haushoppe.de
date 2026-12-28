// Klick auf „Karte laden" oder „Werk starten" (ClickToLoad.astro): ersetzt den Platzhalter durch das
// iframe des Anbieters. Delegation am Dokument, damit es auch nach Seitenübergängen greift.
document.addEventListener('click', function (e) {
  var btn = e.target.closest && e.target.closest('.ctl__btn');
  var box = btn && btn.closest('.ctl');
  if (!box) return;
  var iframe = document.createElement('iframe');
  // Rechte vor der Adresse setzen: Sie gelten nur für danach geladene Inhalte.
  if (box.dataset.sandbox) iframe.setAttribute('sandbox', box.dataset.sandbox);
  if (box.dataset.allow) iframe.setAttribute('allow', box.dataset.allow);
  iframe.setAttribute('referrerpolicy', box.dataset.referrerpolicy);
  iframe.setAttribute('allowfullscreen', '');
  iframe.title = box.dataset.title;
  iframe.src = box.dataset.src;
  iframe.tabIndex = 0;
  box.replaceChildren(iframe);
  iframe.focus();
});
