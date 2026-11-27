(function () {
  try {
    var stored = localStorage.getItem('wxb-theme');
    var fallback = document.documentElement.getAttribute('data-default-theme') || 'dark';
    document.documentElement.setAttribute(
      'data-theme',
      stored === 'light' || stored === 'dark' ? stored : fallback
    );
  } catch (error) {
    /* Storage may be unavailable. */
  }
})();
