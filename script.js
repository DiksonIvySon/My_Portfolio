document.documentElement.classList.add('js');

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Welcome intro: the line follows real loading, then the doors open ..................
const page = document.documentElement;

function playIntro() {
    const intro = document.querySelector('.intro');
    const MIN_TIME = 950, MAX_TIME = 3500;
    const start = performance.now();
    let shown = 0, stage = 'loading', previous = start;
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));

    // what the first screen needs
    const portraitImage = document.querySelector('.firstPage-picture-container img');
    const needs = [document.fonts.ready, portraitImage.decode().catch(() => {}), intro.querySelector('img').decode().catch(() => {})];
    let ready = 0;
    needs.forEach((need) => need.then(() => { ready += 1; }));

    function fill(now) {
        if (stage !== 'loading') return;
        const time = now - start;
        const loaded = time > MAX_TIME ? 1 : ready / needs.length;
        const goal = Math.min(loaded, time / MIN_TIME);
        // eased by time, so it takes as long on a slow screen as on a fast one
        shown += (goal - shown) * (1 - Math.exp(-(now - previous) / 60));
        previous = now;
        if (goal === 1 && shown > 0.97) {
            intro.style.setProperty('--loaded', 1);
            welcome();
            return;
        }
        intro.style.setProperty('--loaded', shown.toFixed(4));
        requestAnimationFrame(fill);
    }

    async function welcome() {
        stage = 'welcome';
        intro.classList.add('is-ready');
        await wait(720);
        open();
    }

    async function open() {
        if (stage === 'open') return;
        stage = 'open';
        try { sessionStorage.setItem('introSeen', '1'); } catch (e) { /* private mode */ }
        intro.style.setProperty('--loaded', 1);
        intro.classList.add('is-parting');
        await wait(330);
        intro.classList.add('is-open');
        await wait(180);
        page.classList.add('is-opening');
        document.dispatchEvent(new Event('siteopen'));
        await wait(800);
        page.classList.remove('is-loading', 'is-opening');
        removeEventListener('keydown', open);
        intro.remove();
    }

    // click, tap or any key skips it
    intro.addEventListener('click', open);
    addEventListener('keydown', open);
    requestAnimationFrame(fill);
}

const introPlaying = page.classList.contains('is-loading');
if (introPlaying) playIntro();

// Mobile navigation ..................................................................
const primaryNavigation = document.querySelector('.primary-navigation');
const mobileNavToggle = document.querySelector('.mobile-nav-toggle');
const mobileNavToggle_span = document.querySelector('.mobile-nav-toggle-span');

function setNavOpen(open) {
    primaryNavigation.setAttribute('data-visible', open);
    mobileNavToggle.setAttribute('aria-expanded', open);
    mobileNavToggle_span.innerHTML = `<i aria-hidden="true" class="fa-solid ${open ? 'fa-xmark' : 'fa-bars'}"></i>`;
}

mobileNavToggle.addEventListener('click', () => {
    setNavOpen(primaryNavigation.getAttribute('data-visible') !== 'true');
});

// close the menu when a link is chosen, or with Escape
const navLinks = document.querySelectorAll('.nav-link');
navLinks.forEach((link) => link.addEventListener('click', () => setNavOpen(false)));

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && primaryNavigation.getAttribute('data-visible') === 'true') {
        setNavOpen(false);
        mobileNavToggle.focus();
    }
});

// highlight the section being read (only the first link to a section, so one item is lit)
const sectionLinks = new Map();
navLinks.forEach((link) => {
    const section = document.querySelector(link.getAttribute('href'));
    if (section && !sectionLinks.has(section)) sectionLinks.set(section, link);
});

const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => sectionLinks.get(entry.target).classList.toggle('is-current', entry.isIntersecting));
}, { rootMargin: '-45% 0px -54% 0px' });
sectionLinks.forEach((link, section) => sectionObserver.observe(section));

// Reading progress bar and back to top button ........................................
const progressBar = document.querySelector('.scrollbar');
const backToHome = document.querySelector('.backToHome');
let scrollQueued = false;
let lastScroll = window.scrollY;

