// Builds the static pages from src/*.html and src/i18n/<lang>.json.
//   en  -> index.html, privacy/, news/, news/<id>/, press/
//   xx  -> the same under xx/
// News, articles and upcoming events all come from src/news.json.
// Run: node scripts/build.mjs
// Pages marked as a draft are skipped. Add --drafts to preview them in drafts/, which is never published.
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const config = JSON.parse(await readFile('site.config.json', 'utf8'));
const news = JSON.parse(await readFile('src/news.json', 'utf8')).items.sort((a, b) => b.date.localeCompare(a.date));
const videos = JSON.parse(await readFile('src/media.json', 'utf8')).videos.filter((v) => v.published);
const { draft: foundersDraft, founders } = JSON.parse(await readFile('src/founders.json', 'utf8'));
const withDrafts = process.argv.includes('--drafts');
const articleTemplate = await readFile('src/article.html', 'utf8');
const PAGES = [
  { template: await readFile('src/page.html', 'utf8'), slug: '', title: 'meta.title', description: 'meta.description' },
  { template: await readFile('src/privacy.html', 'utf8'), slug: 'privacy/', title: 'privacy.title', description: 'privacy.metaDesc' },
  { template: await readFile('src/news.html', 'utf8'), slug: 'news/', title: 'news.title', description: 'news.metaDesc' },
  { template: await readFile('src/press.html', 'utf8'), slug: 'press/', title: 'press.title', description: 'press.metaDesc', videos: true },
  { template: await readFile('src/concept.html', 'utf8'), slug: 'concept/', title: 'cp.title', description: 'cp.metaDesc' },
  { template: await readFile('src/founder.html', 'utf8'), slug: 'founder/', title: 'fd.title', description: 'fd.metaDesc', profile: true, videos: true },
  { template: await readFile('src/founders.html', 'utf8'), slug: 'news/albanian-founders-to-watch/', title: 'fw.title', description: 'fw.metaDesc', collection: true, langs: ['en'], draft: foundersDraft, noindex: founders.length < 3 },
  ...news.filter((n) => n.article).map((item) => ({ template: articleTemplate, slug: `news/${item.id}/`, item })),
];
const LANGS = config.languages;
const LABELS = { en: 'EN', sq: 'SQ', da: 'DA', fi: 'FI', es: 'ES' };
const NAMES = { en: 'English', sq: 'Shqip', da: 'Dansk', fi: 'Suomi', es: 'Español' };

const dicts = {};
for (const lang of LANGS) dicts[lang] = JSON.parse(await readFile(`src/i18n/${lang}.json`, 'utf8'));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// A short fingerprint of a file, added to its address (site.css?v=...), so browsers never mix a new page with old styles or scripts.
const fingerprint = async (file) => createHash('sha256').update(await readFile(file)).digest('hex').slice(0, 8);
const assetVersion = { css: await fingerprint('assets/css/site.css'), js: await fingerprint('assets/js/site.js') };
const pathOf = (lang) => (lang === 'en' ? '' : `${lang}/`);
// A translation stays out of search engines until a native speaker has reviewed it.
const indexable = (lang) => (dicts[lang]._meta?.status ?? 'source') !== 'needs native review';
const urlOf = (lang, slug = '') => `${config.baseUrl}/${pathOf(lang)}${slug}`;

