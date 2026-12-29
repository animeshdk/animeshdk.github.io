const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
const desktop=window.matchMedia('(min-width:54rem)');
const intro=document.getElementById('intro');

if (!motion.matches && !location.hash) {
  intro.hidden=false;
  const end=()=>{intro.hidden=true;};
  intro.addEventListener('animationend',event=>{if(event.target===intro)end();});
  window.setTimeout(end,2050);
}

let teardown, request=0;
async function update() {
  const id=++request;
  teardown?.();
  teardown=undefined;
  if (motion.matches || !desktop.matches) return;
  const current=()=>id===request && !motion.matches && desktop.matches;
  try {
    const {mountViewer}=await import('./viewer.js');
    if (!current()) return;
    const mounted=await mountViewer(current);
    if (current()) teardown=mounted ?? undefined;
    else mounted?.();
  } catch (error) {
    console.info('The portfolio is using the static project cards.',error);
  }
}
for (const query of [motion,desktop]) query.addEventListener('change',update);
update();

