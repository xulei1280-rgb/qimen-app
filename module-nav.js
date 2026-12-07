(() => {
  const root = document.documentElement;
  function centerNavigation() {
    // Only the navigation compensates when a classic scrollbar reserves space.
    const width = window.innerWidth;
    const inset = `${(width - root.clientWidth) / 2}px`;
    if (root.style.getPropertyValue('--module-viewport-width') !== `${width}px`) {
      root.style.setProperty('--module-viewport-width', `${width}px`);
    }
    if (root.style.getPropertyValue('--module-scroll-inset') !== inset) {
      root.style.setProperty('--module-scroll-inset', inset);
    }
  }
  centerNavigation();
  const layout = new ResizeObserver(centerNavigation);
  layout.observe(root);
  layout.observe(document.body);
  new MutationObserver(centerNavigation).observe(root, { attributes: true, attributeFilter: ['class','style'] });
  window.addEventListener('resize', centerNavigation);
})();
