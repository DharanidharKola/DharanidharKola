
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

let sharp = null, simpleIcons = null;
try { sharp = (await import('sharp')).default; } catch {}
try { simpleIcons = await import('simple-icons'); } catch {}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await readFile(resolve(root, 'profile/config.json'), 'utf8'));
const outDir = resolve(root, 'profile/cards');
await mkdir(outDir, { recursive: true });

const themes = {
  light: {
    bg: '#FBF3EC',
    border: '#EAD3CC',
    text: '#1E0B0C',
    muted: '#7A5E5A',
    squares: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10']
  },
  dark: {
    bg: '#140A0B',
    border: '#2E1A1C',
    text: '#FBF3EC',
    muted: '#A98F8B',
    squares: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E']
  }
};

const esc = s => String(s ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&apos;');

const hash = s => createHash('sha1').update(s).digest('hex').slice(0, 7);

let github = null;
try {
  github = JSON.parse(
    await readFile(resolve(root, 'profile/data/github.json'), 'utf8')
  );
} catch {}

const sample = !github;

const counts = github?.counts ?? {
  commits: 38,
  pullRequests: 4,
  issues: 7,
  stars: 12,
  repositories: 18,
  followers: 24
};

const weeks = github?.contributions?.weeks?.flatMap(w => w.contributionDays)
  ?? Array.from({ length: 365 }, (_, i) => ({
    date: new Date(Date.now() - ((364 - i) * 86400000)).toISOString().slice(0, 10),
    contributionCount: ((i * 7 + i % 11) % 9 === 0)
      ? 3
      : ((i * 13) % 5 === 0 ? 1 : 0)
  }));

const langs = (
  github?.languages?.length
    ? github.languages
    : [
        { name: 'Python', percent: 83.12, color: '#3572A5' },
        { name: 'Jupyter Notebook', percent: 13.17, color: '#DA5B0B' },
        { name: 'HTML', percent: 2.1, color: '#E34C26' },
        { name: 'Other', percent: 1.61, color: '#64748B' }
      ]
).slice(0, 5);

const projects = config.projects.slice(0, 4);

const fontCandidates = [
  resolve(root, 'profile/JetBrainsMono-Regular.ttf'),
  '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Regular.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
];

let fontPath = '';
for (const candidate of fontCandidates) {
  try {
    await access(candidate);
    fontPath = candidate;
    break;
  } catch {}
}

const fontFamily = fontPath.includes('JetBrainsMono')
  ? 'JetBrains Mono'
  : 'DejaVu Sans Mono';

let fontData = '';

try {
  const font = await readFile(fontPath);

  try {
    const mod = await import('subset-font');
    const subset = mod.default || mod;

    const chars = [...new Set((
      config.fullName +
      config.role +
      config.location +
      config.stack.join(' ') +
      projects.map(p => p.name + p.description + p.tags.join(' ')).join(' ') +
      '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_/.:()[]{}>+%'
    ).split(''))].join('');

    const subsetted = await subset(font, chars);
    fontData = Buffer.from(subsetted).toString('base64');
  } catch {
    fontData = font.toString('base64');
  }
} catch {}

function svgStart(w, h, t, title) {
  const c = themes[t];

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><defs><linearGradient id="shine"><stop offset="0" stop-color="${c.squares[4]}" stop-opacity="0"/><stop offset=".5" stop-color="${c.squares[4]}" stop-opacity=".45"/><stop offset="1" stop-color="${c.squares[4]}" stop-opacity="0"/></linearGradient><style>
  ${fontData ? `@font-face{font-family:'${fontFamily}';src:url(data:font/ttf;base64,${fontData}) format('truetype');font-weight:100 900}` : ''}
  text{font-family:'${fontFamily}',monospace}.card{fill:${c.bg};stroke:${c.border};stroke-width:2}.primary{fill:${c.text}}.secondary{fill:${c.muted}}.sq{opacity:1;transform-box:fill-box;transform-origin:center;animation:pop 12s ease-in-out infinite;animation-delay:calc(var(--i)*18ms)}.tower{animation:drop 12s ease-in-out infinite;animation-delay:calc(var(--i)*100ms)}.sweep{animation:sweep 12s ease-in-out infinite}.reveal{animation:reveal 12s steps(1,end) infinite}@keyframes pop{0%,5%{opacity:0;transform:scale(.1)}18%,82%{opacity:1;transform:scale(1)}94%,100%{opacity:0;transform:scale(.1)}}@keyframes drop{0%,8%{opacity:0;transform:translateY(-22px)}22%,82%{opacity:1;transform:translateY(0)}94%,100%{opacity:0;transform:translateY(-22px)}}@keyframes sweep{0%,22%{transform:translateX(-200px);opacity:0}30%{opacity:.7}48%,100%{transform:translateX(1500px);opacity:0}}@keyframes reveal{0%,20%{opacity:0}28%,84%{opacity:1}94%,100%{opacity:0}}@media(prefers-reduced-motion:reduce){.sq,.tower,.sweep,.reveal{animation:none!important;opacity:1!important;transform:none!important}}
  </style></defs><rect class="card" x="1" y="1" width="${w - 2}" height="${h - 2}" rx="22"/>`;
}

function end() {
  return '</svg>';
}

function label(x, y, s, size = 15, weight = 400, cls = 'primary') {
  return `<text x="${x}" y="${y}" class="${cls}" font-size="${size}" font-weight="${weight}">${esc(s)}</text>`;
}

function rect(x, y, w, h, fill, rx = 3, cls = '') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" class="${cls}"/>`;
}

function squareGrid(x, y, cols, rows, size, gap, fn) {
  let s = '', i = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++, i++) {
      s += rect(
        x + c * (size + gap),
        y + r * (size + gap),
        size,
        size,
        fn(r, c, i),
        2,
        'sq'
      ).replace('class="sq"', `class="sq" style="--i:${i}"`);
    }
  }

  return s;
}

