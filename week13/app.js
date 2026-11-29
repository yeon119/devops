(() => {
  const slides = [...document.querySelectorAll('.slide')];
  const page = document.getElementById('page');
  const previous = document.getElementById('prev');
  const next = document.getElementById('next');
  const overview = document.getElementById('overview');
  const pageList = document.getElementById('page-list');
  const imageDialog = document.getElementById('image-dialog');
  const zoomImage = document.getElementById('zoom-image');
  const imageCaption = document.getElementById('image-caption');
  let current = 0;

  const numberFromHash = () => {
    const value = Number.parseInt(location.hash.slice(1), 10);
    return Number.isInteger(value) && value >= 1 && value <= slides.length ? value - 1 : 0;
  };

  function showSlide(index, updateHash = true) {
    current = Math.max(0, Math.min(slides.length - 1, index));
    slides.forEach((slide, i) => {
      slide.classList.toggle('active', i === current);
      slide.setAttribute('aria-hidden', String(i !== current));
      if (i === current) slide.scrollTop = 0;
    });
    page.textContent = `${current + 1} / ${slides.length}`;
    previous.disabled = current === 0;
    next.disabled = current === slides.length - 1;
    if (updateHash && location.hash !== `#${current + 1}`) location.hash = String(current + 1);
    [...pageList.children].forEach((button, i) => button.setAttribute('aria-current', String(i === current)));
  }

  slides.forEach((slide, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${i + 1}. ${slide.dataset.title}`;
    button.addEventListener('click', () => {
      showSlide(i);
      overview.close();
    });
    pageList.append(button);
  });


  previous.addEventListener('click', () => showSlide(current - 1));
  next.addEventListener('click', () => showSlide(current + 1));
  document.getElementById('index').addEventListener('click', () => overview.showModal());
  document.getElementById('full').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  });
  document.querySelectorAll('.image-button').forEach(button => {
    button.addEventListener('click', () => {
      zoomImage.src = button.dataset.image;
      zoomImage.alt = button.querySelector('img').alt;
      imageCaption.textContent = button.dataset.caption;
      imageDialog.showModal();
    });
  });
  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.querySelector('.close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
  });
  document.addEventListener('keydown', event => {
    if ([overview, imageDialog].some(dialog => dialog.open)) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
    const key = event.key.toLowerCase();
    if (['arrowright', 'arrowdown', 'pagedown'].includes(key)) showSlide(current + 1);
    else if (['arrowleft', 'arrowup', 'pageup'].includes(key)) showSlide(current - 1);
    else if (key === 'home') showSlide(0);
    else if (key === 'end') showSlide(slides.length - 1);
    else if (key === 'g') overview.showModal();
    else if (key === 'f') {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    } else return;
    event.preventDefault();
  });
  window.addEventListener('hashchange', () => showSlide(numberFromHash(), false));
  showSlide(numberFromHash(), false);
})();
