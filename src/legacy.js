// Older browsers still found on pharmacy computers (Firefox 115 ESR, the last for Windows 7): they have no
// :has() selector, so the few rules that use it are given here as classes. Newer browsers stop at once.
(() => {
  if (window.CSS && CSS.supports && CSS.supports('selector(:has(a))')) return;
  const shown = (el) => !el.hidden;
  const sync = () => {
    for (const g of document.querySelectorAll('.gate')) g.classList.toggle('solo', !g.querySelector('.gate-side'));
    for (const n of document.querySelectorAll('.notices')) n.classList.toggle('empty', ![...n.children].some(shown));
    for (const g of document.querySelectorAll('.grp')) g.classList.toggle('empty', ![...g.children].some((c) => c.tagName === 'DETAILS' && shown(c)));
  };
  const start = () => {
    sync();
    new MutationObserver(sync).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
