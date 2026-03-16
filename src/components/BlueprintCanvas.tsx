"use client";

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { UploadCloud, Layers, Trash2 } from 'lucide-react';
import { Zone, Point, FlowLink, AIRecommendation } from '@/lib/types';
import { computeAllRoutes } from '@/lib/pathfinding';
import { buildFlowLinks } from '@/lib/crowdAI';

interface BlueprintCanvasProps {
  zones: Zone[];
  onZonesChange?: (zones: Zone[]) => void;
  showRoutes?: boolean;
  recommendations?: AIRecommendation[];
  haltedZoneIds?: Set<string>;
}

export default function BlueprintCanvas({ zones, onZonesChange, showRoutes = false, recommendations = [], haltedZoneIds = new Set() }: BlueprintCanvasProps) {
  const [image, setImage] = useState<string | null>(null);
  const [internalZones, setInternalZones] = useState<Zone[]>(zones);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  const [currentRect, setCurrentRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  // Handle Image Upload
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const src = event.target?.result as string;
      setImage(src);
      // Pre-load and cache
      const img = new Image();
      img.src = src;
      img.onload = () => { loadedImageRef.current = img; };
    };
    reader.readAsDataURL(file);
  };

  // Zone drawing handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!image) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    setIsDrawing(true);
    setStartPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!image || !isDrawing) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    setCurrentRect({
      x: Math.min(startPos.x, cx),
      y: Math.min(startPos.y, cy),
      w: Math.abs(cx - startPos.x),
      h: Math.abs(cy - startPos.y),
    });
  };

  const handleMouseUp = () => {
    if (!isDrawing) return;
    if (!currentRect || currentRect.w < 20 || currentRect.h < 20) {
      setIsDrawing(false);
      setCurrentRect(null);
      return;
    }
    const newZone: Zone = {
      id: `zone-${Date.now()}`,
      name: `Zone ${String.fromCharCode(65 + internalZones.length)}`,
      type: internalZones.length === 0 ? 'entrance' : 'normal',
      rect: { x: currentRect.x, y: currentRect.y, width: currentRect.w, height: currentRect.h },
      capacity: Math.floor((currentRect.w * currentRect.h) / 100),
      currentCount: 0,
      status: 'safe',
    };
    const updated = [...internalZones, newZone];
    setInternalZones(updated);
    onZonesChange?.(updated);
    setIsDrawing(false);
    setCurrentRect(null);
  };

  // Sync zones from parent
  useEffect(() => {
    setInternalZones(zones);
  }, [zones]);

  // --- Canvas rendering ---
  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = container.getBoundingClientRect();
    if (canvas.width !== Math.floor(width) || canvas.height !== Math.floor(height)) {
      canvas.width = Math.floor(width);
      canvas.height = Math.floor(height);
    }
    ctx.clearRect(0, 0, width, height);

    const img = loadedImageRef.current;
    if (img) {
      const scale = Math.min(width / img.width, height / img.height);
      const ix = (width - img.width * scale) / 2;
      const iy = (height - img.height * scale) / 2;
      ctx.drawImage(img, ix, iy, img.width * scale, img.height * scale);
    }

    // Draw zones
    internalZones.forEach(zone => {
      drawZone(ctx, zone);
      // Logic for interactions could go here if needed
    });

    // Draw current drag rect
    if (currentRect) {
      ctx.strokeStyle = '#00dfd8';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(currentRect.x, currentRect.y, currentRect.w, currentRect.h);
      ctx.fillStyle = 'rgba(0, 223, 216, 0.15)';
      ctx.fillRect(currentRect.x, currentRect.y, currentRect.w, currentRect.h);
      ctx.setLineDash([]);
    }

    // Draw AI routes
    if (showRoutes && internalZones.length >= 2) {
      const links = buildFlowLinks(internalZones);
      drawFlowLinks(ctx, links, haltedZoneIds);

      // Compute and draw actual pathfinding routes
      const routes = computeAllRoutes(internalZones, canvas.width, canvas.height);
      routes.forEach(route => {
        const fromZone = internalZones.find(z => z.id === route.fromId);
        const toZone = internalZones.find(z => z.id === route.toId);
        const avgFill = fromZone && toZone
          ? ((fromZone.currentCount / fromZone.capacity) + (toZone.currentCount / toZone.capacity)) / 2
          : 0;

        const isHalted = haltedZoneIds.has(route.fromId) || haltedZoneIds.has(route.toId);
        drawRoute(ctx, route.path, avgFill, isHalted);
      });
    }

    // Draw suggested zones from AI recommendations
    const createRecs = recommendations.filter(r => r.type === 'create_zone' && r.suggestedZoneRect);
    createRecs.forEach(rec => {
      if (!rec.suggestedZoneRect) return;
      const sr = rec.suggestedZoneRect;
      ctx.setLineDash([8, 4]);
      ctx.strokeStyle = '#00dfd8';
      ctx.lineWidth = 2;
      ctx.strokeRect(sr.x, sr.y, sr.width, sr.height);
      ctx.fillStyle = 'rgba(0, 223, 216, 0.08)';
      ctx.fillRect(sr.x, sr.y, sr.width, sr.height);

      // Label
      ctx.setLineDash([]);
      ctx.fillStyle = '#00dfd8';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('AI Suggested Zone', sr.x + 4, sr.y - 6);
    });

    // Draw diversion arrows
    const divertRecs = recommendations.filter(r => r.type === 'divert_crowd' && r.divertToZoneId);
    divertRecs.forEach(rec => {
      const fromZone = internalZones.find(z => z.id === rec.targetZoneId);
      const toZone = internalZones.find(z => z.id === rec.divertToZoneId);
      if (!fromZone || !toZone) return;
      const fc = { x: fromZone.rect.x + fromZone.rect.width / 2, y: fromZone.rect.y + fromZone.rect.height / 2 };
      const tc = { x: toZone.rect.x + toZone.rect.width / 2, y: toZone.rect.y + toZone.rect.height / 2 };

      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#ffd60a';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#ffd60a';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(fc.x, fc.y);
      ctx.lineTo(tc.x, tc.y);
      ctx.stroke();

      // Arrowhead
      const angle = Math.atan2(tc.y - fc.y, tc.x - fc.x);
      ctx.shadowBlur = 0;
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffd60a';
      ctx.beginPath();
      ctx.moveTo(tc.x, tc.y);
      ctx.lineTo(tc.x - 12 * Math.cos(angle - 0.4), tc.y - 12 * Math.sin(angle - 0.4));
      ctx.lineTo(tc.x - 12 * Math.cos(angle + 0.4), tc.y - 12 * Math.sin(angle + 0.4));
      ctx.closePath();
      ctx.fill();

      // Label
      const mx = (fc.x + tc.x) / 2;
      const my = (fc.y + tc.y) / 2;
      ctx.fillStyle = '#ffd60a';
      ctx.font = 'bold 9px sans-serif';
      ctx.fillText('DIVERT', mx - 18, my - 8);
    });
  }, [internalZones, currentRect, showRoutes, recommendations, haltedZoneIds]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  // Also redraw when image loads
  useEffect(() => {
    if (!image) return;
    const img = new Image();
    img.src = image;
    img.onload = () => {
      loadedImageRef.current = img;
      drawCanvas();
    };
  }, [image, drawCanvas]);

  return (
    <div className="w-full h-full flex flex-col items-center justify-center relative bg-[#050510]" ref={containerRef}>
      {!image && (
        <div className="flex flex-col items-center justify-center gap-4 animate-in fade-in duration-500">
          <div className="w-20 h-20 rounded-2xl glass flex items-center justify-center border-accent/30 shadow-[0_0_30px_rgba(0,223,216,0.1)]">
            <UploadCloud className="w-10 h-10 text-accent mb-2" />
          </div>
          <h2 className="text-xl font-medium tracking-tight mt-2">Upload Venue Blueprint</h2>
          <p className="text-foreground/50 text-sm max-w-sm text-center">
            Select a floor plan image (PNG/JPEG) to initialize the SmartRoute mapping engine.
          </p>
          <input type="file" accept="image/png, image/jpeg" className="hidden" ref={fileInputRef} onChange={handleImageUpload} />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 px-6 py-2.5 rounded-full bg-primary hover:bg-primary/90 text-white font-medium transition-all shadow-[0_0_20px_rgba(0,112,243,0.3)] hover:shadow-[0_0_30px_rgba(0,112,243,0.5)] transform hover:-translate-y-0.5"
          >
            Browse Files
          </button>
        </div>
      )}

      {image && (
        <div className="absolute inset-0 w-full h-full cursor-crosshair">
          <canvas
            ref={canvasRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            className="w-full h-full"
          />

          {/* Canvas toolbar */}
          <div className="absolute top-4 left-4 z-10 glass px-2 py-1.5 rounded-xl text-sm border-accent/20 flex gap-2">
            <div className="px-3 py-1.5 rounded-lg flex items-center gap-2 bg-accent/20 text-accent font-medium">
              <Layers className="w-4 h-4" /> Map Zones
            </div>
            {showRoutes && (
              <div className="px-3 py-1.5 rounded-lg flex items-center gap-2 bg-primary/20 text-primary font-medium">
                AI Routes Active
              </div>
            )}
          </div>

          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 glass px-5 py-2 rounded-full text-xs text-foreground/80 flex items-center gap-2 shadow-xl">
            <div className="w-2 h-2 rounded-full animate-pulse-slow bg-accent" />
            {showRoutes ? 'AI-generated routes and flow analysis active. Right-click labels to toggle roles.' : 'Click and drag to define crowd monitoring zones.'}
          </div>

          <div className="absolute top-4 right-4 z-10 flex gap-2">
            <button
              onClick={() => { setInternalZones([]); onZonesChange?.([]); }}
              className="glass px-3 py-1.5 rounded-lg text-xs hover:bg-danger/20 hover:text-danger hover:border-danger/50 transition-colors"
            >
              <Trash2 className="w-3 h-3 inline mr-1" /> Clear Zones
            </button>
          </div>

          {/* Invisible click overlay for zone labels to toggle types */}
          <div className="absolute inset-0 pointer-events-none">
             {internalZones.map(zone => (
               <button
                 key={zone.id}
                 style={{ 
                   pointerEvents: 'auto',
                   position: 'absolute', 
                   left: zone.rect.x, 
                   top: zone.rect.y - 24, 
                   width: Math.max(70, zone.name.length * 8 + 16), 
                   height: 20,
                   opacity: 0
                 }}
                 onClick={(e) => {
                    e.stopPropagation();
                    const nextType: Zone['type'] = 
                      zone.type === 'entrance' ? 'normal' : 
                      zone.type === 'normal' ? 'exit' : 'entrance';
                    const updated = internalZones.map(z => z.id === zone.id ? { ...z, type: nextType } : z);
                    setInternalZones(updated);
                    onZonesChange?.(updated);
                 }}
                 title="Click to toggle: Entrance -> Normal -> Exit"
               />
             ))}
          </div>
        </div>
      )}
    </div>
  );
}

