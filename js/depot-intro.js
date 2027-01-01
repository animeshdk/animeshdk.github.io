(() => {
  const page = document.documentElement;
  const intro = document.getElementById('depot-intro');
  const wipe = intro.querySelector('.intro-wipe');
  const content = [...document.querySelectorAll('body > main, body > footer')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(resolve => window.setTimeout(resolve, ms));
  if (!page.classList.contains('intro-pending')) return;
  page.classList.add('intro-controlled');
  for (const element of content) element.inert = true;

  async function reveal() {
    // Keep scene construction and canvas-label generation out of the signature animation.
    await wait(reduced ? 520 : 1310);
    let finishReveal, timedOut = false;
    const finished = new Promise(resolve => { finishReveal = resolve; });
    const ready = import('./depot.js').then(async ({prepareDepot}) => {
      if (timedOut) await finished;
      return prepareDepot();
    }).catch(error => {
      console.warn('The 3D depot is unavailable.', error);
      return null;
    });
    const start = await Promise.race([
      ready,
      wait(6000).then(() => { timedOut = true; return null; })
    ]);

    window.scrollTo(0, 0);
    intro.classList.add('is-unveiling');
    if (start) start();
    else void ready.then(async lateStart => { await finished; lateStart?.(); });
    const end = event => {
      const animation = reduced ? 'intro-dissolve' : 'intro-unveil';
      if (event.target === wipe && event.animationName === animation) finish();
    };
    function finish() {
      intro.removeEventListener('animationend', end);
      intro.hidden = true;
      page.classList.remove('intro-pending', 'intro-controlled');
      for (const element of content) element.inert = false;
      finishReveal();
    }
    intro.addEventListener('animationend', end);
    window.setTimeout(finish, reduced ? 300 : 1040);
  }

  reveal();
})();
