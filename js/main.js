const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
const desktop=window.matchMedia('(min-width:54rem)');
const intro=document.getElementById('intro');
const page=document.documentElement;
const pause=(ms)=>new Promise(resolve=>window.setTimeout(resolve,ms));

function resetToTop() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (window.location.hash) {
    history.replaceState(history.state, '', window.location.pathname + window.location.search);
  }
  window.scrollTo({left:0, top:0, behavior:'instant'});
}

resetToTop();
let viewer, request=0, introFinished=false;

async function update() {
  const id=++request;
  viewer?.dispose();
  viewer=undefined;
  const atStart=()=>window.scrollY===0 && !window.location.hash;
  if (motion.matches || !desktop.matches || (introFinished && !atStart())) {
    page.dataset.viewerState='static';
    return;
  }
  page.dataset.viewerState='loading';
  const current=()=>id===request && !motion.matches && desktop.matches;
  try {
    const {mountViewer}=await import('./viewer.js');
    if (!current()) return;
    const mounted=await mountViewer(()=>current() && (!introFinished || atStart()));
    if (current()) {
      viewer=mounted ?? undefined;
      page.dataset.viewerState=mounted?'ready':'static';
      if (introFinished && atStart()) viewer?.start();
    }
    else mounted?.dispose();
  } catch (error) {
    if (current()) page.dataset.viewerState='static';
    console.info('The portfolio is using the static project cards.',error);
  }
}
for (const query of [motion,desktop]) query.addEventListener('change',update);
const firstFrame=update();

async function revealIntro() {
  // Render the hero behind the reveal, then start tracking scroll from the top.
  const gentle=motion.matches;
  await Promise.all([pause(gentle?450:1050),Promise.race([firstFrame,pause(3400)])]);
  intro.classList.add('is-revealing');
  const finish=()=>{
    if (introFinished) return;
    introFinished=true;
    page.classList.remove('intro-pending');
    intro.hidden=true;
    intro.removeEventListener('animationend',onReveal);
    resetToTop();
    if (window.scrollY===0) viewer?.start();
  };
  const onReveal=(event)=>{if (event.target===intro&&event.animationName==='intro-finish') finish();};
  intro.addEventListener('animationend',onReveal);
  window.setTimeout(finish,gentle?320:940);
}
revealIntro();

window.addEventListener('pageshow', event=>{
  if (!event.persisted) return;
  resetToTop();
  viewer?.reset();
});

