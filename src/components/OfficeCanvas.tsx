import React, { useEffect, useRef } from 'react';
import { DivisionId, Employee, Point, WorkspaceState } from '../types/office';
import { DIVISION_ORDER, DIVISIONS, OFFICE_WORLD } from '../engine/seed';

interface OfficeCanvasProps {
  state: WorkspaceState;
  selectedEmployeeId: string | null;
  onSelectEmployee: (employeeId: string) => void;
  onSelectDivision?: (division: DivisionId) => void;
}

interface VisualEmployee {
  x: number;
  y: number;
  bobPhase: number;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPlant(ctx: CanvasRenderingContext2D, x: number, y: number) {
  // Pot shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 6, 13, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ceramic pot
  ctx.fillStyle = '#E2E8F0';
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Foliage leaves
  const leaves = [
    { dx: -7, dy: -5, rx: 7, ry: 4, rot: -0.6, color: '#15803D' },
    { dx: 7, dy: -4, rx: 7, ry: 4, rot: 0.5, color: '#16A34A' },
    { dx: -5, dy: 6, rx: 6, ry: 4, rot: 0.7, color: '#166534' },
    { dx: 6, dy: 5, rx: 6, ry: 4, rot: -0.6, color: '#22C55E' },
    { dx: 0, dy: -1, rx: 5, ry: 5, rot: 0, color: '#15803D' },
  ];
  for (const lf of leaves) {
    ctx.save();
    ctx.translate(x + lf.dx, y + lf.dy);
    ctx.rotate(lf.rot);
    ctx.fillStyle = lf.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, lf.rx, lf.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawDesk(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  accentHex: string,
  isWorking: boolean,
  timeSec: number
) {
  const deskW = 104;
  const deskH = 44;
  const dx = x - deskW / 2;
  const dy = y - 42;

  // Desk shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.07)';
  drawRoundedRect(ctx, dx + 3, dy + 5, deskW, deskH, 6);
  ctx.fill();

  // Desk timber top
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.2;
  drawRoundedRect(ctx, dx, dy, deskW, deskH, 6);
  ctx.fill();
  ctx.stroke();

  // Desk front accent strip
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.16;
  drawRoundedRect(ctx, dx + 4, dy + 4, deskW - 8, 8, 3);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Monitor base & screen
  ctx.fillStyle = '#1E293B';
  drawRoundedRect(ctx, x - 20, dy + 11, 40, 14, 3);
  ctx.fill();

  // Active monitor screen glow
  const flicker = isWorking ? 0.8 + Math.sin(timeSec * 6 + x) * 0.15 : 0.35;
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = flicker;
  drawRoundedRect(ctx, x - 17, dy + 13, 34, 10, 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Keyboard
  ctx.fillStyle = '#CBD5E1';
  drawRoundedRect(ctx, x - 14, dy + 29, 28, 7, 2);
  ctx.fill();

  // Coffee mug / notebook prop
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(dx + deskW - 14, dy + 28, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#78350F';
  ctx.beginPath();
  ctx.arc(dx + deskW - 14, dy + 28, 3, 0, Math.PI * 2);
  ctx.fill();

  // Chair behind desk
  ctx.fillStyle = '#334155';
  drawRoundedRect(ctx, x - 15, y - 4, 30, 18, 7);
  ctx.fill();
  ctx.fillStyle = '#475569';
  drawRoundedRect(ctx, x - 12, y - 1, 24, 10, 4);
  ctx.fill();
}

function drawEmployeeSprite(
  ctx: CanvasRenderingContext2D,
  emp: Employee,
  vx: number,
  vy: number,
  bobPhase: number,
  isSelected: boolean,
  timeSec: number
) {
  const isWalking = emp.activity === 'walking_to_hub' || emp.activity === 'returning';
  const walkBob = isWalking ? Math.abs(Math.sin(bobPhase)) * 3.5 : Math.sin(timeSec * 3 + vx) * 0.7;
  const drawY = vy - walkBob;

  // Selection ring
  if (isSelected) {
    ctx.strokeStyle = DIVISIONS[emp.division].accentHex;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(vx, vy + 10, 22, 13, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = DIVISIONS[emp.division].accentHex;
    ctx.globalAlpha = 0.12;
    ctx.beginPath();
    ctx.ellipse(vx, vy + 10, 22, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.beginPath();
  ctx.ellipse(vx, vy + 11, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shoulders / blazer torso
  ctx.fillStyle = emp.shirtColor;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.4;
  drawRoundedRect(ctx, vx - 12, drawY - 4, 24, 16, 7);
  ctx.fill();
  ctx.stroke();

  // White collar V
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(vx - 4, drawY - 4);
  ctx.lineTo(vx + 4, drawY - 4);
  ctx.lineTo(vx, drawY + 3);
  ctx.closePath();
  ctx.fill();

  // Head
  ctx.fillStyle = emp.skinTone;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(vx, drawY - 12, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair cap
  ctx.fillStyle = emp.hairColor;
  ctx.beginPath();
  ctx.arc(vx, drawY - 14, 10, Math.PI, Math.PI * 2);
  ctx.lineTo(vx + 10, drawY - 11);
  ctx.quadraticCurveTo(vx, drawY - 16, vx - 10, drawY - 11);
  ctx.closePath();
  ctx.fill();

  // Eyes (subtle dots shifted by facing)
  const eyeOffsetX = emp.facing === 'left' ? -2 : emp.facing === 'right' ? 2 : 0;
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(vx - 3 + eyeOffsetX, drawY - 10, 1.3, 0, Math.PI * 2);
  ctx.arc(vx + 3 + eyeOffsetX, drawY - 10, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Typing / working indicator hand motion
  if (emp.activity === 'working') {
    const typePulse = Math.sin(timeSec * 12 + vx) * 1.5;
    ctx.fillStyle = emp.skinTone;
    ctx.beginPath();
    ctx.arc(vx - 8, drawY + 2 + typePulse, 2.6, 0, Math.PI * 2);
    ctx.arc(vx + 8, drawY + 2 - typePulse, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nameplate below feet
  const firstName = emp.name.split(' ')[0];
  ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
  const nameW = ctx.measureText(firstName).width + 12;
  ctx.fillStyle = isSelected ? '#0F172A' : 'rgba(255, 255, 255, 0.94)';
  ctx.strokeStyle = isSelected ? '#0F172A' : '#CBD5E1';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, vx - nameW / 2, vy + 15, nameW, 17, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isSelected ? '#FFFFFF' : '#1E293B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(firstName, vx, vy + 23.5);
}

function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  accentHex: string
) {
  ctx.font = '500 10.5px "DM Sans", sans-serif';
  const clipped = text.length > 26 ? `${text.slice(0, 25)}…` : text;
  const paddingX = 9;
  const textW = ctx.measureText(clipped).width;
  const boxW = textW + paddingX * 2;
  const boxH = 22;

  const bx = Math.max(12, Math.min(OFFICE_WORLD.width - boxW - 12, x - boxW / 2));
  const by = Math.max(10, y - 52);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  drawRoundedRect(ctx, bx, by, boxW, boxH, 6);
  ctx.fill();

  // Accent bar at top left inside bubble
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(bx + 7, by + boxH / 2, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Small tail
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.beginPath();
  ctx.moveTo(x - 4, by + boxH);
  ctx.lineTo(x + 4, by + boxH);
  ctx.lineTo(x, by + boxH + 5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(clipped, bx + 13, by + boxH / 2 + 0.5);
}

export const OfficeCanvas: React.FC<OfficeCanvasProps> = ({
  state,
  selectedEmployeeId,
  onSelectEmployee,
  onSelectDivision,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<WorkspaceState>(state);
  const selectedRef = useRef<string | null>(selectedEmployeeId);
  const visualPositionsRef = useRef<Record<string, VisualEmployee>>({});
  const hoverEmployeeRef = useRef<string | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    selectedRef.current = selectedEmployeeId;
  }, [selectedEmployeeId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const renderFrame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      const dt = Math.min(rawDt, 0.05);
      lastTime = now;
      const timeSec = now / 1000;

      const current = stateRef.current;
      const selectedId = selectedRef.current;

      // Setup crisp DPR scaling
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = OFFICE_WORLD.width * dpr;
      const targetH = OFFICE_WORLD.height * dpr;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Base Office Floor (Warm Architectural Studio Parquet)
      ctx.fillStyle = '#F3F0EA';
      ctx.fillRect(0, 0, OFFICE_WORLD.width, OFFICE_WORLD.height);

      // Subtle parquet / architectural floor grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= OFFICE_WORLD.width; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, OFFICE_WORLD.height);
        ctx.stroke();
      }
      for (let gy = 0; gy <= OFFICE_WORLD.height; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(OFFICE_WORLD.width, gy);
        ctx.stroke();
      }

      // 2. Central Corridor Walkway Cross
      ctx.fillStyle = '#ECE7DF';
      ctx.fillRect(414, 16, 132, OFFICE_WORLD.height - 32);
      ctx.fillRect(16, 254, OFFICE_WORLD.width - 32, 32);

      // Dashed subtle workflow path lines linking rooms to hub
      ctx.save();
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
      ctx.lineWidth = 1.5;
      for (const divId of DIVISION_ORDER) {
        const rect = DIVISIONS[divId].roomRect;
        const rx = rect.x + rect.w / 2;
        const ry = rect.y + rect.h / 2;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(OFFICE_WORLD.hubCenter.x, OFFICE_WORLD.hubCenter.y);
        ctx.stroke();
      }
      ctx.restore();

      // 3. Draw 4 Division Rooms
      for (const divId of DIVISION_ORDER) {
        const div = DIVISIONS[divId];
        const { x, y, w, h } = div.roomRect;

        // Room slab
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1.5;
        drawRoundedRect(ctx, x, y, w, h, 14);
        ctx.fill();
        ctx.stroke();

        // Soft zone rug inside room
        ctx.fillStyle = div.softBgHex;
        ctx.globalAlpha = 0.45;
        drawRoundedRect(ctx, x + 14, y + 40, w - 28, h - 54, 10);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Division header inside room
        ctx.fillStyle = div.accentHex;
        drawRoundedRect(ctx, x + 16, y + 14, 10, 10, 3);
        ctx.fill();

        ctx.font = '700 12.5px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#0F172A';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(div.name, x + 32, y + 19);

        // Division live KPI right-aligned inside room header
        let divMetricText = '';
        if (divId === 'curation') {
          divMetricText = `Skor ${current.metrics.curation.qualityScore}/100`;
        } else if (divId === 'marketing') {
          divMetricText = `ROAS ${current.metrics.marketing.roas.toFixed(1).replace('.', ',')}x`;
        } else if (divId === 'transactions') {
          divMetricText = `QRIS ${current.metrics.transactions.qrisSuccessRate.toFixed(1).replace('.', ',')}%`;
        } else {
          divMetricText = `SLA ${current.metrics.support.avgResponseSeconds} dtk`;
        }
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillStyle = '#475569';
        ctx.textAlign = 'right';
        ctx.fillText(divMetricText, x + w - 16, y + 19);

        // Architectural props: wall whiteboard / dashboard strip on top inner wall
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        drawRoundedRect(ctx, x + w / 2 - 48, y + 36, 96, 12, 3);
        ctx.fill();
        ctx.stroke();

        // Tiny sparkline on wallboard
        ctx.strokeStyle = div.accentHex;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + w / 2 - 38, y + 44);
        ctx.lineTo(x + w / 2 - 18, y + 40);
        ctx.lineTo(x + w / 2, y + 43);
        ctx.lineTo(x + w / 2 + 18, y + 39);
        ctx.lineTo(x + w / 2 + 38, y + 41);
        ctx.stroke();

        // Corner plant placed cleanly at outer bottom corner of every room
        const plantX = divId === 'curation' || divId === 'transactions' ? x + 28 : x + w - 28;
        const plantY = y + h - 24;
        drawPlant(ctx, plantX, plantY);
      }

      // 4. Central Collaboration Hub ("Ruang Kolaborasi")
      const hc = OFFICE_WORLD.hubCenter;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(hc.x, hc.y, OFFICE_WORLD.hubRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner timber conference table
      ctx.fillStyle = '#F5EFE6';
      ctx.strokeStyle = '#D6C7B2';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(hc.x, hc.y, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle animated collaboration ring when anyone is collaborating
      const someoneCollaborating = current.employees.some(
        (e) => e.activity === 'collaborating' || e.activity === 'walking_to_hub'
      );
      if (someoneCollaborating && current.isRunning) {
        ctx.save();
        ctx.strokeStyle = '#059669';
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.arc(hc.x, hc.y, 48, timeSec * 0.7, timeSec * 0.7 + Math.PI * 1.5);
        ctx.stroke();
        ctx.restore();
      }

      // Hub center label
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#0F172A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('HUB', hc.x, hc.y - 6);
      ctx.font = '600 9px "DM Sans", sans-serif';
      ctx.fillStyle = '#64748B';
      ctx.fillText('KOLABORASI', hc.x, hc.y + 6);

      // Decorative plants flanking hub corridor
      drawPlant(ctx, 434, 48);
      drawPlant(ctx, 526, 492);

      // 5. Draw Desks for all 8 employees
      for (const emp of current.employees) {
        drawDesk(
          ctx,
          emp.deskPos.x,
          emp.deskPos.y,
          DIVISIONS[emp.division].accentHex,
          emp.activity === 'working' && current.isRunning,
          timeSec
        );
      }

      // 6. Draw Handoff Deliverable Packets traveling between divisions
      for (const pkt of current.handoffs) {
        const t = Math.min(1, Math.max(0, pkt.progress));
        const px = pkt.startPos.x + (pkt.endPos.x - pkt.startPos.x) * t;
        const py =
          pkt.startPos.y +
          (pkt.endPos.y - pkt.startPos.y) * t -
          Math.sin(t * Math.PI) * 26;

        // Trail
        ctx.strokeStyle = pkt.color;
        ctx.globalAlpha = 0.25;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pkt.startPos.x, pkt.startPos.y);
        ctx.quadraticCurveTo(
          (pkt.startPos.x + pkt.endPos.x) / 2,
          (pkt.startPos.y + pkt.endPos.y) / 2 - 42,
          px,
          py
        );
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Document packet icon
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = pkt.color;
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, px - 10, py - 8, 20, 16, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = pkt.color;
        ctx.fillRect(px - 6, py - 3, 12, 2);
        ctx.fillRect(px - 6, py + 1, 8, 2);
      }

      // 7. Smoothly interpolate visual positions and draw employees sorted by Y (depth order)
      const sortedEmployees = [...current.employees].sort((a, b) => a.pos.y - b.pos.y);

      for (const emp of sortedEmployees) {
        let vis = visualPositionsRef.current[emp.id];
        if (!vis) {
          vis = { x: emp.pos.x, y: emp.pos.y, bobPhase: 0 };
          visualPositionsRef.current[emp.id] = vis;
        }
        const lerpAlpha = 1 - Math.exp(-dt * 10);
        const dx = emp.pos.x - vis.x;
        const dy = emp.pos.y - vis.y;
        const moved = Math.hypot(dx * lerpAlpha, dy * lerpAlpha);
        vis.x += dx * lerpAlpha;
        vis.y += dy * lerpAlpha;
        if (moved > 0.1) {
          vis.bobPhase += moved * 0.22;
        }

        drawEmployeeSprite(
          ctx,
          emp,
          vis.x,
          vis.y,
          vis.bobPhase,
          emp.id === selectedId || emp.id === hoverEmployeeRef.current,
          timeSec
        );
      }

      // 8. Draw active non-overlapping speech bubbles on top layer (max 2 at once)
      const speakingCandidates = [...sortedEmployees]
        .filter((emp) => emp.speechBubble && emp.speechTimer > 0)
        .sort((a, b) => {
          if (a.id === selectedId) return -1;
          if (b.id === selectedId) return 1;
          return b.speechTimer - a.speechTimer;
        });

      const placedBubbles: Point[] = [];
      for (const emp of speakingCandidates) {
        if (placedBubbles.length >= 2) break;
        const vis = visualPositionsRef.current[emp.id] ?? { x: emp.pos.x, y: emp.pos.y };
        const collides = placedBubbles.some(
          (p) => Math.abs(p.x - vis.x) < 175 && Math.abs(p.y - vis.y) < 52
        );
        if (collides) continue;
        placedBubbles.push({ x: vis.x, y: vis.y });
        drawSpeechBubble(
          ctx,
          vis.x,
          vis.y,
          emp.speechBubble!,
          DIVISIONS[emp.division].accentHex
        );
      }

      ctx.restore();
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const screenToWorld = (clientX: number, clientY: number): Point | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * OFFICE_WORLD.width,
      y: ((clientY - rect.top) / rect.height) * OFFICE_WORLD.height,
    };
  };

  const findEmployeeAt = (pt: Point): Employee | undefined => {
    return stateRef.current.employees.find((emp) => {
      const vis = visualPositionsRef.current[emp.id] ?? emp.pos;
      return Math.hypot(pt.x - vis.x, pt.y - (vis.y - 4)) <= 28;
    });
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = screenToWorld(e.clientX, e.clientY);
    if (!pt) return;

    const hitEmp = findEmployeeAt(pt);
    if (hitEmp) {
      onSelectEmployee(hitEmp.id);
      return;
    }

    // Check if user clicked inside a division room
    for (const divId of DIVISION_ORDER) {
      const r = DIVISIONS[divId].roomRect;
      if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h) {
        onSelectDivision?.(divId);
        const lead = stateRef.current.employees.find((emp) => emp.division === divId);
        if (lead) {
          onSelectEmployee(lead.id);
        }
        return;
      }
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = screenToWorld(e.clientX, e.clientY);
    if (!pt) return;
    const hit = findEmployeeAt(pt);
    hoverEmployeeRef.current = hit ? hit.id : null;
    if (canvasRef.current) {
      canvasRef.current.style.cursor = hit ? 'pointer' : 'default';
    }
  };

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-slate-200 bg-[#F3F0EA]">
      <canvas
        ref={canvasRef}
        data-testid="office-canvas"
        data-running={state.isRunning ? 'true' : 'false'}
        onClick={handleClick}
        onMouseMove={handleMouseMove}
        aria-label="Denah Kantor Virtual Interaktif Tim Karyawan AI KantorLynk"
        className="block w-full aspect-[16/9] select-none"
      />
    </div>
  );
};
