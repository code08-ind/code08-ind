// Builds profile/top-langs-{dark,light}.svg from ALL public, non-fork repos of the owner.
// (Hosted top-langs cards only read the first 100 repos, which hides newer work.)
// Usage: GITHUB_TOKEN=... OWNER=code08-ind node scripts/top-langs.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

const OWNER = process.env.OWNER;
const TOKEN = process.env.GITHUB_TOKEN;
const HIDE = new Set((process.env.HIDE || 'HTML,CSS,SCSS').split(',').map((s) => s.trim().toLowerCase()));
const COUNT = Number(process.env.LANGS_COUNT || 8);

const COLORS = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Dart: '#00B4AB', 'C++': '#f34b7d', C: '#555555',
  Java: '#b07219', Python: '#3572A5', EJS: '#a91e50', Swift: '#F05138', Kotlin: '#A97BFF',
  Shell: '#89e051', Go: '#00ADD8', Rust: '#dea584', Vue: '#41b883', 'Jupyter Notebook': '#DA5B0B',
  Handlebars: '#f7931e', PHP: '#4F5D95', Ruby: '#701516', 'C#': '#178600', Svelte: '#ff3e00',
};

async function gh(path) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
  });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.json();
}

async function collect() {
  const repos = [];
  for (let page = 1; ; page++) {
    const batch = await gh(`/users/${OWNER}/repos?type=owner&per_page=100&page=${page}`);
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  const totals = {};
  const own = repos.filter((r) => !r.fork && !r.private);
  for (const r of own) {
    const langs = await gh(`/repos/${OWNER}/${r.name}/languages`);
    for (const [lang, bytes] of Object.entries(langs)) {
      if (HIDE.has(lang.toLowerCase())) continue;
      totals[lang] = (totals[lang] || 0) + bytes;
    }
  }
  console.log(`Counted ${own.length} repos (of ${repos.length})`);
  return totals;
}

export function render(totals, theme) {
  const t = theme === 'dark'
    ? { bg: '#1a1b27', title: '#70a5fd', text: '#38bdae', track: '#2a2b3d' }
    : { bg: '#fffefe', title: '#2f80ed', text: '#434d58', track: '#e4e2e2' };
  const sum = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
  const top = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, COUNT);
  const topSum = top.reduce((a, [, b]) => a + b, 0) || 1;
  const W = 350, barW = 300;
  let x = 0;
  const bar = top.map(([lang, b]) => {
    const w = (b / topSum) * barW;
    const seg = `<rect x="${x.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="8" fill="${COLORS[lang] || '#858585'}"/>`;
    x += w;
    return seg;
  }).join('');
  const rows = Math.ceil(top.length / 2);
  const items = top.map(([lang, b], i) => {
    const col = i < rows ? 0 : 1, row = i < rows ? i : i - rows;
    const pct = ((b / sum) * 100).toFixed(2);
    const esc = lang.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return `<g transform="translate(${col * 150},${row * 25})"><circle cx="5" cy="6" r="5" fill="${COLORS[lang] || '#858585'}"/>` +
      `<text x="15" y="10" class="lang">${esc} ${pct}%</text></g>`;
  }).join('');
  const H = 90 + rows * 25;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t">
<title id="t">Most Used Languages</title>
<style>.header{font:600 18px 'Segoe UI',Ubuntu,Sans-Serif;fill:${t.title}}.lang{font:400 11px 'Segoe UI',Ubuntu,Sans-Serif;fill:${t.text}}</style>
<rect x="0.5" y="0.5" rx="4.5" width="${W - 1}" height="${H - 1}" fill="${t.bg}"/>
<text x="25" y="35" class="header">Most Used Languages</text>
<svg x="25" y="55" width="${barW}" height="8"><mask id="m"><rect width="${barW}" height="8" rx="5" fill="#fff"/></mask><g mask="url(#m)"><rect width="${barW}" height="8" fill="${t.track}"/>${bar}</g></svg>
<g transform="translate(25,80)">${items}</g>
</svg>`;
}

if (process.argv[1] && process.argv[1].endsWith('top-langs.mjs') && !process.env.RENDER_ONLY) {
  const totals = await collect();
  mkdirSync('profile', { recursive: true });
  for (const theme of ['dark', 'light']) writeFileSync(`profile/top-langs-${theme}.svg`, render(totals, theme));
  console.log(Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, COUNT));
}
