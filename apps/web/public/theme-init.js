// Sets light or dark before first paint, so the page never flashes.
(function () {
  var mode = 'light';
  try {
    var saved = localStorage.getItem('hostroll-mode');
    if (saved === 'light' || saved === 'dark') mode = saved;
    else if (window.matchMedia('(prefers-color-scheme: dark)').matches) mode = 'dark';
  } catch (e) {}
  document.documentElement.setAttribute('data-mode', mode);
})();