// --- Drawing helpers ---

function drawZone(ctx: CanvasRenderingContext2D, zone: Zone) {
  let color = 'rgba(50, 215, 75, 0.35)';
  let stroke = '#32d74b';
  if (zone.status === 'warning') { color = 'rgba(255, 214, 10, 0.35)'; stroke = '#ffd60a'; }
  else if (zone.status === 'danger') { color = 'rgba(255, 69, 58, 0.45)'; stroke = '#ff453a'; }

  ctx.fillStyle = color;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.fillRect(zone.rect.x, zone.rect.y, zone.rect.width, zone.rect.height);
  ctx.strokeRect(zone.rect.x, zone.rect.y, zone.rect.width, zone.rect.height);

  // Label pill
  ctx.beginPath();
  ctx.fillStyle = stroke;
  ctx.roundRect(zone.rect.x, zone.rect.y - 24, Math.max(70, zone.name.length * 8 + 16), 20, 4);
  ctx.fill();

  ctx.fillStyle = '#000';
  ctx.font = 'bold 9px sans-serif';
  ctx.fillText(zone.name, zone.rect.x + 6, zone.rect.y - 12);
  
  // Icon/Indicator for type
  ctx.font = '8px sans-serif';
  const typeText = zone.type.toUpperCase();
  ctx.fillText(typeText, zone.rect.x + 6, zone.rect.y - 4);

  // Fill percentage text inside zone
  const fillPct = zone.capacity > 0 ? Math.round((zone.currentCount / zone.capacity) * 100) : 0;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${fillPct}%`, zone.rect.x + zone.rect.width / 2, zone.rect.y + zone.rect.height / 2 + 5);
  ctx.textAlign = 'start';
}

function drawFlowLinks(ctx: CanvasRenderingContext2D, links: FlowLink[], haltedZoneIds: Set<string>) {
  links.forEach(link => {
    const isHalted = haltedZoneIds.has(link.from) || haltedZoneIds.has(link.to);
    
    const colors: Record<string, string> = {
      low: 'rgba(50,215,75,0.3)',
      medium: 'rgba(255,214,10,0.4)',
      high: 'rgba(255,149,0,0.5)',
      critical: 'rgba(255,69,58,0.6)',
    };
    ctx.strokeStyle = isHalted ? 'rgba(255, 69, 58, 0.8)' : (colors[link.congestionLevel] || colors.low);
    ctx.lineWidth = isHalted ? 4 : (link.congestionLevel === 'critical' ? 3 : 2);
    ctx.setLineDash(isHalted ? [10, 5] : [4, 6]);
    ctx.beginPath();
    ctx.moveTo(link.fromCenter.x, link.fromCenter.y);
    ctx.lineTo(link.toCenter.x, link.toCenter.y);
    ctx.stroke();

    if (isHalted) {
      const mx = (link.fromCenter.x + link.toCenter.x) / 2;
      const my = (link.fromCenter.y + link.toCenter.y) / 2;
      ctx.fillStyle = '#ff453a';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('HALTED', mx - 20, my - 5);
    }
    ctx.setLineDash([]);
  });
}

function drawRoute(ctx: CanvasRenderingContext2D, path: Point[], avgFill: number, isHalted: boolean) {
  if (path.length < 2) return;

  let color = isHalted ? '#ff453a' : '#0070f3';
  if (avgFill >= 0.8) color = '#ff453a';
  else if (avgFill >= 0.5) color = '#ffd60a';
  else if (avgFill >= 0.3) color = '#00dfd8';

  ctx.beginPath();
  ctx.moveTo(path[0].x, path[0].y);
  for (let i = 1; i < path.length; i++) {
    ctx.lineTo(path[i].x, path[i].y);
  }
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = color;
  ctx.lineWidth = isHalted ? 4 : 3;
  ctx.setLineDash(isHalted ? [12, 8] : []);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.setLineDash([]);

  // Inner white line
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
}
