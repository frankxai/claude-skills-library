// What each check says, which skill in this library fixes it, and where the rule
// comes from. Every `file`/`quote` pair was read from the published npm package
// on 2026-12-22; `node bench/verify-sources.mjs <node_modules>` re-checks them.

const REPO = 'https://github.com/frankxai/claude-skills-library';
export const RUBRIC_URL = `${REPO}/blob/main/packs/web-excellence/skills/site-review/SKILL.md#rules-of-thumb`;

const SKILL_PATHS = {
  'web-design-guidelines': 'packs/web-excellence/skills/web-design-guidelines',
  'core-web-vitals': 'packs/web-excellence/skills/core-web-vitals',
  'ui-ux-pro-max': 'packs/web-excellence/skills/ui-ux-pro-max',
  'review-animations': 'packs/web-excellence/skills/review-animations',
  'ui-ux-design-expert': 'free-skills/ui-ux-design-expert',
  'editorial-intelligence': 'free-skills/editorial-intelligence',
};

export const skill = (slug) => ({ slug, url: `${REPO}/tree/main/${SKILL_PATHS[slug]}` });
export const skillPath = (slug) => SKILL_PATHS[slug];

const npm = (pkg, version, file, quote, title) => ({
  title,
  url: `https://registry.npmjs.org/${pkg}/-/${pkg.split('/').pop()}-${version}.tgz`,
  package: `${pkg}@${version}`,
  file,
  quote,
});
const own = () => ({ title: 'Rule of thumb of this tool. No external source.', url: RUBRIC_URL, own: true });
export const axeSource = (version, help) => ({
  title: `axe-core rule: ${help}`,
  url: `https://registry.npmjs.org/axe-core/-/axe-core-${version}.tgz`,
  package: `axe-core@${version}`,
});

const targetSize = npm('axe-core', '4.14.1', 'axe.js', 'All touch targets must be 24px large, or leave sufficient space', 'axe-core: target size (WCAG 2.5.8)');
const imageAlt = npm('axe-core', '4.14.1', 'axe.js', 'Images must have alternative text', 'axe-core: image alternative text (WCAG 1.1.1)');
const formLabel = npm('axe-core', '4.14.1', 'axe.js', 'Form elements must have labels', 'axe-core: form labels (WCAG 4.1.2)');
const headingOrder = npm('axe-core', '4.14.1', 'axe.js', 'Heading levels should only increase by one', 'axe-core: heading order (best practice)');
const h1 = npm('axe-core', '4.14.1', 'axe.js', 'Page should contain a level-one heading', 'axe-core: level-one heading (best practice)');
const focusSource = npm('accessibility-checker-engine', '4.0.36', 'help/en-US/style_focus_visible.html', 'All focus indicators should be visible and distinguishable.', 'IBM Equal Access: focus visible (WCAG 2.4.7)');
const motionSource = npm('@webref/css', '8.8.4', 'css.json', 'prefers-reduced-motion', 'W3C webref: the prefers-reduced-motion media feature');
const linkText = npm('lighthouse', '13.9.1', 'core/audits/seo/link-text.js', 'Descriptive link text helps search engines understand your content.', 'Lighthouse: descriptive link text');
const lcp = npm('web-vitals', '6.2.3', 'src/onLCP.ts', 'LCPThresholds: MetricRatingThresholds = [2500, 4000]', 'web-vitals: LCP thresholds');
const cls = npm('web-vitals', '6.2.3', 'src/onCLS.ts', 'CLSThresholds: MetricRatingThresholds = [0.1, 0.25]', 'web-vitals: CLS thresholds');
const tbt = npm('lighthouse', '13.9.1', 'core/audits/metrics/total-blocking-time.js', 'p10: 200', 'Lighthouse: blocking time scoring point');
const weight = npm('lighthouse', '13.9.1', 'core/audits/byte-efficiency/total-byte-weight.js', 'p10: 2667 * 1024', 'Lighthouse: total page weight scoring point');
const blocking = npm('lighthouse', '13.9.1', 'core/audits/insights/render-blocking-insight.js', "id: 'render-blocking-insight'", 'Lighthouse: render-blocking requests');
const images = npm('lighthouse', '13.9.1', 'core/audits/insights/image-delivery-insight.js', "id: 'image-delivery-insight'", 'Lighthouse: image delivery');

const c = (category, title, effort, slug, source, why, fix) => ({ category, title, effort, slug, source, why, fix });

