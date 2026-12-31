(() => {
  const page = document.documentElement;
  const intro = document.getElementById('depot-intro');
  const stage = document.getElementById('stage');
  const content = [...document.querySelectorAll('body > main, body > footer')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(resolve => window.setTimeout(resolve, ms));
  if (!page.classList.contains('intro-pending')) return;
  for (const element of content) element.inert = true;

  const firstFrame = new Promise(resolve => {
    stage.addEventListener('depotfirstframe', resolve, {once:true});
    document.addEventListener('error', event => {
      if (event.target?.id === 'depot-scene-script') resolve();
    }, {capture:true});
  });

  async function reveal() {
    await Promise.all([wait(reduced ? 520 : 1310), Promise.race([firstFrame, wait(3100)])]);
    window.scrollTo(0, 0);
    intro.classList.add('is-unveiling');
    const end = event => {
      const animation = reduced ? 'intro-dissolve' : 'intro-unveil';
      if (event.target === intro && event.animationName === animation) finish();
    };
    function finish() {
      intro.removeEventListener('animationend', end);
      intro.hidden = true;
      page.classList.remove('intro-pending');
      for (const element of content) element.inert = false;
    }
    intro.addEventListener('animationend', end);
    window.setTimeout(finish, reduced ? 300 : 1040);
  }

  reveal();
})();
