const shelf = document.querySelector('#engineering-shelf');
const scroll = shelf.querySelector('.shelf-scroll');
const volumes = [...shelf.querySelectorAll('.volume')];
const triggers = volumes.map(volume => volume.querySelector('.book-trigger'));
const covers = volumes.map(volume => volume.querySelector('.book-cover'));
const soundToggle = shelf.querySelector('.shelf-sound');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const mouse = matchMedia('(hover: hover) and (pointer: fine)');
let openIndex = -1;
let cursor = 0;
let audio;
let outputGain;
let pendingSlide = false;
let soundEnabled = true;
let lastTap = -Infinity;

function playFoley(kind) {
  if (!soundEnabled) return;
  if (audio?.state !== 'running') {
    if (kind === 'slide') pendingSlide = true;
    return;
  }
  const tap = kind === 'tap';
  const duration = tap ? .045 : .17;
  const count = Math.ceil(audio.sampleRate * duration);
  const buffer = audio.createBuffer(1, count, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  let grain = 0;
  for (let i = 0; i < count; i++) {
    grain = .66 * grain + .34 * (Math.random() * 2 - 1);
    samples[i] = grain;
  }
  const now = audio.currentTime;
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const envelope = audio.createGain();
  source.buffer = buffer;
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(tap ? 720 : 1600, now);
  filter.frequency.exponentialRampToValueAtTime(tap ? 340 : 650, now + duration);
  filter.Q.value = .6;
  envelope.gain.setValueAtTime(.001, now);
  envelope.gain.linearRampToValueAtTime(tap ? .10 : .19, now + (tap ? .005 : .018));
  envelope.gain.exponentialRampToValueAtTime(.001, now + duration);
  source.connect(filter).connect(envelope).connect(outputGain);
  source.start(now);
}

function syncSoundToggle() {
  soundToggle.setAttribute('aria-pressed', String(soundEnabled));
  soundToggle.textContent = `Sound: ${soundEnabled ? 'ON' : 'OFF'}`;
  if (outputGain) outputGain.gain.setValueAtTime(soundEnabled ? 1 : 0, audio.currentTime);
}

async function unlockAudio() {
  if (!soundEnabled) return false;
  if (!audio) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    try {
      audio = new Audio();
      outputGain = audio.createGain();
      outputGain.connect(audio.destination);
    } catch {
      soundEnabled = false;
      syncSoundToggle();
      soundToggle.textContent = 'Sound unavailable';
      soundToggle.disabled = true;
      return false;
    }
  }
  try {
    if (audio.state !== 'running') await audio.resume();
    if (!soundEnabled || audio.state !== 'running') return false;
    if (pendingSlide) {
      pendingSlide = false;
      playFoley('slide');
    }
    return true;
  } catch {
    // Pointer movement alone may not count as a browser activation. Retry on a click or key.
    return false;
  }
}

function primeSound(event) {
  if (event.isTrusted && audio?.state !== 'running') void unlockAudio();
}
document.addEventListener('pointermove', primeSound, {capture:true, passive:true, once:true});
for (const name of ['pointerdown', 'pointerup', 'click', 'keydown']) {
  document.addEventListener(name, primeSound, {capture:true, passive:true});
}
syncSoundToggle();

soundToggle.addEventListener('click', async () => {
  soundEnabled = !soundEnabled;
  pendingSlide = false;
  syncSoundToggle();
  if (soundEnabled && await unlockAudio()) playFoley('tap');
});

function revealHorizontally(index) {
  const row = scroll.getBoundingClientRect();
  const book = volumes[index].getBoundingClientRect();
  const margin = 12;
  if (book.left >= row.left + margin && book.right <= row.right - margin) return;
  scroll.scrollBy({
    left: book.left + book.width / 2 - row.left - row.width / 2,
    behavior: reduced.matches ? 'instant' : 'smooth'
  });
}

function setCursor(index, focus = false) {
  triggers[cursor].tabIndex = -1;
  cursor = index;
  triggers[cursor].tabIndex = 0;
  if (focus) triggers[cursor].focus({preventScroll: true});
  revealHorizontally(cursor);
}

function resetTilt(index) {
  for (const property of ['--tilt-x', '--tilt-y', '--sheen-x', '--sheen-y']) {
    volumes[index].style.removeProperty(property);
  }
}

function toggleBook(index) {
  if (index === openIndex) return;
  const previous = openIndex;
  openIndex = index;
  if (previous >= 0) {
    volumes[previous].classList.remove('is-open');
    triggers[previous].setAttribute('aria-expanded', 'false');
    triggers[previous].setAttribute('aria-label', `Open ${triggers[previous].dataset.title}`);
    covers[previous].inert = true;
    resetTilt(previous);
  }
  if (index >= 0) {
    volumes[index].classList.add('is-open');
    triggers[index].setAttribute('aria-expanded', 'true');
    triggers[index].setAttribute('aria-label', `Close ${triggers[index].dataset.title}`);
    covers[index].inert = false;
    requestAnimationFrame(() => {
      if (openIndex === index) revealHorizontally(index);
    });
  }
  playFoley('slide');
}

volumes.forEach((volume, index) => {
  const trigger = triggers[index];
  trigger.tabIndex = index === cursor ? 0 : -1;
  trigger.addEventListener('click', () => {
    setCursor(index, true);
    toggleBook(index === openIndex ? -1 : index);
  });
  trigger.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse' || openIndex === index || performance.now() - lastTap < 90) return;
    lastTap = performance.now();
    playFoley('tap');
  });
  volume.addEventListener('pointermove', event => {
    if (openIndex !== index || reduced.matches || !mouse.matches || event.pointerType !== 'mouse') return;
    const rect = volume.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    volume.style.setProperty('--tilt-x', `${(.5 - y) * 9}deg`);
    volume.style.setProperty('--tilt-y', `${(x - .5) * 13}deg`);
    volume.style.setProperty('--sheen-x', `${15 + x * 67}%`);
    volume.style.setProperty('--sheen-y', `${10 + y * 65}%`);
  });
  volume.addEventListener('pointerleave', () => resetTilt(index));
  volume.addEventListener('transitionend', event => {
    if (event.target === volume && event.propertyName === 'flex-basis' && openIndex === index) {
      revealHorizontally(index);
    }
  });
});

scroll.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const last = volumes.length - 1;
  let next;
  switch (event.key) {
    case 'ArrowLeft': next = cursor === 0 ? last : cursor - 1; break;
    case 'ArrowRight': next = cursor === last ? 0 : cursor + 1; break;
    case 'Home': next = 0; break;
    case 'End': next = last; break;
    case 'Escape':
      if (openIndex < 0) return;
      event.preventDefault();
      setCursor(openIndex, true);
      toggleBook(-1);
      return;
    default: return;
  }
  event.preventDefault();
  setCursor(next, true);
  if (openIndex >= 0) toggleBook(next);
});

reduced.addEventListener('change', () => {
  if (openIndex >= 0) resetTilt(openIndex);
});
shelf.setAttribute('data-enhanced', '');
