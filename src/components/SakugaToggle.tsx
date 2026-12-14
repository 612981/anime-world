import { useEffect, useRef } from 'react';
import {
  PALETTE,
  Spring,
  TAU,
  clamp,
  inn,
  isMotionReduced,
  lerp,
  out,
  rnd,
  subscribeFrame,
} from '../lib/sakugaFx';

export interface SakugaToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  caption?: string;
  accentMode?: 'warm' | 'nsfw';
  size?: 'md' | 'sm';
  disabled?: boolean;
}

interface DropParticle {
  vx: number;
  vy: number;
  r: number;
  life: number;
  t: number;
}

export function SakugaToggle({
  checked,
  onChange,
  label,
  caption,
  accentMode = 'warm',
  size = 'sm',
  disabled = false,
}: SakugaToggleProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const checkedRef = useRef(checked);
  const accentHex = accentMode === 'nsfw' ? PALETTE.nsfw : PALETTE.accent;

  const scale = size === 'sm' ? 0.82 : 1;
  const cssW = Math.round(142 * scale);
  const cssH = Math.round(112 * scale);
  const hitW = Math.round(74 * scale);
  const hitH = Math.round(38 * scale);

  const animRef = useRef<{
    mode: 'idle-on' | 'idle-off' | 'to-on' | 'to-off';
    t: number;
    kick: Spring;
    squashX: Spring;
    drops: DropParticle[];
    splashSeeds: Array<{ u: number; h: number; lean: number; delay: number }>;
    needsDraw: boolean;
  }>({
    mode: checked ? 'idle-on' : 'idle-off',
    t: 0,
    kick: new Spring(0, 480, 16),
    squashX: new Spring(1, 520, 17),
    drops: [],
    splashSeeds: Array.from({ length: 7 }, (_, i) => ({
      u: i / 6 - 0.5,
      h: rnd(14, 24) * (1 - Math.abs(i / 6 - 0.5) * 0.55),
      lean: rnd(-0.35, 0.35),
      delay: rnd(0, 0.08),
    })),
    needsDraw: true,
  });

  useEffect(() => {
    const prev = checkedRef.current;
    checkedRef.current = checked;
    if (prev === checked) return;

    const a = animRef.current;
    if (isMotionReduced()) {
      a.mode = checked ? 'idle-on' : 'idle-off';
      a.t = 0;
      a.drops = [];
      a.needsDraw = true;
      return;
    }

    a.t = 0;
    a.needsDraw = true;
    if (checked) {
      a.mode = 'to-on';
      a.drops = Array.from({ length: 7 }, () => {
        const ang = -Math.PI * 0.62 + rnd(-0.55, 0.65);
        const speed = rnd(68, 138);
        return {
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          r: rnd(1.8, 3.3),
          life: rnd(0.42, 0.64),
          t: -0.14,
        };
      });
    } else {
      a.mode = 'to-off';
      a.drops = [];
    }
  }, [checked]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const W = 142;
    const H = 112;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);

    const cx = W / 2;
    const cy = 72;
    const trackW = 72;
    const trackH = 36;
    const trackR = trackH / 2;
    const trackL = cx - trackW / 2;
    const trackRgt = cx + trackW / 2;
    const knobR = 13.5;
    const leftX = trackL + trackR;
    const rightX = trackRgt - trackR;

    const buildCapsule = (ox: number) => {
      const p = new Path2D();
      p.roundRect(trackL + ox, cy - trackH / 2, trackW, trackH, trackR);
      return p;
    };

    const drawFrame = () => {
      const a = animRef.current;
      const mode = a.mode;
      const t = a.t;
      const kickX = a.kick.x;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      const cap = buildCapsule(kickX);

      ctx.save();
      ctx.fillStyle = mode === 'idle-on' ? accentHex : '#26322C';
      ctx.fill(cap);
      ctx.clip(cap);

      ctx.fillStyle = 'rgba(11, 13, 17, 0.08)';
      ctx.fillRect(trackL + kickX, cy - trackH / 2, trackW, 6);

      if (mode === 'to-on' && t >= 0.14) {
        const floodT = clamp((t - 0.14) / 0.56);
        const floodFrontX = lerp(rightX + 8, trackL - 6, out(floodT)) + kickX;
        const sloshAmp = (1 - clamp((t - 0.2) / 0.68)) * 7.5;
        const wavePhase = t * 18;

        const liq = new Path2D();
        liq.moveTo(trackRgt + kickX + 8, cy + trackH / 2 + 4);
        liq.lineTo(trackRgt + kickX + 8, cy - trackH / 2 - 4);
        const steps = 16;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = lerp(trackRgt + kickX + 4, floodFrontX, u);
          const waveY =
            cy -
            trackH / 2 +
            (1 - clamp((t - 0.18) / 0.34)) * 18 * u +
            Math.sin(u * 5.2 + wavePhase) * sloshAmp * Math.sin(u * Math.PI);
          liq.lineTo(x, waveY);
        }
        liq.lineTo(floodFrontX - 4, cy + trackH / 2 + 4);
        liq.closePath();

        ctx.fillStyle = accentHex;
        ctx.fill(liq);

        if (sloshAmp > 0.7) {
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2.4 * (sloshAmp / 7.5);
          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const x = lerp(trackRgt + kickX + 2, floodFrontX + 2, u);
            const waveY =
              cy -
              trackH / 2 +
              (1 - clamp((t - 0.18) / 0.34)) * 18 * u +
              Math.sin(u * 5.2 + wavePhase) * sloshAmp * Math.sin(u * Math.PI) +
              1.5;
            if (i === 0) ctx.moveTo(x, waveY);
            else ctx.lineTo(x, waveY);
          }
          ctx.stroke();
        }
      } else if (mode === 'to-off') {
        const drainK = clamp(t / 0.22);
        const fillLeft = lerp(trackL, rightX + 12, inn(drainK)) + kickX;
        if (drainK < 0.98) {
          ctx.fillStyle = accentHex;
          ctx.fillRect(fillLeft, cy - trackH / 2, trackRgt - fillLeft + 10, trackH);
        }
      }

      let knobX = mode === 'idle-on' ? rightX : leftX;
      let scaleX = a.squashX.x;
      let scaleY = 2 - scaleX;
      let smearDir = 0;
      let smearStrength = 0;

      if (mode === 'to-on') {
        if (t < 0.045) {
          const k = t / 0.045;
          knobX = leftX - k * 2.2;
          scaleX = 1 - k * 0.16;
          scaleY = 1 + k * 0.14;
        } else if (t < 0.175) {
          const k = (t - 0.045) / 0.13;
          knobX = lerp(leftX, rightX, out(k));
          smearDir = 1;
          smearStrength = Math.sin(k * Math.PI);
          scaleX = 1 + smearStrength * 0.32;
          scaleY = 1 - smearStrength * 0.18;
        } else {
          knobX = rightX;
        }
      } else if (mode === 'to-off') {
        if (t < 0.19) {
          const k = t / 0.19;
          knobX = lerp(rightX, leftX, out(k));
          smearDir = -1;
          smearStrength = Math.sin(k * Math.PI);
          scaleX = 1 + smearStrength * 0.28;
          scaleY = 1 - smearStrength * 0.16;
        } else {
          knobX = leftX;
        }
      }

      if (smearStrength > 0.08) {
        const kx = knobX + kickX;
        const tailLen = 34 * smearStrength;
        const dir = smearDir;
        const sm = new Path2D();
        sm.moveTo(kx, cy - knobR * scaleY * 0.92);
        sm.lineTo(kx - dir * tailLen * 0.78, cy - knobR * 0.72);
        sm.lineTo(kx - dir * tailLen * 0.46, cy - knobR * 0.34);
        sm.lineTo(kx - dir * tailLen * 1.12, cy - knobR * 0.05);
        sm.lineTo(kx - dir * tailLen * 0.56, cy + knobR * 0.28);
        sm.lineTo(kx - dir * tailLen * 0.88, cy + knobR * 0.68);
        sm.lineTo(kx, cy + knobR * scaleY * 0.92);
        sm.closePath();

        ctx.fillStyle = '#FFFFFF';
        ctx.fill(sm);
        ctx.strokeStyle = PALETTE.line;
        ctx.lineWidth = 1.6;
        ctx.stroke(sm);
      }

      const kx = knobX + kickX;
      ctx.save();
      ctx.translate(kx, cy);
      ctx.scale(scaleX, scaleY);

      const knobPath = new Path2D();
      knobPath.arc(0, 0, knobR, 0, TAU);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill(knobPath);

      ctx.save();
      ctx.clip(knobPath);
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.arc(0, 0, knobR, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-2.4, -3.0, knobR * 0.96, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = PALETTE.line;
      ctx.lineWidth = 2.6;
      ctx.stroke(knobPath);
      ctx.restore();

      ctx.restore();

      ctx.strokeStyle = 'rgba(242, 239, 230, 0.26)';
      ctx.lineWidth = 2.1;
      ctx.stroke(cap);

      if (mode === 'to-on') {
        if (t >= 0.04 && t <= 0.25) {
          const k = clamp((t - 0.04) / 0.21);
          const aOut = out(k);
          const aIn = inn(k);
          ctx.strokeStyle = PALETTE.line;
          const speeds = [
            { y: cy - trackH / 2 - 7, x0: trackL + 6, len: 46, w: 1.9 },
            { y: cy + trackH / 2 + 7, x0: trackL + 10, len: 48, w: 1.9 },
          ];
          for (const sl of speeds) {
            ctx.lineWidth = sl.w * (1 - aIn);
            ctx.beginPath();
            ctx.moveTo(sl.x0 + sl.len * aIn, sl.y);
            ctx.lineTo(sl.x0 + sl.len * (0.2 + aOut * 0.9), sl.y);
            ctx.stroke();
          }
        }

        if (t >= 0.15 && t <= 0.54) {
          const k = clamp((t - 0.15) / 0.39);
          const grow = out(clamp(k / 0.45));
          const fade = inn(clamp((k - 0.42) / 0.58));
          const ox = trackRgt + kickX + 3;
          ctx.fillStyle = accentHex;
          ctx.beginPath();
          for (let i = 0; i < 3; i++) {
            const ang = (i - 1) * 0.46;
            const r0 = 5 + 15 * fade;
            const r1 = 5 + 19 * grow;
            if (r1 - r0 < 0.8) continue;
            const hw = 0.11;
            ctx.moveTo(ox + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
            ctx.lineTo(ox + Math.cos(ang - hw) * r1, cy + Math.sin(ang - hw) * r1);
            ctx.lineTo(ox + Math.cos(ang + hw) * r1, cy + Math.sin(ang + hw) * r1);
            ctx.closePath();
          }
          ctx.fill();
        }

        if (t >= 0.16 && t <= 0.62) {
          const k = clamp((t - 0.16) / 0.46);
          const sx = rightX - 11 + kickX;
          const sy = cy - trackH / 2 + 2;
          const crown = new Path2D();
          const span = 28;
          crown.moveTo(sx - span * 0.55, sy);
          for (const s of a.splashSeeds) {
            const kk = clamp((k - s.delay) / 0.82);
            const up = Math.sin(kk * Math.PI) * s.h * (1 - kk * 0.25);
            const bx = sx + s.u * span;
            const half = (span / 7) * 0.65;
            const tx = bx + (s.u * 1.4 + s.lean) * up * 0.45;
            crown.quadraticCurveTo(bx - half, sy - up * 0.25, tx, sy - up);
            crown.quadraticCurveTo(bx + half * 0.5, sy - up * 0.3, bx + half, sy);
          }
          crown.lineTo(sx + span * 0.55, sy);
          crown.closePath();

          ctx.fillStyle = '#FFFFFF';
          ctx.fill(crown);
          ctx.strokeStyle = PALETTE.line;
          ctx.lineWidth = 1.8;
          ctx.stroke(crown);
        }

        for (const d of a.drops) {
          if (d.t <= 0 || d.t >= d.life) continue;
          const dk = d.t / d.life;
          const px = rightX - 8 + kickX + d.vx * d.t;
          const py = cy - trackH / 2 + d.vy * d.t + 360 * d.t * d.t;
          const r = d.r * (1 - inn(clamp((dk - 0.55) / 0.45)));
          if (r < 0.4) continue;
          const ang = Math.atan2(d.vy + 720 * d.t, d.vx);
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang);
          const drop = new Path2D();
          drop.moveTo(-r * 2.4, 0);
          drop.quadraticCurveTo(-r * 0.5, -r, r * 0.5, -r * 0.85);
          drop.arc(r * 0.4, 0, r * 0.9, -1.4, 1.4);
          drop.quadraticCurveTo(-r * 0.5, r, -r * 2.4, 0);
          ctx.fillStyle = dk < 0.5 ? '#FFFFFF' : accentHex;
          ctx.fill(drop);
          ctx.strokeStyle = PALETTE.line;
          ctx.lineWidth = 1.2;
          ctx.stroke(drop);
          ctx.restore();
        }

        if (t >= 0.68 && t <= 1.05) {
          const kk = clamp((t - 0.68) / 0.37);
          const s = 11 * Math.sin(kk * Math.PI) ** 0.6;
          if (s > 0.5) {
            const q = s * 0.18;
            ctx.save();
            ctx.translate(rightX + 9 + kickX, cy - 11);
            ctx.rotate(Math.sin(t * 4) * 0.16);
            const star = new Path2D();
            star.moveTo(0, -s);
            star.quadraticCurveTo(q, -q, s * 0.72, 0);
            star.quadraticCurveTo(q, q, 0, s);
            star.quadraticCurveTo(-q, q, -s * 0.72, 0);
            star.quadraticCurveTo(-q, -q, 0, -s);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill(star);
            ctx.strokeStyle = accentHex;
            ctx.lineWidth = 1.8;
            ctx.stroke(star);
            ctx.restore();
          }
        }
      } else if (mode === 'to-off') {
        if (t >= 0.02 && t <= 0.24) {
          const k = clamp((t - 0.02) / 0.22);
          const aOut = out(k);
          const aIn = inn(k);
          ctx.strokeStyle = PALETTE.line;
          const speeds = [
            { y: cy - trackH / 2 - 7, x0: trackRgt - 6, len: 42, w: 1.8 },
            { y: cy + trackH / 2 + 7, x0: trackRgt - 10, len: 44, w: 1.8 },
          ];
          for (const sl of speeds) {
            ctx.lineWidth = sl.w * (1 - aIn);
            ctx.beginPath();
            ctx.moveTo(sl.x0 - sl.len * aIn, sl.y);
            ctx.lineTo(sl.x0 - sl.len * (0.2 + aOut * 0.9), sl.y);
            ctx.stroke();
          }
        }
      }
    };

    drawFrame();

    return subscribeFrame((dt) => {
      const a = animRef.current;
      if (a.mode === 'to-on') {
        const prevT = a.t;
        a.t += dt;
        if (prevT < 0.155 && a.t >= 0.155) {
          a.kick.x = 5.2;
          a.kick.v = 18;
          a.squashX.x = 0.74;
        }
        a.kick.step(dt);
        a.squashX.step(dt);
        for (const d of a.drops) d.t += dt;

        drawFrame();
        if (a.t >= 1.06) {
          a.mode = 'idle-on';
          a.kick.x = 0;
          a.kick.v = 0;
          a.squashX.x = 1;
          a.squashX.v = 0;
          drawFrame();
        }
      } else if (a.mode === 'to-off') {
        const prevT = a.t;
        a.t += dt;
        if (prevT < 0.18 && a.t >= 0.18) {
          a.kick.x = -3.6;
          a.squashX.x = 0.82;
        }
        a.kick.step(dt);
        a.squashX.step(dt);
        drawFrame();
        if (a.t >= 0.4) {
          a.mode = 'idle-off';
          a.kick.x = 0;
          a.kick.v = 0;
          a.squashX.x = 1;
          a.squashX.v = 0;
          drawFrame();
        }
      } else if (a.needsDraw) {
        a.needsDraw = false;
        drawFrame();
      }
    });
  }, [accentHex]);

  return (
    <label
      className={`inline-flex items-center gap-3 select-none ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <span className="relative inline-block shrink-0" style={{ width: hitW, height: hitH }}>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={label}
          disabled={disabled}
          onClick={() => onChange(!checked)}
          className="relative block w-full h-full rounded-full bg-transparent border-0 p-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E6C677]"
        >
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute"
            style={{
              width: cssW,
              height: cssH,
              left: '50%',
              top: '50%',
              marginLeft: -cssW / 2,
              marginTop: Math.round(-72 * scale),
            }}
          />
        </button>
      </span>
      <span className="flex flex-col leading-tight">
        <span
          className={`font-sans text-[12px] font-semibold tracking-[-0.01em] ${
            accentMode === 'nsfw' && checked ? 'text-[#F3A6A6]' : 'text-[#F2EFE6]'
          }`}
        >
          {label}
        </span>
        {caption && (
          <span className="text-[11px] font-normal text-[#8E9890] mt-0.5">{caption}</span>
        )}
      </span>
    </label>
  );
}