// Structured data (schema.org JSON-LD): who the company is and who founded it, the same on every page,
// so search engines and AI assistants connect workguardai.com, WorkGuardAI Ab and Endrit Kola.
const ORG_ID = `${config.baseUrl}/#organization`;
const PERSON_ID = `${config.baseUrl}/founder/#endrit-kola`;
const WEBSITE_ID = `${config.baseUrl}/#website`;
const schemaGraph = [
  {
    "@type": "Organization", "@id": ORG_ID, name: "WorkGuardAI", legalName: "WorkGuardAI Ab", url: `${config.baseUrl}/`,
    logo: { "@type": "ImageObject", url: `${config.baseUrl}/assets/img/apple-touch-icon.png`, width: 180, height: 180 },
    description: dicts.en["meta.description"], email: "ek@workguardai.com",
    foundingDate: "2024-07-30", foundingLocation: { "@type": "Place", name: "Finland" },
    address: { "@type": "PostalAddress", addressLocality: "Espoo", addressCountry: "FI" },
    identifier: { "@type": "PropertyValue", propertyID: "Finnish Business ID (Y-tunnus)", value: "3465002-8" },
    founder: { "@id": PERSON_ID },
    sameAs: ["https://www.linkedin.com/company/workguardai", "https://www.instagram.com/workguardai/", "https://www.crunchbase.com/organization/workguardai"],
  },
  {
    "@type": "Person", "@id": PERSON_ID, name: "Endrit Kola", givenName: "Endrit", familyName: "Kola",
    alternateName: "Endrit Cola", // misspelling used in some event and video listings
    jobTitle: "Founder & CEO", worksFor: { "@id": ORG_ID }, url: `${config.baseUrl}/founder/`,
    image: `${config.baseUrl}/assets/img/team-endrit-kola-384.webp`, description: dicts.en["fd.metaDesc"],
    birthPlace: { "@type": "Place", name: "Fushë-Arrëz, Albania", address: { "@type": "PostalAddress", addressLocality: "Fushë-Arrëz", addressCountry: "AL" } },
    nationality: [{ "@type": "Country", name: "Albania" }, { "@type": "Country", name: "Denmark" }],
    alumniOf: { "@type": "CollegeOrUniversity", name: "Aarhus University", sameAs: "https://en.wikipedia.org/wiki/Aarhus_University" },
    hasCredential: { "@type": "EducationalOccupationalCredential", credentialCategory: "degree", name: dicts.en["fd.fEduV"] },
    knowsLanguage: ["English", "Danish", "Albanian", "Spanish"],
    homeLocation: { "@type": "Place", name: "Barcelona, Spain" },
    workLocation: ["Barcelona, Spain", "Helsinki, Finland"].map((name) => ({ "@type": "Place", name })),
    knowsAbout: ["Construction technology", "Computer vision", "IoT sensors", "International business"],
    sameAs: ["https://www.linkedin.com/in/endritkola/", "https://x.com/endritkola", "https://www.crunchbase.com/person/endrit-kola-88ad"],
  },
  { "@type": "Organization", "@id": "https://infrax.live/#organization", name: "InfraX", url: "https://infrax.live", founder: { "@id": PERSON_ID } },
  { "@type": "WebSite", "@id": WEBSITE_ID, name: "WorkGuardAI", url: `${config.baseUrl}/`, publisher: { "@id": ORG_ID }, inLanguage: config.languages },
];
const jsonLd = (extra) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": [...schemaGraph, ...extra] }).replace(/</g, "\\u003c")}</script>`;

// Shared blocks, inserted with {{@name}} before the text keys are filled in.
const PARTIALS = {
  homeDevices: await readFile('src/partials/home-devices.html', 'utf8'),
  homeFlow: await readFile('src/partials/home-flow.html', 'utf8'),
};
const langsOf = (page) => page.langs ?? LANGS; // a page may exist in some languages only
const usedKeysIn = (lang) => new Set([...PAGES.filter((page) => langsOf(page).includes(lang)).map(({ template }) => template), ...Object.values(PARTIALS)].flatMap((template) => [...template.matchAll(/\{\{([^@}][^}]*)\}\}/g)].map((m) => m[1])));
const usedKeys = usedKeysIn('en');
let problems = 0;

// Every news text must exist in every language.
for (const item of news) {
  const texts = { title: item.title, text: item.text, 'link.label': item.link?.label, 'event.banner': item.event?.banner, 'event.short': item.event?.short, 'photo.alt': item.photo?.alt, 'article.body': item.article?.body };
  for (const [field, value] of Object.entries(texts)) {
    if (!value) continue;
    for (const lang of LANGS) {
      if (!value[lang]) { console.error(`news.json: "${item.id}" is missing ${field}.${lang}`); problems++; }
    }
  }
  if (item.article?.draft) console.warn(`DRAFT, not ready to publish: news/${item.id}/`);
}

// A video may only be published once its details are filled in.
for (const v of videos) {
  const empty = ['id', 'title', 'kind', 'coverTitle', 'channel', 'uploadDate'].filter((k) => !v[k]);
  for (const lang of LANGS) {
    if (!v.description?.[lang]) empty.push(`description.${lang}`);
    if (v.pressNote && !v.pressNote[lang]) empty.push(`pressNote.${lang}`);
  }
  if (empty.length) { console.error(`media.json: "${v.id}" is published but missing ${empty.join(', ')}`); problems++; }
}