function updateScroll() {
    scrollQueued = false;
    const fullHeight = document.documentElement.scrollHeight - window.innerHeight;
    progressBar.style.width = `${(window.scrollY / fullHeight) * 100}vw`;
    // on phones it only appears when scrolling back up, so it does not sit on the text
    const wanted = window.innerWidth > 800 || window.scrollY < lastScroll;
    backToHome.classList.toggle('is-visible', wanted && window.scrollY > window.innerHeight * 0.7);
    lastScroll = window.scrollY;
}

window.addEventListener('scroll', () => {
    if (!scrollQueued) {
        scrollQueued = true;
        requestAnimationFrame(updateScroll);
    }
}, { passive: true });
updateScroll();

// Reveal on scroll ...................................................................
const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('show');
        revealObserver.unobserve(entry.target);
        setTimeout(() => {
            entry.target.classList.add('settled');
            document.dispatchEvent(new Event('cardsettled'));
        }, 1400);
    });
}, { threshold: 0.12 });

function reveal(selector, extraClass, stagger = 0, perRow = 1) {
    document.querySelectorAll(selector).forEach((el, i) => {
        el.classList.add('reveal');
        if (extraClass) el.classList.add(extraClass);
        if (stagger) el.style.setProperty('--d', `${(i % perRow) * stagger}s`);
        revealObserver.observe(el);
    });
}

reveal('.pageHeading');
reveal('.myAboutPage-picture', 'reveal-mask');
reveal('.myhiking-picture', 'reveal-from-right');
reveal('.mypainting-picture', 'reveal-from-right');
reveal('.aboutMe-info-text');
reveal('.allTechnologies > div', '', 0.08, 2);
reveal('.project-container', '', 0.1, 3);
reveal('.blog-card', 'reveal-side', 0.12, 3);
reveal('footer > hr', 'reveal-line');

// Parallax and 3D project cards ......................................................
// One loop eases every value towards its target and stops when nothing is moving.
const clamp = (value, limit) => Math.min(Math.max(value, -limit), limit);
const canHover = window.matchMedia('(hover: hover) and (pointer: fine)');

function pageTop(el) {
    let top = 0;
    for (let node = el; node; node = node.offsetParent) top += node.offsetTop;
    return top;
}

