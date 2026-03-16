import { Point, Zone } from './types';

// Manhattan Distance heuristic
function heuristic(a: Point, b: Point) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function toKey(p: Point) {
  return `${p.x},${p.y}`;
}

const GRID_SIZE = 20;
const DIAGONAL_COST = 1.414;

export function snapToGrid(p: Point): Point {
  return {
    x: Math.round(p.x / GRID_SIZE) * GRID_SIZE,
    y: Math.round(p.y / GRID_SIZE) * GRID_SIZE,
  };
}

/**
 * A* pathfinding with 8-directional movement.
 * Danger zones have very high cost (avoids but doesn't hard-block).
 */
export function findPath(
  start: Point,
  end: Point,
  zones: Zone[],
  canvasWidth: number,
  canvasHeight: number
): Point[] | null {
  const snappedStart = snapToGrid(start);
  const snappedEnd = snapToGrid(end);

  const openSet = [snappedStart];
  const closedSet = new Set<string>();
  const cameFrom: Record<string, Point> = {};

  const gScore: Record<string, number> = {};
  gScore[toKey(snappedStart)] = 0;

  const fScore: Record<string, number> = {};
  fScore[toKey(snappedStart)] = heuristic(snappedStart, snappedEnd);

  const getNodeCost = (p: Point) => {
    for (const zone of zones) {
      if (
        p.x >= zone.rect.x && p.x <= zone.rect.x + zone.rect.width &&
        p.y >= zone.rect.y && p.y <= zone.rect.y + zone.rect.height
      ) {
        if (zone.status === 'danger') return 500; // Very high but passable
        if (zone.status === 'warning') return 8;
        return 1;
      }
    }
    return 1;
  };

  let attempts = 0;
  const MAX_ATTEMPTS = 20000;

  while (openSet.length > 0 && attempts < MAX_ATTEMPTS) {
    attempts++;

    // Find node with lowest fScore
    let current = openSet[0];
    let minF = fScore[toKey(current)] ?? Infinity;
    let minIndex = 0;

    for (let i = 1; i < openSet.length; i++) {
      const f = fScore[toKey(openSet[i])] ?? Infinity;
      if (f < minF) {
        minF = f;
        current = openSet[i];
        minIndex = i;
      }
    }

    // Reached end?
    if (Math.abs(current.x - snappedEnd.x) <= GRID_SIZE && Math.abs(current.y - snappedEnd.y) <= GRID_SIZE) {
      const path = [snappedEnd];
      let c = current;
      while (cameFrom[toKey(c)]) {
        path.unshift(c);
        c = cameFrom[toKey(c)];
      }
      path.unshift(snappedStart);
      return path;
    }

    openSet.splice(minIndex, 1);

    if (closedSet.has(toKey(current))) continue;
    closedSet.add(toKey(current));

    // 8-directional neighbors
    const neighbors: { point: Point; moveCost: number }[] = [
      { point: { x: current.x + GRID_SIZE, y: current.y }, moveCost: 1 },
      { point: { x: current.x - GRID_SIZE, y: current.y }, moveCost: 1 },
      { point: { x: current.x, y: current.y + GRID_SIZE }, moveCost: 1 },
      { point: { x: current.x, y: current.y - GRID_SIZE }, moveCost: 1 },
      { point: { x: current.x + GRID_SIZE, y: current.y + GRID_SIZE }, moveCost: DIAGONAL_COST },
      { point: { x: current.x - GRID_SIZE, y: current.y + GRID_SIZE }, moveCost: DIAGONAL_COST },
      { point: { x: current.x + GRID_SIZE, y: current.y - GRID_SIZE }, moveCost: DIAGONAL_COST },
      { point: { x: current.x - GRID_SIZE, y: current.y - GRID_SIZE }, moveCost: DIAGONAL_COST },
    ];

    for (const { point: neighbor, moveCost } of neighbors) {
      if (neighbor.x < 0 || neighbor.x > canvasWidth || neighbor.y < 0 || neighbor.y > canvasHeight) continue;
      if (closedSet.has(toKey(neighbor))) continue;

      const nodeCost = getNodeCost(neighbor);
      const tentativeG = (gScore[toKey(current)] ?? Infinity) + nodeCost * moveCost;
      const neighborKey = toKey(neighbor);

      if (tentativeG < (gScore[neighborKey] ?? Infinity)) {
        cameFrom[neighborKey] = current;
        gScore[neighborKey] = tentativeG;
        fScore[neighborKey] = tentativeG + heuristic(neighbor, snappedEnd);
        if (!closedSet.has(neighborKey)) {
          openSet.push(neighbor);
        }
      }
    }
  }

  return null;
}

/**
 * Compute routes between all zone center pairs (for AI overlay).
 */
export function computeAllRoutes(
  zones: Zone[],
  canvasWidth: number,
  canvasHeight: number
): { fromId: string; toId: string; path: Point[] }[] {
  const routes: { fromId: string; toId: string; path: Point[] }[] = [];

  for (let i = 0; i < zones.length; i++) {
    for (let j = i + 1; j < zones.length; j++) {
      const centerA = {
        x: zones[i].rect.x + zones[i].rect.width / 2,
        y: zones[i].rect.y + zones[i].rect.height / 2,
      };
      const centerB = {
        x: zones[j].rect.x + zones[j].rect.width / 2,
        y: zones[j].rect.y + zones[j].rect.height / 2,
      };

      // Only route between nearby zones
      const dist = Math.sqrt((centerA.x - centerB.x) ** 2 + (centerA.y - centerB.y) ** 2);
      if (dist > 500) continue;

      const path = findPath(centerA, centerB, zones, canvasWidth, canvasHeight);
      if (path) {
        routes.push({ fromId: zones[i].id, toId: zones[j].id, path });
      }
    }
  }

  return routes;
}