// Dates: "25–26 Nov 2026", written the way each language writes it.
const formatDate = (lang, start, end, monthOnly) => {
  const locale = lang === 'en' ? 'en-GB' : lang;
  if (monthOnly) return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(start));
  const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: lang === 'sq' ? 'long' : 'short', year: 'numeric', timeZone: 'UTC' });
  return end ? format.formatRange(new Date(start), new Date(end)).replace(/\s*–\s*/, '–') : format.format(new Date(start));
};

const text = (t, key) => t[key] ?? dicts.en[key];
const dateOf = (item, lang) => formatDate(lang, item.date, item.endDate, item.monthOnly);
const articleUrl = (item, lang, base) => `${base}${pathOf(lang)}news/${item.id}/`;
const meetingUrl = (event, home) => `${home}?interest=event&event=${encodeURIComponent(event.name)}#work-form`;

// Plain links: nothing loads from these services until someone clicks.
const shareLinks = (url, title, t) => {
  const u = encodeURIComponent(url);
  const newtab = `<span class="visually-hidden">${esc(text(t, 'newtab'))}</span>`;
  return `<div class="share"><span class="mono">${esc(text(t, 'share.label'))}</span>
            <a href="https://www.linkedin.com/sharing/share-offsite/?url=${u}" rel="noopener" target="_blank">LinkedIn${newtab}</a>
            <a href="https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}" rel="noopener" target="_blank">WhatsApp${newtab}</a>
            <a href="mailto:?subject=${encodeURIComponent(title)}&amp;body=${u}">${esc(text(t, 'share.email'))}</a>
            <a href="${esc(url)}" data-copy="${esc(text(t, 'share.copied'))}">${esc(text(t, 'share.copy'))}</a>
            <button type="button" class="share-native" data-share-title="${esc(title)}" data-share-url="${esc(url)}" hidden>${esc(text(t, 'share.native'))}</button>
          </div>`;
};

// Talk videos: the player is loaded from YouTube only after a click (see site.js).
const embedUrl = (v) => `https://www.youtube-nocookie.com/embed/${v.id}?start=${v.start}`;
const watchUrl = (v) => `https://www.youtube.com/watch?v=${v.id}`;
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
// The event date if known (only the year until it is confirmed), otherwise the publish date.
const videoDate = (v, lang) => (!v.eventDate ? formatDate(lang, v.uploadDate) : v.eventDateConfirmed ? formatDate(lang, v.eventDate) : v.eventDate.slice(0, 4));
// Cover art per kind of video, all from this site: a portrait for the podcast, a drawing of connected devices for the panel.
const coverArt = {
  podcast: (base) => `<picture><source type="image/avif" srcset="${base}assets/img/cover-podcast-400.avif 400w, ${base}assets/img/cover-podcast-760.avif 760w" sizes="(min-width: 720px) 370px, 56vw"><img src="${base}assets/img/cover-podcast-400.webp" srcset="${base}assets/img/cover-podcast-400.webp 400w, ${base}assets/img/cover-podcast-760.webp 760w" sizes="(min-width: 720px) 370px, 56vw" width="760" height="760" loading="lazy" decoding="async" alt=""></picture>`,
  panel: () => `<svg viewBox="0 0 360 360" width="360" height="360"><g class="net-lines"><path d="M180 180L76 92M180 180L190 48M180 180L300 104M180 180L318 228M180 180L232 316M180 180L104 290M180 180L44 196M76 92L190 48L300 104L318 228L232 316L104 290L44 196Z"/></g><circle class="net-ring" cx="180" cy="180" r="62"/><g class="net-nodes"><circle cx="76" cy="92" r="11"/><circle cx="190" cy="48" r="8"/><circle cx="300" cy="104" r="13"/><circle cx="318" cy="228" r="8"/><circle cx="232" cy="316" r="11"/><circle cx="104" cy="290" r="8"/><circle cx="44" cy="196" r="9"/></g><path class="net-lock" d="M164 172v-12a16 16 0 0 1 32 0v12"/><rect class="net-body" x="154" y="172" width="52" height="40" rx="9"/><circle class="net-key" cx="180" cy="192" r="5"/></svg>`,
};
const videoCard = (v, lang, t, onPress, base) => `      <article class="video-card">
        <div class="video-frame">
          <div class="video-cover video-cover-${esc(v.kind)}" aria-hidden="true">
            <div class="video-art">${coverArt[v.kind](base)}</div>
            <p class="video-kind mono">${esc(text(t, `media.kind.${v.kind}`))}</p>
            <p class="video-title">${esc(v.coverTitle)}</p>
            <span class="video-wait"></span>
          </div>
          <button type="button" class="video-play" data-embed="${esc(embedUrl(v))}" data-title="${esc(v.title)} (YouTube)" aria-label="${esc(`${text(t, 'media.play')}: ${v.title}`)}">
            <span class="video-pill"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>${esc(text(t, 'media.play'))}</span>
          </button>
        </div>
        <h3 class="visually-hidden">${esc(v.title)}</h3>
        <p class="video-meta mono">${esc(videoDate(v, lang))} · ${esc(v.channel)}</p>
        <p>${esc(v.description[lang])}</p>${onPress && v.pressNote ? `
        <p class="video-note">${esc(v.pressNote[lang])}</p>` : ''}
        <p><a href="${esc(`${watchUrl(v)}&t=${v.start}s`)}" rel="noopener" target="_blank">${esc(text(t, 'media.watch').replace('{time}', clock(v.start)))}<span class="visually-hidden">: ${esc(v.title)} ${esc(text(t, 'newtab'))}</span></a></p>
      </article>`;