function startDepth() {
    const animated = [];
    let frame = 0;

    // apply(el, value) writes one eased number to the page
    function animate(el, target, apply, speed = 0.14, ready = () => true) {
        const item = { el, target, apply, speed, ready, value: 0, middle: 0 };
        animated.push(item);
        return item;
    }

    // hero layers leave at different speeds, so the scene gains depth as it scrolls away
    const heroLayer = (selector, rate, phoneRate) => document.querySelectorAll(selector).forEach((el) => {
        animate(el, () => Math.min(window.scrollY, window.innerHeight) * (window.innerWidth > 800 ? rate : phoneRate),
            (v) => { el.style.translate = `0 ${v.toFixed(2)}px`; }, 0.3);
    });
    heroLayer('.neural-canvas', 0.2, 0);
    // the network dims as the strands below take over
    const heroNetwork = document.querySelector('.neural-canvas');
    animate(heroNetwork, () => 100 * Math.min(Math.max(window.scrollY / window.innerHeight - 0.25, 0) * 1.5, 0.8),
        (v) => { heroNetwork.style.opacity = (1 - v / 100).toFixed(3); }, 0.3);
    heroLayer('.firstPage-tittle', -0.14, -0.08);
    heroLayer('.firstPageSideContent', -0.08, 0);
    heroLayer('.firstPage-picture-container', 0.05, 0);

    // distance of an element from the middle of the screen, in screen heights
    const fromMiddle = (item) => (item.middle - window.scrollY) / window.innerHeight - 0.5;

    // About photos drift past each other (the reveal uses "translate", so "transform" is free)
    [['.myhiking-picture', 70, 26], ['.mypainting-picture', -60, 24], ['.myAboutPage-picture', 24, 12]].forEach(([selector, rate, limit]) => {
        const el = document.querySelector(selector);
        const item = animate(el, () => clamp(fromMiddle(item) * rate, limit),
            (v) => { el.style.transform = `translate3d(0, ${v.toFixed(2)}px, 0)`; });
    });

    document.querySelectorAll('.project-container').forEach((card) => {
        const pointer = { x: 0, y: 0, over: false, focus: false };
        const settled = () => card.classList.contains('settled');
        const set = (name, unit) => (v) => card.style.setProperty(name, v.toFixed(3) + unit);

        const tilt = animate(card, () => clamp(fromMiddle(tilt) * (canHover.matches ? 9 : 13), 7) * (pointer.over ? 0.3 : 1), set('--sx', 'deg'), 0.14, settled);
        const drift = animate(card, () => clamp(fromMiddle(drift) * 22, 10), set('--py', 'px'), 0.14, settled);
        animate(card, () => (pointer.over ? -pointer.y * 13 : 0), set('--rx', 'deg'), 0.14, settled);
        animate(card, () => (pointer.over ? pointer.x * 17 : 0), set('--ry', 'deg'), 0.14, settled);
        // without a cursor, the card nearest the middle of the screen lifts its layers
        const pop = animate(card, () => {
            if (pointer.over || pointer.focus) return 1;
            return canHover.matches ? 0 : Math.max(0, 1 - Math.abs(fromMiddle(pop)) * 2.4) * 0.6;
        }, set('--pop', ''), 0.12, settled);

        card.addEventListener('pointermove', (event) => {
            if (event.pointerType === 'touch') return;
            const box = card.getBoundingClientRect();
            pointer.x = clamp((event.clientX - box.left) / box.width - 0.5, 0.5);
            pointer.y = clamp((event.clientY - box.top) / box.height - 0.5, 0.5);
            pointer.over = true;
            card.style.setProperty('--mx', `${(pointer.x + 0.5) * 100}%`);
            card.style.setProperty('--my', `${(pointer.y + 0.5) * 100}%`);
            wake();
        });
        card.addEventListener('pointerleave', () => { pointer.over = false; wake(); });
        // the whole card opens the project; its own links keep working as normal
        card.addEventListener('click', (event) => {
            if (event.target.closest('a') || window.getSelection().toString()) return;
            card.querySelector('.project-buttons a').click();
        });
        card.addEventListener('focusin', () => { pointer.focus = card.querySelector(':focus-visible') !== null; wake(); });
        card.addEventListener('focusout', () => { pointer.focus = false; wake(); });
    });

    // Strands that carry the network from the portrait down into My Stack
    const flow = document.querySelector('.flow');
    const opening = document.querySelector('.opening');
    const portrait = document.querySelector('.firstPage-picture-container');
    const aboutHeading = document.querySelector('.aboutPage-heading');
    const strands = Array.from({ length: 5 }, (_, i) => ({ i, value: 0, points: [], done: false }));

    function boxIn(el) {
        let x = 0;
        for (let node = el; node && node !== opening; node = node.offsetParent) x += node.offsetLeft;
        return { x, y: pageTop(el) - pageTop(opening), w: el.offsetWidth, h: el.offsetHeight };
    }

    function buildFlow() {
        const from = boxIn(portrait);
        const heading = boxIn(aboutHeading);
        const title = boxIn(stackTitle);
        const column = boxIn(document.querySelector('.aboutMe-info'));
        const sideBySide = boxIn(stack).x > column.x + 40;
        const text = document.createRange();
        text.selectNodeContents(aboutHeading);
        const clear = heading.x + heading.w / 2 + text.getBoundingClientRect().width / 2 + 44;
        const endX = title.x + title.w / 2;
        flow.innerHTML = strands.map(({ i }) => {
            const spread = i - 2;
            const x0 = from.x + from.w / 2 + spread * from.w * 0.13;
            const y0 = from.y + from.h - 70;
            const end = endX + spread * (sideBySide ? 11 : 7);
            let d;
            if (sideBySide) {
                // past the right of the heading, then into the top of the pill
                const x1 = clear + i * 24, y1 = heading.y + heading.h / 2;
                d = `M${x0} ${y0}C${x0} ${y0 + 130} ${x1} ${y1 - 130} ${x1} ${y1}S${end} ${title.y - 110} ${end} ${title.y}`;
            } else {
                // single column: down the empty margin beside the text
                const margin = (window.innerWidth <= 800 ? Math.min(column.x, 20) : column.x) - 4;
                const x1 = margin - (i + 1) * Math.min(margin / 6, 9);
                const y1 = heading.y - 24, y2 = title.y - 44;
                // phones: leave from the side of the portrait, so the numbers below it stay clear
                const side = from.x + 24, middle = from.y + from.h * 0.42 + i * 8;
                const start = window.innerWidth <= 800
                    ? `M${side} ${middle}C${side - 40} ${middle + 20} ${x1} ${middle + 20} ${x1} ${middle + 110}`
                    : `M${x0} ${y0}C${x0} ${y0 + 110} ${x1} ${y1 - 110} ${x1} ${y1}`;
                d = `${start}V${y2}C${x1} ${title.y - 8} ${end} ${title.y - 40} ${end} ${title.y}`;
            }
            const width = [1.2, 1.8, 2.4, 1.8, 1.2][i], shade = [0.4, 0.6, 0.85, 0.6, 0.4][i];
            return `<g><path class="strand" pathLength="1" stroke-width="${width}" stroke-opacity="${shade}" d="${d}"/>`
                + `<path class="signal" pathLength="1" style="animation-delay:${(i * 1.3) % 3.6}s" d="${d}"/>`
                + `<circle class="halo" r="${5 + width * 3}"/><circle class="bead" r="${1.6 + width}"/></g>`;
        }).join('');
        strands.forEach((strand, i) => {
            const group = flow.children[i];
            strand.path = group.querySelector('.strand');
            strand.bead = group.querySelector('.bead');
            strand.halo = group.querySelector('.halo');
            // look-up table from page height to position along the strand
            const length = strand.path.getTotalLength();
            strand.points = Array.from({ length: 121 }, (_, n) => {
                const p = strand.path.getPointAtLength((n / 120) * length);
                return { x: p.x, y: p.y };
            });
            drawStrand(strand, strand.value);
        });
    }

    function drawStrand(strand, y) {
        const { points } = strand;
        if (!points.length) return;
        let n = points.findIndex((p) => p.y >= y);
        if (n === -1) n = points.length - 1;
        const a = points[Math.max(n - 1, 0)], b = points[n];
        const part = b.y > a.y ? Math.min(Math.max((y - a.y) / (b.y - a.y), 0), 1) : 0;
        const along = Math.max(n - 1 + part, 0) / (points.length - 1);
        strand.done = along > 0.995;
        strand.path.style.strokeDashoffset = 1 - along;
        const show = along > 0.01 && !strand.done;
        [[strand.bead, 1], [strand.halo, 0.28]].forEach(([dot, opacity]) => {
            dot.style.opacity = show ? opacity : 0;
            dot.setAttribute('cx', a.x + (b.x - a.x) * part);
            dot.setAttribute('cy', a.y + (b.y - a.y) * part);
        });
        const connected = strands.every((item) => item.done);
        flow.classList.toggle('is-connected', connected);
        stackTitle.classList.toggle('is-connected', connected);
        if (connected) stackLinks.classList.add('is-drawn');
    }

    // each tip chases the reader at its own speed, which spreads them out in depth
    strands.forEach((strand) => {
        const lead = [0.02, 0.06, 0.1, 0.05, 0][strand.i];
        animate(portrait, () => {
            const screens = window.scrollY / window.innerHeight;
            return window.scrollY + window.innerHeight * (0.6 + lead + 0.14 * Math.min(screens, 1));
        }, (v) => { strand.value = v; drawStrand(strand, v); }, [0.09, 0.13, 0.2, 0.11, 0.07][strand.i]);
    });
    new IntersectionObserver(([entry]) => flow.classList.toggle('is-near', entry.isIntersecting)).observe(opening);

    function finishFlow() {
        strands.forEach((strand) => { strand.value = Infinity; drawStrand(strand, Infinity); });
    }

    let lastFrame = 0;
    function step(now) {
        frame = 0;
        // same feel on 60Hz and 120Hz screens
        const frames = Math.min((now - lastFrame) / 16.7, 3);
        lastFrame = now;
        let moving = false;
        animated.forEach((item) => {
            if (!item.ready()) return;
            const gap = item.target() - item.value;
            if (Math.abs(gap) < 0.004) return;
            item.value += gap * (1 - Math.pow(1 - item.speed, frames));
            item.apply(item.value);
            moving = true;
        });
        if (moving) frame = requestAnimationFrame(step);
    }

    function wake() {
        if (frame || reduceMotion.matches) return;
        lastFrame = performance.now() - 16.7;
        frame = requestAnimationFrame(step);
    }

    function measure() {
        animated.forEach((item) => { item.middle = pageTop(item.el) + item.el.offsetHeight / 2; });
        buildFlow();
        if (reduceMotion.matches) finishFlow();
        wake();
    }

    measure();
    new ResizeObserver(measure).observe(document.body);
    window.addEventListener('scroll', wake, { passive: true });
    document.addEventListener('cardsettled', wake);
    reduceMotion.addEventListener('change', () => {
        cancelAnimationFrame(frame);
        frame = 0;
        animated.forEach((item) => { item.value = 0; item.apply(0); });
        if (reduceMotion.matches) finishFlow();
        wake();
    });
}
// My Stack: wire every group back to the title .......................................
const stack = document.querySelector('.myStack');
const stackLinks = stack.querySelector('.stack-links');
const stackTitle = stack.querySelector('.myStack-title');
const stackGroups = [...stack.querySelectorAll('.allTechnologies > div')];