const glyphs = {
  D: ['11110','10001','10001','10001','10001','10001','11110'],
  H: ['10001','10001','10001','11111','10001','10001','10001'],
  A: ['01110','10001','10001','11111','10001','10001','10001'],
  R: ['11110','10001','10001','11110','10100','10010','10001'],
  N: ['10001','11001','10101','10011','10001','10001','10001'],
  I: ['11111','00100','00100','00100','00100','00100','11111'],
  K: ['10001','10010','10100','11000','10100','10010','10001'],
  O: ['01110','10001','10001','10001','10001','10001','01110'],
  L: ['10000','10000','10000','10000','10000','10000','11111'],
  ' ': ['00000','00000','00000','00000','00000','00000','00000']
};

function pixelName(name, x, y, size, c) {
  let s = '', cursor = x;

  for (const ch of name.toUpperCase()) {
    const g = glyphs[ch] || glyphs[' '];

    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === '1') {
          s += rect(
            cursor + col * size,
            y + r * size,
            size - 2,
            size - 2,
            c.squares[3],
            2,
            'sq'
          ).replace('class="sq"', `class="sq" style="--i:${r * 5 + col + cursor}"`);
        }
      }
    }

    cursor += 6 * size;
  }

  return s;
}

let avatarCells = null;

try {
  if (sharp) {
    const avatarPath = resolve(root, config.avatarFile || 'profile/avatar.jpg');
    let raw;

    try {
      raw = await readFile(avatarPath);
    } catch {
      const response = await fetch(config.avatarUrl);
      if (response.ok) raw = Buffer.from(await response.arrayBuffer());
    }

    if (raw) {
      const { data, info } = await sharp(raw)
        .resize(40, 40, { fit: 'cover', position: 'attention' })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      avatarCells = Array.from({ length: 1600 }, (_, i) => {
        const r = data[i * info.channels];
        const g = data[i * info.channels + 1];
        const b = data[i * info.channels + 2];
        const lum = (r + g + b) / 3;

        return lum < 55 ? 4 : lum < 105 ? 3 : lum < 155 ? 2 : lum < 205 ? 1 : 0;
      });
    }
  }
} catch (error) {
  console.warn(`Avatar processing skipped: ${error.message}`);
}