const videoCards = (lang, t, onPress, base) => `    <div class="video-list">\n${videos.map((v) => videoCard(v, lang, t, onPress, base)).join('\n')}\n    </div>\n    <p class="video-note">${esc(text(t, 'media.note'))}</p>`;
const videoSchema = (v, lang) => ({
  '@type': 'VideoObject', '@id': `${watchUrl(v)}#video`, name: v.title, description: v.description[lang],
  thumbnailUrl: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, uploadDate: v.uploadDate, embedUrl: embedUrl(v), contentUrl: watchUrl(v), mentions: { "@id": PERSON_ID },
});

const eventRow = (item, lang, home, t) => {
  const { event } = item;
  const url = `${urlOf(lang)}#event-${item.id}`;
  return `        <li id="event-${item.id}" data-end="${event.end}">
          <time class="mono" datetime="${event.start}">${esc(formatDate(lang, event.start, event.end))}</time>
          <div>
            <h3>${esc(event.short[lang])}</h3>
            <p>${esc(event.banner[lang])}</p>
            ${shareLinks(url, event.banner[lang], t)}
          </div>
          <a class="btn btn-outline btn-small" href="${esc(meetingUrl(event, home))}">${esc(text(t, 'ev.request'))}</a>
        </li>`;
};

const articleBody = (item, lang, t, base) => {
  const { article } = item;
  const paragraphs = article.body[lang].map((p) => `    <p>${esc(p)}</p>`).join('\n');
  const notes = article.draft ? (article.notes ?? []).map((n) => `    <p class="todo">[TODO: ${esc(n)}]</p>`).join('\n') : '';
  const source = item.link ? `    <p><a href="${esc(item.link.url)}" rel="noopener" target="_blank">${esc(item.link.label[lang])} <span aria-hidden="true">↗</span><span class="visually-hidden">${esc(text(t, 'newtab'))}</span></a></p>` : '';
  const photo = item.photo ? `    <picture><source type="image/avif" srcset="${base}assets/img/${item.photo.name}-800.avif"><img src="${base}assets/img/${item.photo.name}-800.webp" width="${item.photo.width}" height="${item.photo.height}" alt="${esc(item.photo.alt[lang])}"></picture>` : '';
  return [photo, paragraphs, notes, source].filter(Boolean).join('\n');
};

