document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-copy-target]');
  if (!button) return;
  const input = document.getElementById(button.dataset.copyTarget);
  if (!input) return;
  try {
    await navigator.clipboard.writeText(input.value);
    const original = button.textContent;
    button.textContent = button.dataset.copied || original;
    setTimeout(() => { button.textContent = original; }, 2000);
  } catch {
    input.select();
  }
});

function initDocsToc() {
  const toc = document.querySelector('[data-docs-toc]');
  if (!toc) return;
  const links = [...toc.querySelectorAll('[data-docs-section]')];
  const toggle = toc.querySelector('[data-docs-toc-toggle]');
  const progress = toc.querySelector('[data-docs-progress]');
  const sections = links
    .map((link) => ({
      link,
      heading: document.getElementById(link.dataset.docsSection),
    }))
    .filter((entry) => entry.heading);

  const narrow = window.matchMedia('(max-width: 900px)');

  const collapse = (collapsed) => {
    toc.classList.toggle('is-collapsed', collapsed);
    if (toggle) toggle.setAttribute('aria-expanded', String(!collapsed));
  };

  if (toggle) {
    toggle.addEventListener('click', () => {
      collapse(!toc.classList.contains('is-collapsed'));
    });
    collapse(narrow.matches);
    narrow.addEventListener('change', (event) => collapse(event.matches));
  }

  let frame = 0;
  let activeLink = null;

  const update = () => {
    frame = 0;
    const offset = 96;
    let index = 0;
    for (let i = 0; i < sections.length; i += 1) {
      if (sections[i].heading.getBoundingClientRect().top - offset <= 0) index = i;
      else break;
    }
    const active = sections[index]?.link ?? null;
    if (active !== activeLink) {
      activeLink?.classList.remove('is-active');
      active?.classList.add('is-active');
      activeLink = active;
    }

    if (progress) {
      const root = document.documentElement;
      const scrollable = root.scrollHeight - root.clientHeight;
      progress.style.width = `${scrollable > 0 ? Math.min(100, (root.scrollTop / scrollable) * 100) : 0}%`;
    }
  };

  const schedule = () => {
    if (frame) return;
    frame = requestAnimationFrame(update);
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initDocsToc, { once: true });
} else {
  initDocsToc();
}