function cardHeader(t) {
  const c = themes[t], w = 1280, h = 420;
  let s = svgStart(w, h, t, 'Pixel-square profile header');

  const mosaic = squareGrid(54, 42, 40, 40, 7, 2, (r, col, i) =>
    avatarCells
      ? c.squares[t === 'light' ? Math.max(0, 4 - avatarCells[i]) : avatarCells[i]]
      : (() => {
          const nx = (col - 19.5) / 18;
          const ny = (r - 19.5) / 19;
          const head = (nx * nx + ny * ny < .78 && ny < .78 && ny > -.9);
          const eyes = (r >= 16 && r <= 18 && ((col >= 12 && col <= 14) || (col >= 25 && col <= 27)));
          const mouth = (r >= 27 && r <= 29 && col >= 16 && col <= 23);

          if (eyes || mouth) return c.squares[4];
          if (head) return c.squares[1 + ((r * 3 + col * 5) % 4)];

          return c.bg;
        })()
  );

  s += label(54, 390, '40 × 40 CONTRIBUTION PORTRAIT', 12, 500, 'secondary');
  s += mosaic;
  s += pixelName(config.name, 430, 80, 10, c);

  s += label(435, 200, config.role, 20, 500);
  s += label(435, 236, config.location, 17, 400, 'secondary');
  s += label(435, 270, '$ whoami', 15, 600, 'secondary');

  s += label(435, 295, 'BUILDING WITH SMALL SQUARES, SHIPPING BIG IDEAS.', 13, 600, 'secondary');

  s += squareGrid(430, 320, 74, 5, 8, 4, (r, col, i) =>
    ((i * 17 + col * 3) % 13 === 0 ? c.squares[2] : c.border)
  );

  s += `<rect class="sweep" x="420" y="50" width="130" height="270" fill="url(#shine)" opacity=".3"/>`;
  s += label(54, 30, `@${config.githubUsername}`, 13, 500, 'secondary');

  if (sample) s += label(1080, 30, 'SAMPLE DATA', 11, 600, 'secondary');

  return s + end();
}

function cardAbout(t) {
  const c = themes[t];
  let s = svgStart(1280, 280, t, 'About me commit log');

  s += label(42, 48, '$ about git log --graph', 17, 600);
  s += `<path d="M62 76 V238" stroke="${c.squares[3]}" stroke-width="3" stroke-dasharray="4 7"/>`;

  config.about.forEach((item, i) => {
    const y = 96 + i * 43;
    const h = hash(item.message + item.date);

    s += rect(54, y - 12, 16, 16, c.squares[Math.min(4, i + 1)], 3, 'sq')
      .replace('class="sq"', `class="sq" style="--i:${i * 5}"`);

    s += label(88, y, h, 14, 600, 'secondary');
    s += label(170, y, item.message + (i === 0 ? '  (HEAD -> main)' : ''), 16, 500);
    s += label(1130, y, item.date, 13, 400, 'secondary');
  });

  return s + end();
}

const iconMap = {
  'Python': 'python',
  'LangChain': 'langchain',
  'LangGraph': 'graphql',
  'CrewAI': 'crewai',
  'RAG': 'openai',
  'Groq': 'groq',
  'AWS Bedrock': 'amazonaws',
  'LLaMA': 'meta',
  'Pinecone': 'pinecone',
  'FAISS': 'facebook',
  'FastAPI': 'fastapi',
  'Streamlit': 'streamlit',
  'PostgreSQL': 'postgresql',
  'MySQL': 'mysql',
  'SurrealDB': 'surrealdb',
  'Scikit-learn': 'scikitlearn'
};

