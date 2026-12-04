import type { Project } from './content';

// Generated cover image for a project, used until a real screenshot is set in content.ts.
// Monochrome window mock-up: title bar, project name, status line and a few schema rows.
const cache = new Map<string, HTMLCanvasElement>();

export function projectCover(p: Project, index: number, total: number): HTMLCanvasElement {
  const hit = cache.get(p.id);
  if (hit) return hit;
  const W = 1600;
  const H = 1000;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;

  g.fillStyle = '#07080b';
  g.fillRect(0, 0, W, H);

  // fine grid
  g.strokeStyle = 'rgba(255,255,255,0.035)';
  g.lineWidth = 1;
  for (let x = 0; x <= W; x += 40) {
    g.beginPath();
    g.moveTo(x + 0.5, 0);
    g.lineTo(x + 0.5, H);
    g.stroke();
  }
  for (let y = 0; y <= H; y += 40) {
    g.beginPath();
    g.moveTo(0, y + 0.5);
    g.lineTo(W, y + 0.5);
    g.stroke();
  }

  // window chrome
  g.fillStyle = '#0d0f14';
  g.fillRect(0, 0, W, 64);
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.beginPath();
  g.moveTo(0, 64.5);
  g.lineTo(W, 64.5);
  g.stroke();
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.arc(40 + i * 30, 32, 8, 0, Math.PI * 2);
    g.fillStyle = i === 0 ? 'rgba(209,247,255,0.7)' : 'rgba(255,255,255,0.18)';
    g.fill();
  }
  g.font = '500 22px "JetBrains Mono", monospace';
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.textAlign = 'center';
  g.fillText(`${p.id}.app`, W / 2, 40);
  g.textAlign = 'left';

  // large faint concentric rings in the corner (clock motif)
  g.strokeStyle = 'rgba(209,247,255,0.07)';
  for (let r = 120; r < 620; r += 70) {
    g.beginPath();
    g.arc(W - 160, H - 120, r, 0, Math.PI * 2);
    g.stroke();
  }

  const pad = 96;
  g.font = '500 24px "JetBrains Mono", monospace';
  g.fillStyle = 'rgba(209,247,255,0.85)';
  g.fillText(`${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}  ·  ${p.badge.toUpperCase()}`, pad, 170);

  g.font = '900 132px Inter, system-ui, sans-serif';
  g.fillStyle = '#f5f7fa';
  wrap(g, p.name.toUpperCase(), pad, 320, W - pad * 2, 128, 2);

  g.font = '300 34px Inter, system-ui, sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.fillText(p.type, pad, p.name.length > 14 ? 610 : 480);

  // schema rows as a table
  const top = 680;
  g.font = '400 24px "JetBrains Mono", monospace';
  p.schema.forEach((line, i) => {
    const y = top + i * 58;
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.05)';
    g.fillRect(pad, y - 38, 900, 52);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillText(String(i + 1).padStart(2, '0'), pad + 18, y);
    g.fillStyle = 'rgba(255,255,255,0.78)';
    g.fillText(line, pad + 80, y);
  });

  g.font = '500 22px "JetBrains Mono", monospace';
  g.fillStyle = 'rgba(209,247,255,0.8)';
  g.fillText(`> ${p.screen}`, pad, H - 56);

  g.strokeStyle = 'rgba(255,255,255,0.2)';
  g.lineWidth = 2;
  g.strokeRect(1, 1, W - 2, H - 2);

  cache.set(p.id, c);
  return c;
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number, lines: number) {
  const words = text.split(' ');
  let line = '';
  let n = 0;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > max && line) {
      g.fillText(line, x, y + n * lh);
      line = w;
      n++;
      if (n >= lines) return;
    } else line = test;
  }
  g.fillText(line, x, y + n * lh);
}

const urls = new Map<string, string>();
export function projectCoverUrl(p: Project, index: number, total: number): string {
  if (p.image) return `${import.meta.env.BASE_URL}${p.image}`;
  const hit = urls.get(p.id);
  if (hit) return hit;
  const url = projectCover(p, index, total).toDataURL('image/jpeg', 0.85);
  urls.set(p.id, url);
  return url;
}
