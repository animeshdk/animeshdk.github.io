const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
const desktop=window.matchMedia('(min-width:54rem)');
const intro=document.getElementById('intro');
const page=document.documentElement;
const pause=(ms)=>new Promise(resolve=>window.setTimeout(resolve,ms));

let teardown, request=0;
async function update() {
  const id=++request;
  teardown?.();
  teardown=undefined;
  if (motion.matches || !desktop.matches) {
    page.dataset.viewerState='static';
    return;
  }
  page.dataset.viewerState='loading';
  const current=()=>id===request && !motion.matches && desktop.matches;
  try {
    const {mountViewer}=await import('./viewer.js');
    if (!current()) return;
    const mounted=await mountViewer(current);
    if (current()) {
      teardown=mounted ?? undefined;
      page.dataset.viewerState=mounted?'ready':'static';
    }
    else mounted?.();
  } catch (error) {
    if (current()) page.dataset.viewerState='static';
    console.info('The portfolio is using the static project cards.',error);
  }
}
for (const query of [motion,desktop]) query.addEventListener('change',update);
const firstFrame=update();

async function revealIntro() {
  // Run on every navigation, including deep links. A slow model never traps the page behind the overlay.
  const gentle=motion.matches;
  await Promise.all([pause(gentle?450:1050),Promise.race([firstFrame,pause(3400)])]);
  intro.classList.add('is-revealing');
  const finish=()=>{
    page.classList.remove('intro-pending');
    intro.hidden=true;
    intro.removeEventListener('animationend',onReveal);
  };
  const onReveal=(event)=>{if (event.target===intro&&event.animationName==='intro-finish') finish();};
  intro.addEventListener('animationend',onReveal);
  window.setTimeout(finish,gentle?320:940);
}
revealIntro();