function cardStack(t) {
  const c = themes[t], cols = 8, rows = Math.ceil(config.stack.length / cols);
  let s = svgStart(1280, 160 + rows * 94, t, 'Technology stack');

  s += label(42, 45, '$ tech-stack --list', 17, 600);

  config.stack.forEach((name, i) => {
    const x = 42 + (i % cols) * 151;
    const y = 68 + Math.floor(i / cols) * 94;
    const hue = c.squares[2];

    s += rect(x, y, 137, 76, c.border, 10, 'sq')
      .replace('class="sq"', `class="sq" style="--i:${i * 3}"`);

    const key = iconMap[name];
    const logo = simpleIcons?.[`si${key?.charAt(0).toUpperCase()}${key?.slice(1)}`];

    if (logo?.path) {
      s += `<path d="${logo.path}" fill="${c.text}" transform="translate(${x + 17} ${y + 16}) scale(.9)"/>`;
    } else {
      s += rect(x + 12, y + 12, 34, 34, hue, 7);
      s += label(x + 18, y + 35, name.slice(0, 2).toUpperCase(), 12, 700);
    }

    s += label(x + 12, y + 63, name, 12, 600);
  });

  return s + end();
}

function cardStats(t) {
  const c = themes[t];
  let s = svgStart(630, 330, t, 'GitHub statistics');

  s += label(30, 42, '$ github stats --all', 16, 600);

  if (sample) s += label(480, 42, 'SAMPLE DATA', 10, 600, 'secondary');

  const items = [
    ['COMMITS', counts.commits],
    ['PULL REQUESTS', counts.pullRequests],
    ['ISSUES', counts.issues],
    ['STARS', counts.stars],
    ['REPOS', counts.repositories]
  ];

  items.forEach(([n, v], i) => {
    const x = 30 + i * 118;
    const height = 30 + Math.log10(Math.max(0, v) + 1) * 45;

    for (let k = 0; k < Math.ceil(height / 15); k++) {
      s += rect(
        x,
        248 - k * 17,
        70,
        13,
        c.squares[Math.min(4, 1 + k % 4)],
        2,
        'tower'
      ).replace('class="tower"', `class="tower" style="--i:${i * 4 + k}"`);
    }

    s += label(x, 215 - height, String(v), 18, 700);
    s += label(x, 275, n, 10, 500, 'secondary');
  });

  return s + end();
}

function cardLanguages(t) {
  const c = themes[t];
  let s = svgStart(630, 330, t, 'Programming languages');

  s += label(30, 42, '$ language --breakdown', 16, 600);

  if (sample) s += label(480, 42, 'SAMPLE DATA', 10, 600, 'secondary');

  const colors = langs.map((l, i) => ({
    n: l.name,
    p: l.percent,
    col: l.color || c.squares[Math.min(4, i + 1)]
  }));

  let grid = '';

  for (let i = 0; i < 100; i++) {
    let acc = 0, col = c.squares[0];

    for (const l of colors) {
      acc += l.p;
      if (i < Math.round(acc)) {
        col = l.col;
        break;
      }
    }

    grid += rect(
      32 + (i % 10) * 19,
      70 + Math.floor(i / 10) * 19,
      14,
      14,
      col,
      2,
      'sq'
    ).replace('class="sq"', `class="sq" style="--i:${i}"`);
  }

  s += grid;

  colors.forEach((l, i) => {
    const x = 270 + (i % 2) * 170;
    const y = 95 + Math.floor(i / 2) * 48;

    s += rect(x, y - 10, 10, 10, l.col, 2);
    s += label(x + 18, y, l.n, 12, 500);
    s += label(x + 18, y + 16, `${l.p.toFixed(1)}%`, 10, 400, 'secondary');
  });

  return s + end();
}

