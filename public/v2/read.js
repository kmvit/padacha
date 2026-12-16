(() => {
  const button = document.querySelector('#copy-story');
  const message = document.querySelector('#copy-note');
  button.onclick = async () => {
    const url = location.origin + location.pathname;
    try {
      await navigator.clipboard.writeText(url);
      message.textContent = 'Ссылка скопирована';
    } catch {
      message.textContent = url;
      const selection = getSelection();
      selection.selectAllChildren(message);
    }
  };
  const progress = document.querySelector('#progress');
  const body = document.querySelector('.prose');
  const update = () => {
    const bounds = body.getBoundingClientRect();
    progress.value = (innerHeight - bounds.top) / Math.max(1,bounds.height);
  };
  window.addEventListener('scroll', update, {passive:true});
  window.addEventListener('resize', update);
  new ResizeObserver(update).observe(body);
  update();
})();