export const CHECKS = {
  overflow: c('visual', 'The page scrolls sideways', 'S', 'ui-ux-pro-max', own(),
    'Visitors have to pan left and right to read, and parts of the page sit off screen.',
    'Give the named element a fluid width (max-width: 100%), or let wide content scroll inside its own box.'),
  'clipped-text': c('visual', 'Text is cut off', 'S', 'ui-ux-pro-max', own(),
    'Part of the text cannot be read at this width.',
    'Remove the fixed height, or add a visible way to open the rest.'),
  'small-text': c('visual', 'Much of the text is small on a phone', 'S', 'ui-ux-pro-max', own(),
    'Much of the running text is under 14px, which is hard to read on a phone.',
    'Set running text to 16px or more and keep 14px for captions.'),
  'line-length': c('usability', 'Lines of text are very long', 'S', 'ui-ux-pro-max', own(),
    'Readers lose their place when a line runs far past 100 characters.',
    'Cap the text column, for example max-width: 70ch.'),
  'target-size': c('accessibility', 'Tap targets are smaller than 24px and crowded', 'S', 'web-design-guidelines', targetSize,
    'People miss or hit the neighbouring control.',
    'Make each target at least 24 by 24 CSS px, or add space around it.'),
  'img-alt': c('accessibility', 'Images have no alt attribute', 'S', 'web-design-guidelines', imageAlt,
    'Screen reader users hear the file name or nothing.',
    'Describe what the image shows. Use alt="" for decoration.'),
  'field-label': c('accessibility', 'Form fields have no label', 'S', 'web-design-guidelines', formLabel,
    'Assistive tech cannot name the field, and a placeholder disappears once typing starts.',
    'Add a visible <label for> to each field.'),
  'focus-visible': c('accessibility', 'Keyboard focus is invisible', 'S', 'web-design-guidelines', focusSource,
    'Keyboard users cannot see which control they are on.',
    'Keep the browser outline, or replace it with a :focus-visible style that changes how the control looks.'),
  'reduced-motion': c('accessibility', 'Movement continues when reduced motion is requested', 'S', 'review-animations', motionSource,
    'People who asked their system for less motion still get it.',
    'Wrap the animation in @media (prefers-reduced-motion: no-preference).'),
  'h1-missing': c('content', 'No main heading', 'S', 'editorial-intelligence', h1,
    'Visitors and screen reader users get no statement of what the page is.',
    'Add one h1 that says what you offer and for whom.'),
  'heading-order': c('usability', 'Heading levels are skipped', 'S', 'web-design-guidelines', headingOrder,
    'The outline that screen reader users navigate by has holes.',
    'Use the next level down; change size with CSS, not by picking a different tag.'),
  'generic-link': c('content', 'Link text says nothing about the destination', 'S', 'editorial-intelligence', linkText,
    'A link called "read more" or "click here" means nothing out of context.',
    'Name the destination in the link text.'),
  'dead-link': c('journey', 'Links lead to an error page', 'S', 'web-design-guidelines', own(),
    'A visitor who was interested hits a dead end.',
    'Fix the address, redirect the old one, or remove the link.'),
  'no-primary-action': c('journey', 'No clear next step on the first phone screen', 'M', 'ui-ux-design-expert', own(),
    'A visitor who is convinced has nothing obvious to press.',
    'Put one filled button with a specific verb above the fold.'),
  'competing-cta': c('journey', 'Several equal main buttons compete', 'S', 'ui-ux-design-expert', own(),
    'When every button looks most important, visitors have to work out which one to press.',
    'Keep one filled button. Make the others outlined or plain links.'),
  'form-length': c('journey', 'The form asks for a lot', 'M', 'ui-ux-design-expert', own(),
    'Every extra field is a reason to stop.',
    'Ask only for what you need to take the next step.'),
  'input-font': c('usability', 'Inputs under 16px zoom the page on iPhone', 'S', 'web-design-guidelines', own(),
    'iOS Safari zooms in when a field with small text gets focus, and the visitor has to zoom back.',
    'Set input, select and textarea font size to 16px on small screens.'),
  'broken-image': c('visual', 'Images do not load', 'S', 'web-design-guidelines', own(),
    'Visitors see a hole or a broken icon where the picture should be.',
    'Fix the file address or upload the file.'),
  'dead-control': c('journey', 'Buttons or links go nowhere', 'S', 'web-design-guidelines', own(),
    'A visitor presses it and nothing happens.',
    'Point the link at a real page, or give the button an action.'),
  // Found by using the page (tryout.mjs).
  'cut-layer': c('journey', 'A window opens that is too tall for a phone and does not scroll', 'S', 'ui-ux-pro-max', own(),
    'The button at its end cannot be reached, so the visitor cannot finish.',
    'Let the window scroll: give it a maximum height of the screen and overflow-y: auto.'),
  'broken-result': c('content', 'A choice makes the page show a broken value', 'S', 'web-design-guidelines', own(),
    'The visitor sees NaN or undefined where a price or an answer should be.',
    'Handle every value the field offers, and test each one.'),
  'dead-media': c('journey', 'A play button plays nothing', 'S', 'web-design-guidelines', own(),
    'A visitor who wants to hear or see the work gets silence.',
    'Check that the file is there and loads, and say so on the page when it does not.'),
  'form-wiped': c('journey', 'The form empties what was already filled in', 'M', 'web-design-guidelines', own(),
    'Few people type everything a second time.',
    'Keep the values when another field changes.'),
  'form-silent': c('journey', 'Sending the form does nothing and says nothing', 'M', 'web-design-guidelines', own(),
    'The visitor cannot tell whether the message went out.',
    'Send the form, then show a clear confirmation or what is missing.'),
  'mouse-only': c('accessibility', 'Some choices work only with a mouse', 'S', 'web-design-guidelines', own(),
    'People who use a keyboard or a screen reader cannot choose them.',
    'Use real buttons, links or radio fields, which can be reached with Tab.'),
  'placeholder-text': c('content', 'Placeholder text is still on the page', 'S', 'editorial-intelligence', own(),
    'Visitors read it as an unfinished or abandoned site.',
    'Replace it with real text or remove the block.'),
  'covered-control': c('usability', 'A bar covers a link or button', 'S', 'ui-ux-pro-max', own(),
    'The control cannot be pressed until the bar is closed, and scrolling does not help.',
    'Give the bars separate space, or add padding so the page can scroll past them.'),
  'tall-header': c('usability', 'The stuck header takes much of the phone screen', 'S', 'ui-ux-pro-max', own(),
    'Little room is left to read.',
    'Shrink the header once the visitor scrolls, or let it scroll away.'),
  'text-overlap': c('visual', 'Text is drawn over other text', 'S', 'ui-ux-pro-max', own(),
    'Neither line can be read.',
    'Remove the negative margin or fixed position, or let the box grow.'),
  'invisible-content': c('visual', 'Content never becomes visible', 'S', 'web-design-guidelines', own(),
    'The visitor sees an empty gap where this text should be.',
    'Show the content by default and add the reveal effect only when the script has run.'),
  'no-description': c('content', 'No meta description', 'S', 'editorial-intelligence', own(),
    'Search results and shared links show whatever text the engine picks.',
    'Add one sentence that says what you offer and for whom.'),
  'script-error': c('usability', 'A script crashed while the page loaded', 'M', 'web-design-guidelines', own(),
    'Whatever that script does (menus, forms, reveals) may not work.',
    'Open the browser console, fix the first error, then reload.'),
  'unsized-image': c('performance', 'Images without dimensions push content around', 'S', 'core-web-vitals', own(),
    'The page jumps when the picture arrives.',
    'Set width and height, or aspect-ratio, on the image.'),
  lcp: c('performance', 'The main content appears late', 'M', 'core-web-vitals', lcp,
    'Visitors wait on a mostly empty screen.',
    'Make the largest image or text block load first: smaller file, preload, no lazy loading above the fold.'),
  cls: c('performance', 'The layout jumps while loading', 'M', 'core-web-vitals', cls,
    'People lose their place or tap the wrong thing.',
    'Reserve space for images, banners and embeds before they arrive.'),
  'long-tasks': c('performance', 'The page does not react while its scripts run', 'M', 'core-web-vitals', tbt,
    'Taps and clicks are ignored while the main thread is busy.',
    'Split, defer or remove the heavy script.'),
  'page-weight': c('performance', 'The page is heavy', 'M', 'core-web-vitals', weight,
    'Large downloads are slow and cost mobile visitors data.',
    'Compress and resize images and video, and drop unused scripts.'),
  'oversized-image': c('performance', 'Images are far larger than they are shown', 'S', 'core-web-vitals', images,
    'Visitors download pixels they never see.',
    'Serve sizes close to the displayed size with srcset.'),
  'render-blocking': c('performance', 'Files hold back the first paint', 'M', 'core-web-vitals', blocking,
    'Nothing shows until these files have arrived.',
    'Inline the critical CSS and defer the rest.'),
};