function cardStreak(t) {
  const c = themes[t];
  let s = svgStart(1280, 310, t, 'Contribution calendar and streak');

  s += label(35, 42, '$ git contributions --year', 16, 600);

  const days = weeks.slice(-364);
  const cell = 12, gap = 4;

  days.forEach((d, i) => {
    const x = 35 + Math.floor(i / 7) * (cell + gap);
    const y = 72 + (i % 7) * (cell + gap);
    const n = d.contributionCount || 0;
    const idx = n === 0 ? 0 : Math.min(4, Math.ceil(Math.log2(n + 1)));

    s += rect(x, y, cell, cell, c.squares[idx], 2, 'sq')
      .replace('class="sq"', `class="sq" style="--i:${i}"`);
  });

  const total = github?.contributions?.totalContributions
    ?? days.reduce((a, d) => a + (d.contributionCount || 0), 0);

  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));

  let best = 0, bestEnd = '', run = 0, runStart = '', bestStart = '';

  for (const d of sorted) {
    if ((d.contributionCount || 0) > 0) {
      if (run === 0) runStart = d.date;
      run++;

      if (run > best) {
        best = run;
        bestStart = runStart;
        bestEnd = d.date;
      }
    } else {
      run = 0;
    }
  }

  let current = 0, currentStart = '';

  for (let i = sorted.length - 1; i >= 0; i--) {
    if ((sorted[i].contributionCount || 0) > 0) {
      current++;
      currentStart = sorted[i].date;
    } else if (i !== sorted.length - 1) {
      break;
    }
  }

  s += label(900, 105, String(total), 42, 700);
  s += label(900, 132, 'TOTAL CONTRIBUTIONS', 12, 500, 'secondary');
  s += label(900, 185, String(current), 28, 700);
  s += label(900, 208, `CURRENT STREAK · ${currentStart || '—'}`, 11, 500, 'secondary');
  s += label(900, 255, String(best), 25, 700);
  s += label(900, 278, `LONGEST · ${bestStart || '—'} → ${bestEnd || '—'}`, 10, 500, 'secondary');

  if (sample) s += label(1090, 42, 'SAMPLE DATA', 10, 600, 'secondary');

  return s + end();
}

function cardProjectHeading(t) {
  let s = svgStart(1280, 82, t, 'Selected projects');

  s += label(35, 52, '$ projects --featured', 20, 700);

  return s + end();
}

function cardProject(p, t, i) {
  const c = themes[t];
  let s = svgStart(630, 220, t, p.name);

  s += label(25, 40, p.name, 18, 700);
  s += label(25, 78, p.description, 12, 400, 'secondary');

  s += rect(25, 105, 9, 9, p.language === 'Python' ? '#3572A5' : '#F1E05A', 4);
  s += label(43, 115, p.language, 12, 600);

  p.tags.slice(0, 3).forEach((tag, j) => {
    const x = 25 + j * 145;
    s += rect(x, 145, 130, 29, c.border, 7);
    s += label(x + 10, 164, tag, 11, 500);
  });

  s += label(25, 195, 'OPEN REPOSITORY  ↗', 10, 600, 'secondary');

  return s + end();
}

function iconSvg(name, x, y, color) {
  const shapes = {
    github: 'M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.18-3.37-1.18-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.35 1.09 2.92.83.09-.65.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02A9.56 9.56 0 0 1 12 6.99c.85 0 1.7.11 2.5.34 1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.85-2.34 4.7-4.57 4.95.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z',
    instagram: 'M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm5 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm6-1.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
    linkedin: 'M5 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM3 9h4v12H3zm6 0h4v2c.6-1.2 1.7-2.3 3.8-2.3 4 0 4.7 2.5 4.7 5.8V21h-4v-5.8c0-1.4 0-3.2-2-3.2s-2.4 1.5-2.4 3.1V21H9z',
    mail: 'M3 5h18v14H3zm1 2 8 6 8-6'
  };

  return `<path d="${shapes[name] || shapes.mail}" transform="translate(${x} ${y}) scale(1)" fill="${color}"/>`;
}

function cardLink(link, t) {
  let s = svgStart(285, 88, t, link.label);

  s += label(66, 24, '$ connect --social', 9, 500, 'secondary');

  s += `<rect x="12" y="12" width="261" height="64" rx="12" fill="${themes[t].border}"/>`;
  s += iconSvg(link.icon, 28, 31, themes[t].text);
  s += label(66, 51, link.label, 16, 600);

  if (!link.url) {
    s += label(66, 67, 'ADD URL IN config.json', 8, 400, 'secondary');
  }

  return s + end();
}

