import { Point, Zone } from './types';

const GRID_SIZE = 20;

function heuristic(a: Point, b: Point) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function toKey(p: Point) {
  return `${p.x},${p.y}`;
}

export function snapToGrid(p: Point): Point {
  return {
    x: Math.round(p.x / GRID_SIZE) * GRID_SIZE,
    y: Math.round(p.y / GRID_SIZE) * GRID_SIZE,
  };
}

function getNodeCost(p: Point, zones: Zone[], excludeIds: string[] = []): number {
  for (const zone of zones) {
    if (excludeIds.includes(zone.id)) continue;
    if (
      p.x >= zone.rect.x && p.x <= zone.rect.x + zone.rect.width &&
      p.y >= zone.rect.y && p.y <= zone.rect.y + zone.rect.height
    ) {
      if (zone.status === 'danger') return 500;
      if (zone.status === 'warning') return 8;
      return 1;
    }
  }
  return 1;
}

export function findPath(
  start: Point,
  end: Point,
  zones: Zone[],
  canvasWidth: number,
  canvasHeight: number,
  excludeIds: string[] = []
): Point[] | null {
  const snappedStart = snapToGrid(start);
  const snappedEnd = snapToGrid(end);

  const openSet = [snappedStart];
  const closedSet = new Set<string>();
  const cameFrom: Record<string, Point> = {};
  const gScore: Record<string, number> = { [toKey(snappedStart)]: 0 };
  const fScore: Record<string, number> = { [toKey(snappedStart)]: heuristic(snappedStart, snappedEnd) };

  let attempts = 0;
  const MAX_ATTEMPTS = 20000;

  while (openSet.length > 0 && attempts < MAX_ATTEMPTS) {
    attempts++;

    let minIndex = 0;
    let minF = fScore[toKey(openSet[0])] ?? Infinity;
    for (let i = 1; i < openSet.length; i++) {
      const f = fScore[toKey(openSet[i])] ?? Infinity;
      if (f < minF) { minF = f; minIndex = i; }
    }

    const current = openSet[minIndex];

    if (Math.abs(current.x - snappedEnd.x) <= GRID_SIZE && Math.abs(current.y - snappedEnd.y) <= GRID_SIZE) {
      const path = [snappedEnd];
      let c = current;
      while (cameFrom[toKey(c)]) { path.unshift(c); c = cameFrom[toKey(c)]; }
      path.unshift(snappedStart);
      return path;
    }

    openSet.splice(minIndex, 1);
    if (closedSet.has(toKey(current))) continue;
    closedSet.add(toKey(current));

    const neighbors = [
      { x: current.x + GRID_SIZE, y: current.y },
      { x: current.x - GRID_SIZE, y: current.y },
      { x: current.x, y: current.y + GRID_SIZE },
      { x: current.x, y: current.y - GRID_SIZE },
    ];

    for (const neighbor of neighbors) {
      if (neighbor.x < 0 || neighbor.x > canvasWidth || neighbor.y < 0 || neighbor.y > canvasHeight) continue;
      if (closedSet.has(toKey(neighbor))) continue;

      const cost = getNodeCost(neighbor, zones, excludeIds);
      const tentativeG = (gScore[toKey(current)] ?? Infinity) + cost;
      const nKey = toKey(neighbor);

      if (tentativeG < (gScore[nKey] ?? Infinity)) {
        cameFrom[nKey] = current;
        gScore[nKey] = tentativeG;
        fScore[nKey] = tentativeG + heuristic(neighbor, snappedEnd);
        if (!closedSet.has(nKey)) openSet.push(neighbor);
      }
    }
  }

  return null;
}

function getCenter(zone: Zone): Point {
  return {
    x: zone.rect.x + zone.rect.width / 2,
    y: zone.rect.y + zone.rect.height / 2,
  };
}