// position inside .myStack, ignoring reveal transforms
function offsetIn(el) {
    let x = 0, y = 0;
    for (let node = el; node && node !== stack; node = node.offsetParent) {
        x += node.offsetLeft;
        y += node.offsetTop;
    }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

function drawStackLinks() {
    const title = offsetIn(stackTitle);
    const boxes = stackGroups.map((group) => offsetIn(group.querySelector('.technology-grouping') || group));
    const twoColumns = boxes[1].x > boxes[0].x;
    const trunk = twoColumns ? title.x + title.w / 2 : boxes[0].x - 18;
    const r = 10;
    const paths = boxes.map((box, i) => {
        const y = box.y + box.h / 2;
        const toRight = box.x > trunk;
        const end = toRight ? box.x : box.x + box.w;
        const turn = toRight ? r : -r;
        const start = twoColumns
            ? `M${trunk} ${title.y + title.h}`
            : `M${title.x} ${title.y + title.h / 2}H${trunk + r}Q${trunk} ${title.y + title.h / 2} ${trunk} ${title.y + title.h / 2 + r}`;
        const delay = `transition-delay:${(i * 0.07).toFixed(2)}s,0s,0s`;
        return `<path pathLength="1" style="${delay}" d="${start}V${y - r}Q${trunk} ${y} ${trunk + turn} ${y}H${end}"/><circle cx="${end}" cy="${y}" r="3.5"/>`;
    });
    stackLinks.innerHTML = paths.join('');
}

drawStackLinks();
new ResizeObserver(drawStackLinks).observe(stack);
stackGroups.forEach((group, i) => {
    const light = (on) => {
        const path = stackLinks.querySelectorAll('path')[i];
        path.classList.toggle('is-lit', on);
        group.classList.toggle('is-lit', on);
    };
    group.addEventListener('pointerenter', () => light(true));
    group.addEventListener('pointerleave', () => light(false));
});

// Hero: a neural network that assembles around the portrait ..........................
function startNeuralHero() {
    const hero = document.getElementById('firstPage');
    const canvas = document.getElementById('neural-canvas');
    const photo = hero.querySelector('.firstPage-picture-container');
    const ctx = canvas.getContext('2d');
    const FORM_TIME = 1.9;
    const REACH = 190;
    const pointer = { x: 0, y: 0, on: 0, target: 0 };
    const note = hero.querySelector('.neural-note');
    // shuffled, but the first message is always the first line of the list
    const facts = [...document.querySelectorAll('#neural-facts li')].map((item) => item.textContent);
    const deck = facts.slice(1).sort(() => Math.random() - 0.5);
    deck.unshift(facts[0]);
    let dealt = 0, active = null, touched = false, noteTimer = 0;
    const ping = { node: null, t: 0 };
    let width, height, small, nodes, edges, outgoing, pulses;
    let elapsed = 0, last = 0, frame = 0, visible = true;

    const ease = (t) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
    const random = (a, b) => a + Math.random() * (b - a);

    function build() {
        width = hero.clientWidth;
        height = hero.clientHeight;
        small = width <= 800;
        const dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // layout boxes, so the entrance animation does not skew the numbers
        let top = 0;
        for (let n = photo; n && n !== hero; n = n.offsetParent) top += n.offsetTop;
        const midY = top + photo.offsetHeight / 2;
        const half = photo.offsetWidth / 2 / width;
        // layers fan open towards the portrait on both sides; the side text columns stay clear
        const layers = small
            ? [[0.03, 4, 0.5], [0.5 - half - 0.075, 6, 0.9], [0.5 + half + 0.075, 6, 0.9], [0.97, 4, 0.5]]
            : [[0.205, 5, 0.6], [0.275, 7, 0.86], [0.5 - half - 0.035, 9, 1.04],
               [0.5 + half + 0.035, 9, 1.04], [0.725, 7, 0.86], [0.795, 5, 0.6]];

        nodes = [];
        const byLayer = layers.map(([x, count, spread], layer) => Array.from({ length: count }, (_, i) => {
            const v = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
            const side = x < 0.5 ? -1 : 1;
            // inner layers bow around the pill shape
            const bow = (layer === (layers.length / 2 - 1) || layer === layers.length / 2) ? v * v * half * width * 0.55 : 0;
            const node = {
                tx: x * width - side * bow + random(-7, 7),
                ty: midY + v * photo.offsetHeight * 0.5 * spread + random(-6, 6),
                // the network grows out from behind the portrait, so it never crosses the text
                sx: width / 2 + side * random(0, 0.5) * half * width,
                sy: midY + random(-0.3, 0.3) * photo.offsetHeight,
                delay: random(0.2, 0.6) + (side < 0 ? layers.length / 2 - 1 - layer : layer - layers.length / 2) * 0.12,
                size: small ? random(1.6, 2.8) : random(2.2, 4.4), phase: random(0, 6.28), dx: 0, dy: 0, glow: 0, x: 0, y: 0, p: 0, layer
            };
            nodes.push(node);
            return node;
        }));

        edges = [];
        outgoing = new Map();
        byLayer.slice(0, -1).forEach((from, l) => {
            const crossing = l === layers.length / 2 - 1;
            from.forEach((a) => {
                [...byLayer[l + 1]]
                    .sort((m, n) => Math.abs(m.ty - a.ty) - Math.abs(n.ty - a.ty))
                    .slice(0, crossing ? 2 : 3)
                    .forEach((b) => {
                        const edge = { a, b, alpha: random(0.26, 0.58) };
                        edges.push(edge);
                        outgoing.set(a, [...(outgoing.get(a) || []), edge]);
                    });
            });
        });
        const inputs = byLayer[0];
        pulses = Array.from({ length: small ? 5 : 16 }, () => ({ inputs, wait: random(0, 2.4), t: 0, edge: null }));
    }

    // smooth S-curve between two nodes
    const curvePoint = (a, b, t) => {
        const mx = (a.x + b.x) / 2, u = 1 - t;
        return [u * u * u * a.x + 3 * u * u * t * mx + 3 * u * t * t * mx + t * t * t * b.x,
                u * u * u * a.y + 3 * u * u * t * a.y + 3 * u * t * t * b.y + t * t * t * b.y];
    };

    // Messages: each dot keeps its own, and none repeats until all have been seen
    function openNote(node) {
        if (node === active) return;
        active = node;
        clearTimeout(noteTimer);
        if (!node.fact) node.fact = deck[dealt++ % deck.length];
        note.textContent = node.fact;
        placeNote();
        note.classList.add('is-open');
    }

    function closeNote() {
        active = null;
        clearTimeout(noteTimer);
        note.classList.remove('is-open');
        hero.classList.remove('has-dot');
    }

    function placeNote() {
        if (!active) return;
        const w = note.offsetWidth, h = note.offsetHeight;
        const area = hero.getBoundingClientRect(), frameBox = photo.getBoundingClientRect();
        const left = frameBox.left - area.left, right = frameBox.right - area.left;
        const shift = canvas.getBoundingClientRect().top - area.top;
        let x = active.x - w / 2, y = active.y + shift - h - 18, below = false;
        if (small) {
            // phones: sit low on the portrait, clear of the face and the numbers
            x = width / 2 - w / 2;
            y = frameBox.bottom - area.top - h - 14;
        } else {
            // stay between the text column and the portrait
            const column = hero.querySelector('.firstPageSideContent').offsetWidth + (width - photo.parentElement.offsetWidth) / 2 + 14;
            if (active.tx < width / 2) x = Math.max(Math.min(x, left - w - 10), column);
            else x = Math.min(Math.max(x, right + 10), width - column - w);
            const roleBottom = hero.querySelector('.occupation').getBoundingClientRect().bottom - area.top;
            below = y < roleBottom + 10;
            if (below) y = active.y + shift + 18;
        }
        note.classList.toggle('is-below', below);
        note.classList.toggle('is-docked', small);
        note.style.setProperty('--tail', `${Math.min(Math.max(active.x - x, 18), w - 18)}px`);
        note.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }

    function dotAt(x, y, reach) {
        let best = null, distance = reach;
        nodes.forEach((n) => {
            const d = Math.hypot(n.x - x, n.y - y);
            // dots hidden behind the portrait do not count
            if (d < distance && n.p > 0.9) { best = n; distance = d; }
        });
        return best;
    }

    function draw(dt) {
        ctx.clearRect(0, 0, width, height);
        pointer.on += (pointer.target - pointer.on) * Math.min(dt * 5, 1);

        nodes.forEach((n) => {
            n.p = ease((elapsed - n.delay) / FORM_TIME);
            const x = n.sx + (n.tx - n.sx) * n.p + Math.cos(elapsed * 0.5 + n.phase) * 4;
            const y = n.sy + (n.ty - n.sy) * n.p + Math.sin(elapsed * 0.6 + n.phase) * 6;
            const px = pointer.x - x, py = pointer.y - y;
            const near = Math.max(0, 1 - Math.hypot(px, py) / REACH) * pointer.on;
            const follow = Math.min(dt * 6, 1);
            n.dx += (px * near * 0.22 - n.dx) * follow;
            n.dy += (py * near * 0.22 - n.dy) * follow;
            n.glow += (near - n.glow) * follow;
            n.x = x + n.dx;
            n.y = y + n.dy;
        });

        ctx.lineWidth = small ? 1 : 1.35;
        edges.forEach(({ a, b, alpha }) => {
            const formed = Math.max(0, Math.min(a.p, b.p) - 0.55) / 0.45;
            if (!formed) return;
            const mx = (a.x + b.x) / 2;
            ctx.strokeStyle = `rgba(91,173,204,${(alpha + (a.glow + b.glow) * 0.3) * formed})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.bezierCurveTo(mx, a.y, mx, b.y, b.x, b.y);
            ctx.stroke();
        });

        pulses.forEach((pulse) => {
            if (elapsed < FORM_TIME) return;
            if (!pulse.edge) {
                pulse.wait -= dt;
                if (pulse.wait > 0) return;
                const options = outgoing.get(pulse.inputs[Math.floor(Math.random() * pulse.inputs.length)]);
                pulse.edge = options[Math.floor(Math.random() * options.length)];
                pulse.t = 0;
            }
            pulse.t += dt / 0.85;
            for (let i = 0; i < 9; i++) {
                const t = pulse.t - i * 0.028;
                if (t < 0 || t > 1) continue;
                const [x, y] = curvePoint(pulse.edge.a, pulse.edge.b, t);
                ctx.fillStyle = `rgba(214,240,250,${0.95 * (1 - i / 9)})`;
                ctx.beginPath();
                ctx.arc(x, y, (small ? 2.1 : 2.9) - i * 0.2, 0, 6.29);
                ctx.fill();
            }
            if (pulse.t >= 1) {
                pulse.edge.b.glow = 1;
                const options = outgoing.get(pulse.edge.b);
                pulse.edge = options ? options[Math.floor(Math.random() * options.length)] : null;
                pulse.t = 0;
                if (!options) pulse.wait = random(0.3, 2);
            }
        });

        // a soft ring pops from a random dot now and then, as a hint to explore
        ping.t += dt / 1.5;
        if (ping.t >= 1 && elapsed > FORM_TIME + 1) {
            ping.t = 0;
            ping.node = nodes[Math.floor(Math.random() * nodes.length)];
        }
        const rings = ping.node && dt < 1 ? [[ping.node, ping.t]] : [];
        if (active) rings.push([active, 0.45]);
        rings.forEach(([n, t]) => {
            ctx.strokeStyle = `rgba(150,215,238,${0.75 * (1 - t)})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(n.x, n.y, 5 + t * 20, 0, 6.29);
            ctx.stroke();
        });

        nodes.forEach((n) => {
            const alpha = 0.25 + 0.65 * n.p;
            ctx.fillStyle = `rgba(91,173,204,${0.1 + n.glow * 0.25})`;
            ctx.beginPath();
            ctx.arc(n.x, n.y, n.size * 3.2 + n.glow * 5, 0, 6.29);
            ctx.fill();
            ctx.fillStyle = `rgba(190,226,240,${alpha})`;
            ctx.beginPath();
            ctx.arc(n.x, n.y, n.size + n.glow * 1.2, 0, 6.29);
            ctx.fill();
        });
        placeNote();
    }

    function tick(now) {
        frame = 0;
        const step = now - last;
        // phones run at about 30fps
        if (!small || step > 30) {
            const dt = Math.min(step / 1000, 0.05);
            last = now;
            elapsed += dt;
            draw(dt);
        }
        run();
    }

    function run() {
        if (!frame && visible && !document.hidden && !reduceMotion.matches) frame = requestAnimationFrame(tick);
    }

    // finished network, no movement
    function still() {
        cancelAnimationFrame(frame);
        frame = 0;
        elapsed = 60;
        pointer.target = pointer.on = 0;
        pulses = [];
        draw(1);
    }

    function restart() {
        closeNote();
        ping.node = null;
        build();
        if (reduceMotion.matches) still();
        else {
            draw(0);
            run();
        }
    }

    restart();
    new ResizeObserver(() => {
        // ignore the small height changes from a phone's address bar
        if (hero.clientWidth !== width || Math.abs(hero.clientHeight - height) > 4) restart();
    }).observe(hero);
    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        last = performance.now();
        run();
    }).observe(hero);
    document.addEventListener('visibilitychange', () => {
        last = performance.now();
        run();
    });
    reduceMotion.addEventListener('change', restart);
    const local = (event) => {
        const box = canvas.getBoundingClientRect();
        return [event.clientX - box.left, event.clientY - box.top];
    };

    // hover (mouse) or tap (touch) a dot
    hero.addEventListener('pointermove', (event) => {
        if (event.pointerType === 'touch') return;
        [pointer.x, pointer.y] = local(event);
        pointer.target = 1;
        const dot = event.target.closest('a') ? null : dotAt(pointer.x, pointer.y, active ? 34 : 24);
        if (dot) {
            touched = true;
            openNote(dot);
            hero.classList.add('has-dot');
        } else if (touched && document.activeElement !== canvas) closeNote();
    });
    hero.addEventListener('pointerleave', (event) => {
        pointer.target = 0;
        if (event.pointerType !== 'touch') closeNote();
    });
    hero.addEventListener('click', (event) => {
        if (!small || event.target.closest('a')) return;
        const dot = dotAt(...local(event), 40);
        touched = true;
        closeNote();
        if (dot) {
            openNote(dot);
            if (reduceMotion.matches) still();
            noteTimer = setTimeout(closeNote, 5000);
        }
    });

    // keyboard: focus the network, then step through its dots
    let keyIndex = -1;
    canvas.addEventListener('keydown', (event) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (event.key === 'Escape') closeNote();
        if (!step) return;
        event.preventDefault();
        touched = true;
        keyIndex = (keyIndex + step + nodes.length) % nodes.length;
        openNote(nodes[keyIndex]);
        if (reduceMotion.matches) still();
    });
    canvas.addEventListener('blur', closeNote);
    window.addEventListener('scroll', () => {
        if (active && window.scrollY > window.innerHeight * 0.35) closeNote();
    }, { passive: true });

    // one dot introduces itself, so visitors learn that the others can talk too
    if (!reduceMotion.matches) {
        setTimeout(() => {
            if (touched || active || window.scrollY > 80) return;
            openNote(nodes[Math.floor(nodes.length * 0.74)]);
            noteTimer = setTimeout(() => { if (!touched) closeNote(); }, 4200);
        }, 3200);
    }
}
if (introPlaying) document.addEventListener('siteopen', startNeuralHero, { once: true });
else startNeuralHero();
startDepth();

// Testimonial section slide (waits for the section to be added back to the page) .....
const testimonials = document.querySelectorAll('.testimonial');
if (testimonials.length > 1) {
    let currentIndex = 0;
    setInterval(() => {
        testimonials[currentIndex].classList.remove('active');
        currentIndex = (currentIndex + 1) % testimonials.length;
        testimonials[currentIndex].classList.add('active');
    }, 8000);
}