function cardFooter(t) {
  const c = themes[t];
  let s = svgStart(1280, 125, t, 'Git push complete');

  s += label(35, 42, '$ profile --complete', 16, 600);

  for (let i = 0; i < 55; i++) {
    s += rect(
      35 + i * 18,
      60,
      13,
      13,
      i < 55 ? c.squares[Math.min(4, 1 + Math.floor(i / 14))] : c.border,
      2,
      'sq'
    ).replace('class="sq"', `class="sq" style="--i:${i}"`);
  }

  s += label(1040, 91, 'Everything up-to-date', 15, 600);

  return s + end();
}

const all = [];

for (const [theme] of Object.entries(themes)) {
  const files = {
    header: cardHeader(theme),
    about: cardAbout(theme),
    stack: cardStack(theme),
    stats: cardStats(theme),
    languages: cardLanguages(theme),
    streak: cardStreak(theme),
    projectsHeading: cardProjectHeading(theme),
    footer: cardFooter(theme)
  };

  for (const [key, svg] of Object.entries(files)) {
    const path = resolve(outDir, `${key}-${theme}.svg`);
    await writeFile(path, svg);
    all.push({ key, theme, path: `profile/cards/${key}-${theme}.svg` });
  }

  for (const [i, p] of projects.entries()) {
    const path = resolve(outDir, `project-${i + 1}-${theme}.svg`);
    await writeFile(path, cardProject(p, theme, i));
    all.push({
      key: `project-${i + 1}`,
      theme,
      path: `profile/cards/project-${i + 1}-${theme}.svg`
    });
  }

  for (const [i, l] of config.links.entries()) {
    const path = resolve(outDir, `link-${i + 1}-${theme}.svg`);
    await writeFile(path, cardLink(l, theme));
    all.push({
      key: `link-${i + 1}`,
      theme,
      path: `profile/cards/link-${i + 1}-${theme}.svg`
    });
  }
}

const picture = (key, alt, width) => `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./profile/cards/${key}-dark.svg">
  <img src="./profile/cards/${key}-light.svg" alt="${esc(alt)}" width="${width}" />
</picture>`;

let readme = `# ${config.fullName}

${picture('header', 'Pixel-art profile header', '100%')}

${picture('about', 'About me as a git commit log', '100%')}

${picture('stack', 'Technology stack displayed as square tiles', '100%')}

<div align="center">
<table><tr><td width="49%">
${picture('stats', 'GitHub statistics towers', '100%')}
</td><td width="49%">
${picture('languages', 'Programming language contribution grid', '100%')}
</td></tr></table>
</div>

${picture('streak', 'Contribution calendar and profile totals', '100%')}

${picture('projectsHeading', 'Selected projects heading', '100%')}

<div align="center">
<table><tr><td width="49%">
<a href="${projects[0].url}">${picture('project-1', projects[0].name + ' project card', '100%')}</a>
</td><td width="49%">
<a href="${projects[1].url}">${picture('project-2', projects[1].name + ' project card', '100%')}</a>
</td></tr><tr><td width="49%">
<a href="${projects[2].url}">${picture('project-3', projects[2].name + ' project card', '100%')}</a>
</td><td width="49%">
<a href="${projects[3].url}">${picture('project-4', projects[3].name + ' project card', '100%')}</a>
</td></tr></table>
</div>

<div align="center">
<table><tr>${config.links.map((l, i) => `<td width="23%">${l.url ? `<a href="${l.url}">` : ''}${picture(`link-${i + 1}`, `${l.label} link card`, '100%')}${l.url ? '</a>' : ''}</td>`).join('')}</tr></table>
</div>

${picture('footer', 'Git push completion footer', '100%')}
`;

if (sample) {
  readme += '\n<!-- Statistics and language cards currently show labelled sample data. Run with GITHUB_TOKEN to replace them with live public GitHub data. -->\n';
}

await writeFile(resolve(root, 'README.md'), readme);

console.log(
  `Rendered ${all.length} SVG cards (light and dark) and README.md${sample ? ' using sample data' : ''}.`
);