function dist(a: Point, b: Point) {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

export interface SmartRoute {
  fromId: string
  toId: string
  path: Point[]
  type: 'redistribute' | 'slow_inflow' | 'stagger_exit' | 'evacuate'
  label: string
  color: string
  dashed: boolean
}

/**
 * Smart route computation based on zone type + density.
 * Does NOT hardcode zone names — works for any blueprint.
 */
export function computeSmartRoutes(
  zones: Zone[],
  canvasWidth: number,
  canvasHeight: number
): SmartRoute[] {
  const routes: SmartRoute[] = []

  const dangerZones = zones.filter(z => z.status === 'danger')
  const warningZones = zones.filter(z => z.status === 'warning')
  const safeZones = zones.filter(z => z.status === 'safe')
  const allOverloaded = zones.length > 0 && safeZones.length === 0

  // EMERGENCY: everything is danger — route to exits
  if (allOverloaded) {
    const exitZones = zones.filter(z => z.type === 'exit')
    for (const dz of dangerZones) {
      const dzCenter = getCenter(dz)
      const nearestExit = exitZones
        .filter(e => e.id !== dz.id)
        .sort((a, b) => dist(dzCenter, getCenter(a)) - dist(dzCenter, getCenter(b)))[0]

      if (!nearestExit) continue
      const path = findPath(dzCenter, getCenter(nearestExit), zones, canvasWidth, canvasHeight, [dz.id, nearestExit.id])
      if (path) {
        routes.push({
          fromId: dz.id,
          toId: nearestExit.id,
          path,
          type: 'evacuate',
          label: 'EVACUATE',
          color: '#ff453a',
          dashed: false,
        })
      }
    }
    return routes
  }

  // DANGER zones — redistribute to nearby safe NON-EXIT zones
  for (const dz of dangerZones) {
    const dzCenter = getCenter(dz)
    const fillPct = Math.round((dz.currentCount / dz.capacity) * 100)

    if (dz.type === 'entrance') {
      // Entrance overcrowded — spread to nearby normal zones, NOT exits
      const targets = safeZones
        .filter(z => z.type === 'normal')
        .map(z => ({ zone: z, d: dist(dzCenter, getCenter(z)), spare: z.capacity - z.currentCount }))
        .filter(t => t.d < 600)
        .sort((a, b) => b.spare - a.spare)
        .slice(0, 2) // up to 2 redirect targets

      for (const target of targets) {
        const path = findPath(dzCenter, getCenter(target.zone), zones, canvasWidth, canvasHeight, [dz.id, target.zone.id])
        if (path) {
          routes.push({
            fromId: dz.id,
            toId: target.zone.id,
            path,
            type: 'slow_inflow',
            label: `Spread arrivals · ${target.spare} spare`,
            color: '#ff9500',
            dashed: true,
          })
        }
      }

    } else if (dz.type === 'normal') {
      // Normal zone overcrowded — redistribute to other normal safe zones first
      const normalTargets = safeZones
        .filter(z => z.type === 'normal' && z.id !== dz.id)
        .map(z => ({ zone: z, d: dist(dzCenter, getCenter(z)), spare: z.capacity - z.currentCount }))
        .filter(t => t.d < 600)
        .sort((a, b) => b.spare - a.spare)
        .slice(0, 2)

      if (normalTargets.length > 0) {
        for (const target of normalTargets) {
          const path = findPath(dzCenter, getCenter(target.zone), zones, canvasWidth, canvasHeight, [dz.id, target.zone.id])
          if (path) {
            routes.push({
              fromId: dz.id,
              toId: target.zone.id,
              path,
              type: 'redistribute',
              label: `Redistribute · ${target.spare} spare`,
              color: '#0070f3',
              dashed: false,
            })
          }
        }
      } else {
        // No normal zones — now allow exit routing
        const exitTargets = safeZones
          .filter(z => z.type === 'exit')
          .map(z => ({ zone: z, d: dist(dzCenter, getCenter(z)) }))
          .filter(t => t.d < 600)
          .sort((a, b) => a.d - b.d)
          .slice(0, 1)

        for (const target of exitTargets) {
          const path = findPath(dzCenter, getCenter(target.zone), zones, canvasWidth, canvasHeight, [dz.id, target.zone.id])
          if (path) {
            routes.push({
              fromId: dz.id,
              toId: target.zone.id,
              path,
              type: 'redistribute',
              label: `Move to exit · ${fillPct}% full`,
              color: '#0070f3',
              dashed: false,
            })
          }
        }
      }

    } else if (dz.type === 'exit') {
      // Exit bottleneck — pull crowd back into nearby normal zones to stagger
      const normalTargets = safeZones
        .filter(z => z.type === 'normal')
        .map(z => ({ zone: z, d: dist(dzCenter, getCenter(z)) }))
        .filter(t => t.d < 600)
        .sort((a, b) => a.d - b.d)
        .slice(0, 1)

      for (const target of normalTargets) {
        const path = findPath(getCenter(target.zone), dzCenter, zones, canvasWidth, canvasHeight, [dz.id, target.zone.id])
        if (path) {
          routes.push({
            fromId: target.zone.id,
            toId: dz.id,
            path,
            type: 'stagger_exit',
            label: `Stagger exit · hold queue`,
            color: '#00dfd8',
            dashed: true,
          })
        }
      }
    }
  }

  // WARNING zones — preemptive slow arrows
  for (const wz of warningZones) {
    const wzCenter = getCenter(wz)

    if (wz.type === 'entrance') {
      // Entrance warning — preemptively spread to normal zones
      const targets = safeZones
        .filter(z => z.type === 'normal')
        .map(z => ({ zone: z, d: dist(wzCenter, getCenter(z)), spare: z.capacity - z.currentCount }))
        .filter(t => t.d < 600)
        .sort((a, b) => b.spare - a.spare)
        .slice(0, 1)

      for (const target of targets) {
        const path = findPath(wzCenter, getCenter(target.zone), zones, canvasWidth, canvasHeight, [wz.id, target.zone.id])
        if (path) {
          routes.push({
            fromId: wz.id,
            toId: target.zone.id,
            path,
            type: 'slow_inflow',
            label: `Preemptive divert · ${target.spare} spare`,
            color: '#ffd60a',
            dashed: true,
          })
        }
      }
    } else if (wz.type === 'normal') {
      // Normal warning — suggest nearby safe zone
      const targets = safeZones
        .filter(z => z.type === 'normal' && z.id !== wz.id)
        .map(z => ({ zone: z, d: dist(wzCenter, getCenter(z)), spare: z.capacity - z.currentCount }))
        .filter(t => t.d < 600)
        .sort((a, b) => b.spare - a.spare)
        .slice(0, 1)

      for (const target of targets) {
        const path = findPath(wzCenter, getCenter(target.zone), zones, canvasWidth, canvasHeight, [wz.id, target.zone.id])
        if (path) {
          routes.push({
            fromId: wz.id,
            toId: target.zone.id,
            path,
            type: 'redistribute',
            label: `Early divert · ${target.spare} spare`,
            color: '#ffd60a',
            dashed: true,
          })
        }
      }
    }
  }

  return routes
}