const newsItem = (item, lang, base, t) => {
  const photo = item.photo && `
          <picture>
            <source type="image/avif" srcset="${base}assets/img/${item.photo.name}-800.avif">
            <img src="${base}assets/img/${item.photo.name}-800.webp" width="${item.photo.width}" height="${item.photo.height}" loading="lazy" decoding="async" alt="${esc(item.photo.alt[lang])}">
          </picture>`;
  const link = item.link && `
          <a href="${esc(item.link.url)}" rel="noopener" target="_blank">${esc(item.link.label[lang])} <span aria-hidden="true">↗</span><span class="visually-hidden">${esc(t.newtab ?? dicts.en.newtab)}</span></a>`;
  return `        <li id="${item.id}">${photo ?? ''}
          <time class="mono" datetime="${item.date}">${esc(dateOf(item, lang))}</time>
          <h3>${item.article ? `<a href="${articleUrl(item, lang, base)}">${esc(item.title[lang])}</a>` : esc(item.title[lang])}</h3>
          <p>${esc(item.text[lang])}</p>${link ?? ''}
        </li>`;
};

// Profiles on the founders page. While the page is a draft without founders, one empty block shows the layout.
const FOUNDER_FIELDS = ['name', 'company', 'city', 'builds'];
founders.forEach((f, i) => {
  const empty = FOUNDER_FIELDS.filter((k) => !f[k]);
  if (!f.source?.label || !/^https:\/\//.test(f.source?.url ?? '')) empty.push('source');
  if (!f.curator && !/^\d{4}-\d{2}-\d{2}$/.test(f.reviewed ?? '')) empty.push('reviewed (the date Endrit reviewed it)');
  if ((f.interview ?? []).length > 3 || (f.interview ?? []).some(({ q, a }) => !q || !a)) empty.push('interview (up to 3 questions, each with an answer)');
  if (empty.length) { console.error(`founders.json: founder ${i + 1} (${f.name || 'no name'}) is missing ${empty.join(', ')}`); problems++; }
});

const todo = (label) => `<span class="todo">[${esc(label)}]</span>`;
const founderProfile = (f, t) => `    <article class="founder-profile">
      <h2>${f ? esc(f.name) : todo('Name')}</h2>
      ${f?.curator ? `<p class="reviewed">${esc(text(t, 'fw.curator'))}</p>` : `<p class="reviewed"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>${esc(text(t, 'fw.reviewedBy'))} · ${f ? `<time datetime="${esc(f.reviewed)}">${esc(formatDate('en', f.reviewed))}</time>` : todo('Date')}</p>`}
      <dl class="press-facts">
        <div><dt>${esc(text(t, 'fw.company'))}</dt><dd>${f ? esc(f.company) : todo('Company')}</dd></div>
        <div><dt>${esc(text(t, 'fw.city'))}</dt><dd>${f ? esc(f.city) : todo('City')}</dd></div>
        <div><dt>${esc(text(t, 'fw.builds'))}</dt><dd>${f ? esc(f.builds) : todo('What they build')}</dd></div>
        <div><dt>${esc(text(t, 'fw.source'))}</dt><dd>${f ? `<a href="${esc(f.source.url)}" rel="noopener" target="_blank">${esc(f.source.label)}<span class="visually-hidden"> ${esc(text(t, 'newtab'))}</span></a>` : todo('Source link')}</dd></div>
      </dl>
${(f?.interview ?? [1, 2, 3]).map((x, i) => `      <h3>${f ? esc(x.q) : todo(`Question ${i + 1}`)}</h3>
      <p>${f ? esc(x.a) : todo(`Answer ${i + 1}`)}</p>`).join('\n')}
    </article>`;
const founderProfiles = (t) => (founders.length ? founders : foundersDraft ? [null] : []).map((f) => founderProfile(f, t)).join('\n') || `    <p>${esc(text(t, 'fw.none'))}</p>`;

// Upcoming events, soonest first. The page also carries this list so the banner
// moves on by itself when an event ends, without waiting for a rebuild.
const today = new Date().toISOString().slice(0, 10);
const upcoming = news.filter((n) => n.event && n.event.end >= today).sort((a, b) => a.event.start.localeCompare(b.event.start));
const eventsFor = (lang, t, home) => upcoming.map(({ event }) => ({
  end: event.end,
  tag: formatDate(lang, event.start, event.end),
  label: event.banner[lang],
  cta: `${text(t, 'cta.meet')} ${event.short[lang]}`,
  meet: meetingUrl(event, home),
}));
for (const key of usedKeys) {
  if (!(key in dicts.en)) { console.error(`en.json is missing "${key}"`); problems++; }
}

for (const lang of LANGS) {
  const t = dicts[lang];
  const missing = [...usedKeysIn(lang)].filter((k) => !(k in t));
  if (missing.length) console.warn(`${lang}: ${missing.length} missing, using English: ${missing.join(', ')}`);

  for (const page of PAGES) {
    const { template, slug, item, profile, collection, draft, noindex, videos: hasVideos, title: titleKey, description: descriptionKey } = page;
    const pageLangs = langsOf(page);
    if (!pageLangs.includes(lang) || (draft && !withDrafts)) continue;
    const root = draft ? 'drafts/' : '';
    const depth = (root + pathOf(lang) + slug).split('/').filter(Boolean).length;
    const base = '../'.repeat(depth);
    const langnav = pageLangs.map((l) => {
      const href = base + root + pathOf(l) + slug || './';
      const current = l === lang ? ' aria-current="true"' : '';
      return `        <a href="${href}" hreflang="${l}" lang="${l}" title="${NAMES[l]}"${current}>${LABELS[l]}</a>`;
    }).join('\n');
    const alternates = [
      ...pageLangs.map((l) => `<link rel="alternate" hreflang="${l}" href="${urlOf(l, slug)}">`),
      `<link rel="alternate" hreflang="x-default" href="${urlOf('en', slug)}">`,
    ].join('\n');
    const formReady = Boolean(config.formspreeId);
    const home = base + pathOf(lang) || './';
    const events = eventsFor(lang, t, home);
    const pageTitle = item ? `${item.title[lang]} · WorkGuardAI` : text(t, titleKey);
    const pageDescription = item ? item.text[lang] : text(t, descriptionKey);
    const image = `${config.baseUrl}/assets/img/${item?.ogImage ?? 'og-default.jpg'}`;
    const og = [
      ['og:type', item ? 'article' : 'website'], ['og:site_name', 'WorkGuardAI'], ['og:title', pageTitle], ['og:description', pageDescription],
      ['og:url', urlOf(lang, slug)], ['og:image', image], ['og:image:width', '1200'], ['og:image:height', '630'],
    ].map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`);
    const twitter = [['twitter:card', 'summary_large_image'], ['twitter:title', pageTitle], ['twitter:description', pageDescription], ['twitter:image', image]]
      .map(([k, v]) => `<meta name="${k}" content="${esc(v)}">`);

    const vars = {
      lang,
      base,
      home,
      privacy: `${base}${pathOf(lang)}privacy/`,
      newsPage: `${base}${pathOf(lang)}news/`,
      newsLatest: news.slice(0, 3).map((n) => newsItem(n, lang, base, t)).join('\n'),
      newsAll: news.map((n) => newsItem(n, lang, base, t)).join('\n'),
      eventsJson: JSON.stringify(events).replace(/</g, '\\u003c'),
      eventHidden: events.length ? '' : ' hidden',
      eventTag: esc(events[0]?.tag ?? ''),
      eventLabel: esc(events[0]?.label ?? ''),
      eventCta: esc(events[0]?.cta ?? t['cta.meetNone'] ?? dicts.en['cta.meetNone']),
      canonical: urlOf(lang, slug),
      alternates,
      langnav,
      robots: config.noindex || !indexable(lang) || draft || noindex || item?.article.draft ? '<meta name="robots" content="noindex">' : '',
      pageTitle: esc(pageTitle),
      pageDescription: esc(pageDescription),
      og: [...og, ...twitter].join('\n'),
      press: `${base}${pathOf(lang)}press/`,
      conceptPage: `${base}${pathOf(lang)}concept/`,
      founderPage: `${base}${pathOf(lang)}founder/`,
      // Appears by itself once the page is published
      foundersLink: !foundersDraft && lang === 'en' ? `    <p><a class="link-arrow" href="${base}news/albanian-founders-to-watch/">${esc(text(t, 'fw.h1'))} <span aria-hidden="true">→</span></a></p>\n` : '',
      founderProfiles: collection ? founderProfiles(t) : '',
      foundersPrivacy: !foundersDraft || withDrafts ? `    <p>${esc(text(t, 'privacy.founders'))}</p>\n` : '',
      // The form does not send while the page is a draft
      foundersAction: formReady && !foundersDraft ? `https://formspree.io/f/${config.formspreeId}` : '#',
      foundersDisabled: formReady && !foundersDraft ? '' : ' disabled',
      foundersTodo: foundersDraft ? ' <span class="todo">[Preview: sending is switched off]</span>' : '',
      cssV: assetVersion.css,
      jsV: assetVersion.js,
      videoCards: videoCards(lang, t, false, base),
      videoCardsPress: videoCards(lang, t, true, base),
      jsonld: jsonLd([...(hasVideos ? videos.map((v) => videoSchema(v, lang)) : []), ...(profile ? [{ "@type": "ProfilePage", "@id": `${urlOf(lang, slug)}#webpage`, url: urlOf(lang, slug), name: pageTitle, description: pageDescription, inLanguage: lang, isPartOf: { "@id": WEBSITE_ID }, mainEntity: { "@id": PERSON_ID }, about: { "@id": PERSON_ID } }] : []), ...(collection ? [{ "@type": "CollectionPage", "@id": `${urlOf(lang, slug)}#webpage`, url: urlOf(lang, slug), name: pageTitle, description: pageDescription, inLanguage: lang, isPartOf: { "@id": WEBSITE_ID }, author: { "@id": PERSON_ID } }] : [])]),
      // The hero's second button appears once site.config.json has a deck link.
      deckButton: config.deckUrl ? `<a class="btn btn-ghost" href="${esc(config.deckUrl)}">${esc(text(t, 'home.deck'))}</a>` : '',
      eventList: upcoming.map((n) => eventRow(n, lang, home, t)).join('\n'),
      eventMeet: esc(events[0]?.meet ?? `${home}?interest=event#work-form`),
      articleTitle: item ? esc(item.title[lang]) : '',
      articleDate: item ? esc(dateOf(item, lang)) : '',
      articleIso: item?.date ?? '',
      articleBody: item ? articleBody(item, lang, t, base) : '',
      articleShare: item ? shareLinks(urlOf(lang, slug), item.title[lang], t) : '',
      articleCta: item?.event ? `<a class="btn btn-outline btn-small" href="${esc(meetingUrl(item.event, home))}">${esc(text(t, 'ev.request'))}</a>` : `<a class="link-arrow" href="${home}?interest=pilot#work-form">${esc(text(t, 'work.h2'))} <span aria-hidden="true">→</span></a>`,
      formAction: formReady ? `https://formspree.io/f/${config.formspreeId}` : '#',
      formDisabled: formReady ? '' : ' disabled',
      formTodo: formReady ? '' : ' <span class="todo">[TODO: Formspree form ID in site.config.json]</span>',
    };

    let html = template.replace(/\{\{@(\w+)\}\}/g, (tag, k) => PARTIALS[k] ?? tag)
      // Review notes stay in the source files, not on the public pages.
      .replace(/[ \t]*<!-- TODO[\s\S]*?-->\n?/g, '')
      .replace(/\{\{@(\w+)\}\}/g, (_, k) => {
        if (!(k in vars)) throw new Error(`Unknown build variable @${k}`);
        return vars[k];
      })
      .replace(/\{\{([^}]+)\}\}/g, (_, k) => esc(t[k] ?? dicts.en[k] ?? `[MISSING ${k}]`));

    const status = t._meta?.status ?? 'unknown';
    html = html.replace('<!doctype html>', `<!doctype html>\n<!-- Generated by scripts/build.mjs from src/i18n/${lang}.json (${status}). Do not edit by hand. -->`);

    const dir = root + pathOf(lang) + slug;
    if (dir) await mkdir(dir, { recursive: true });
    await writeFile(`${dir}index.html`, html);
    console.log(`wrote ${dir}index.html${status === 'needs native review' ? '  (needs native review)' : ''}`);
  }
}

// robots.txt and sitemap.xml (indexable pages only)
const sitemapUrls = config.noindex ? [] : LANGS.filter(indexable).flatMap((lang) => PAGES.filter((page) => langsOf(page).includes(lang) && !page.draft && !page.noindex && !page.item?.article.draft).map(({ slug }) => urlOf(lang, slug)));
await writeFile('robots.txt', config.noindex
  ? 'User-agent: *\nDisallow: /\n'
  : `User-agent: *\nAllow: /\n\nSitemap: ${config.baseUrl}/sitemap.xml\n`);
await writeFile('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}
</urlset>
`);
console.log(`wrote robots.txt, sitemap.xml (${sitemapUrls.length} urls)`);

if (problems) process.exit(1);
