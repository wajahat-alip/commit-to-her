import { STORY_CONFIG } from '../config/storyConfig';

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawFloralCrest(ctx, cx, cy, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = 'rgba(242, 207, 160, 0.24)';
  ctx.lineWidth = 1.4;

  // Six delicate vector lily petals radiating symmetrically
  for (let i = 0; i < 6; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-18, -22, -16, -56, 0, -76);
    ctx.bezierCurveTo(16, -56, 18, -22, 0, 0);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, -56);
    ctx.strokeStyle = 'rgba(242, 207, 160, 0.14)';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(242, 207, 160, 0.24)';
    ctx.restore();
  }

  // Center golden starlight dot
  ctx.fillStyle = 'rgba(242, 207, 160, 0.55)';
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function wrapCanvasLines(ctx, text, maxWidth, maxLines = 2) {
  const words = text.trim().split(/\s+/);
  const lines = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const test = current ? `${current} ${words[i]}` : words[i];
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        let trimmed = rest;
        while (trimmed.length > 4 && ctx.measureText(`${trimmed}\u2026`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1);
        }
        lines.push(rest === trimmed ? trimmed : `${trimmed}\u2026`);
        return lines;
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

/**
 * Generates a pure HTML5 Canvas 1200x630 luxury midnight-velvet & gold-foil boarding pass PNG
 * with zero external image dependencies (guaranteed zero CORS taint).
 */
export async function downloadGoldenTicketPng({
  year = '2030',
  meetupPlan = 'Midnight Chai & Long Walk',
  note = '',
} = {}) {
  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 800)),
      ]);
    }
  } catch {
    // proceed with loaded fonts
  }

  const W = 1200;
  const H = 630;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 1. Deep midnight-velvet canvas backdrop
  const bgGrad = ctx.createRadialGradient(W * 0.35, H * 0.3, 40, W * 0.5, H * 0.5, W * 0.78);
  bgGrad.addColorStop(0, '#170E24');
  bgGrad.addColorStop(0.55, '#0B0714');
  bgGrad.addColorStop(1, '#06040D');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient gold stardust specks
  let seed = 20302031;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 64; i += 1) {
    const sx = rand() * W;
    const sy = rand() * H;
    const sr = 0.7 + rand() * 1.5;
    ctx.fillStyle =
      rand() < 0.6
        ? `rgba(242, 207, 160, ${(0.14 + rand() * 0.32).toFixed(2)})`
        : `rgba(249, 213, 220, ${(0.12 + rand() * 0.24).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Luxury boarding pass card with notched side perforations
  const padX = 52;
  const padY = 46;
  const cardW = W - padX * 2;
  const cardH = H - padY * 2;
  const stubX = padX + 762;
  const notchY = padY + cardH * 0.5;

  const cardGrad = ctx.createLinearGradient(padX, padY, padX + cardW, padY + cardH);
  cardGrad.addColorStop(0, '#130B1E');
  cardGrad.addColorStop(0.5, '#0E0816');
  cardGrad.addColorStop(1, '#160B1E');

  ctx.save();
  drawRoundedRectPath(ctx, padX, padY, cardW, cardH, 22);
  ctx.fillStyle = cardGrad;
  ctx.fill();

  // Warm rose-gold corner glow inside ticket
  ctx.clip();
  const foilWash = ctx.createRadialGradient(padX + 200, padY + 90, 20, padX + 240, padY + 180, 520);
  foilWash.addColorStop(0, 'rgba(242, 207, 160, 0.08)');
  foilWash.addColorStop(0.6, 'rgba(158, 42, 59, 0.06)');
  foilWash.addColorStop(1, 'rgba(14, 8, 22, 0)');
  ctx.fillStyle = foilWash;
  ctx.fillRect(padX, padY, cardW, cardH);

  // Subtle floral watermark on right stub
  drawFloralCrest(ctx, stubX + (padX + cardW - stubX) * 0.5, padY + 215, 1.05);
  ctx.restore();

  // Outer gold foil border
  const goldStroke = ctx.createLinearGradient(padX, padY, padX + cardW, padY + cardH);
  goldStroke.addColorStop(0, 'rgba(242, 207, 160, 0.72)');
  goldStroke.addColorStop(0.5, 'rgba(250, 242, 230, 0.42)');
  goldStroke.addColorStop(1, 'rgba(204, 159, 102, 0.68)');
  drawRoundedRectPath(ctx, padX, padY, cardW, cardH, 22);
  ctx.strokeStyle = goldStroke;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner champagne hairline border
  drawRoundedRectPath(ctx, padX + 12, padY + 12, cardW - 24, cardH - 24, 14);
  ctx.strokeStyle = 'rgba(242, 207, 160, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Side semicircular ticket punch notches
  [padX, padX + cardW].forEach((nx) => {
    ctx.beginPath();
    ctx.arc(nx, notchY, 18, 0, Math.PI * 2);
    ctx.fillStyle = '#07040E';
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 207, 160, 0.36)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  // Vertical perforated stub divider
  ctx.save();
  ctx.setLineDash([6, 7]);
  ctx.beginPath();
  ctx.moveTo(stubX, padY + 26);
  ctx.lineTo(stubX, padY + cardH - 26);
  ctx.strokeStyle = 'rgba(242, 207, 160, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // 3. Left Main Boarding Pass Content
  const lx = padX + 46;

  // Top micro eyebrow
  ctx.fillStyle = 'rgba(242, 207, 160, 0.86)';
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillText(
    `${STORY_CONFIG.fromCode}  \u2708  ${STORY_CONFIG.toCode}   \u00B7   1,135 KM   \u00B7   FUTURE CHAPTER BOARDING PASS`,
    lx,
    padY + 56
  );

  // Horizontal hairline under header
  ctx.beginPath();
  ctx.moveTo(lx, padY + 74);
  ctx.lineTo(stubX - 36, padY + 74);
  ctx.strokeStyle = 'rgba(242, 207, 160, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Hero Route Block (Karachi -> Faisalabad)
  ctx.fillStyle = '#FAF2E6';
  ctx.font = '600 54px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(STORY_CONFIG.fromCode, lx, padY + 142);

  ctx.fillStyle = '#F2CFA0';
  ctx.font = '400 28px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('\u2500\u2500\u2500\u2500  \u2708  \u2500\u2500\u2500\u2500', lx + 132, padY + 136);

  ctx.fillStyle = '#FAF2E6';
  ctx.font = '600 54px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(STORY_CONFIG.toCode, lx + 350, padY + 142);

  ctx.fillStyle = 'rgba(250, 242, 230, 0.62)';
  ctx.font = '400 13px "JetBrains Mono", monospace';
  ctx.fillText(STORY_CONFIG.fromCity.toUpperCase(), lx, padY + 168);
  ctx.fillText(STORY_CONFIG.toCity.toUpperCase(), lx + 350, padY + 168);
  ctx.fillStyle = 'rgba(242, 207, 160, 0.72)';
  ctx.fillText('DISTANCE: 1,135 KM \u2192 0', lx + 136, padY + 168);

  // Clean details grid
  const drawField = (label, value, fx, fy, isSerif = false) => {
    ctx.fillStyle = 'rgba(242, 207, 160, 0.68)';
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillText(label, fx, fy);

    ctx.fillStyle = '#FAF2E6';
    ctx.font = isSerif
      ? 'italic 500 28px "Cormorant Garamond", Georgia, serif'
      : '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(value, fx, fy + 32);
  };

  drawField('PASSENGERS', `${STORY_CONFIG.receiverName} & ${STORY_CONFIG.senderName}`, lx, padY + 230, true);
  drawField('CHAPTER YEAR', String(year).replace(/\u2728/g, '\u2726'), lx + 370, padY + 230, false);

  drawField('FIRST MEETUP PLAN', meetupPlan, lx, padY + 318, false);

  // Optional promise/note section
  if (note && note.trim()) {
    ctx.fillStyle = 'rgba(242, 207, 160, 0.68)';
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillText('PROMISE / NOTE', lx, padY + 402);

    ctx.fillStyle = 'rgba(249, 213, 220, 0.92)';
    ctx.font = 'italic 500 22px "Cormorant Garamond", Georgia, serif';
    const noteLines = wrapCanvasLines(ctx, `\u201C${note.trim()}\u201D`, stubX - lx - 48, 2);
    noteLines.forEach((line, idx) => {
      ctx.fillText(line, lx, padY + 432 + idx * 28);
    });
  } else {
    ctx.fillStyle = 'rgba(250, 242, 230, 0.52)';
    ctx.font = 'italic 400 22px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(
      '\u201CSome stories are worth every mile and every quiet day of waiting.\u201D',
      lx,
      padY + 426
    );
  }

  // Left Footer
  ctx.fillStyle = 'rgba(242, 207, 160, 0.78)';
  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.fillText(
    `FOR ${STORY_CONFIG.receiverName.toUpperCase()}  \u00B7  FROM ${STORY_CONFIG.senderName.toUpperCase()}`,
    lx,
    padY + cardH - 36
  );

  // 4. Right Stub — Crimson & Gold Foil RESERVED Wax Seal Stamp
  const stubCenterX = stubX + (padX + cardW - stubX) * 0.5;
  const stampY = padY + 215;

  // Outer crimson-gold wax seal ring
  ctx.save();
  ctx.translate(stubCenterX, stampY);
  ctx.rotate(-0.08);

  const waxGrad = ctx.createRadialGradient(-14, -18, 8, 0, 0, 74);
  waxGrad.addColorStop(0, '#C7384D');
  waxGrad.addColorStop(0.55, '#9E2A3B');
  waxGrad.addColorStop(1, '#5D1420');
  ctx.beginPath();
  ctx.arc(0, 0, 72, 0, Math.PI * 2);
  ctx.fillStyle = waxGrad;
  ctx.fill();

  ctx.strokeStyle = '#F2CFA0';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 61, 0, Math.PI * 2);
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(242, 207, 160, 0.75)';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FAF2E6';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText('RESERVED', 0, -10);

  ctx.fillStyle = '#F2CFA0';
  ctx.font = 'italic 600 22px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('D & W', 0, 16);

  ctx.fillStyle = 'rgba(250, 242, 230, 0.78)';
  ctx.font = '500 9.5px "JetBrains Mono", monospace';
  ctx.fillText('CHAPTER LOCKED', 0, 36);
  ctx.restore();

  // Right stub bottom metadata
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FAF2E6';
  ctx.font = 'italic 500 24px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(`${STORY_CONFIG.receiverName} & ${STORY_CONFIG.senderName}`, stubCenterX, padY + 345);

  ctx.fillStyle = 'rgba(242, 207, 160, 0.75)';
  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.fillText('SEAT 01A \u00B7 WINDOW TO FOREVER', stubCenterX, padY + 378);
  ctx.fillText('GATE 1135 \u00B7 KARACHI \u21C4 FAISALABAD', stubCenterX, padY + 402);

  // Decorative gold foil barcode motif
  const barStart = stubCenterX - 96;
  const barY = padY + 432;
  let bx = barStart;
  for (let b = 0; b < 34; b += 1) {
    const bw = b % 3 === 0 ? 3.5 : b % 2 === 0 ? 2 : 1.2;
    ctx.fillStyle = 'rgba(242, 207, 160, 0.42)';
    ctx.fillRect(bx, barY, bw, 36);
    bx += bw + (b % 4 === 0 ? 4.5 : 3.2);
    if (bx > stubCenterX + 96) break;
  }
  ctx.restore();

  // Trigger clean browser download
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(false);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Dilawaiz-Wajahat-Future-Chapter.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      resolve(true);
    }, 'image/png');
  });
}
