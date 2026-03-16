import { Zone, Point, FlowLink, AIPrediction, AIRecommendation, RecommendationType } from './types';

// --- Zone Connectivity ---

function getZoneCenter(zone: Zone): Point {
  return {
    x: zone.rect.x + zone.rect.width / 2,
    y: zone.rect.y + zone.rect.height / 2,
  };
}

function distance(a: Point, b: Point): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

/**
 * Build a connectivity graph between zones based on proximity.
 * Two zones are "connected" if their centers are within a threshold distance.
 */
export function buildFlowLinks(zones: Zone[], proximityThreshold = 400): FlowLink[] {
  const links: FlowLink[] = [];

  for (let i = 0; i < zones.length; i++) {
    for (let j = i + 1; j < zones.length; j++) {
      const centerA = getZoneCenter(zones[i]);
      const centerB = getZoneCenter(zones[j]);
      const dist = distance(centerA, centerB);

      if (dist <= proximityThreshold) {
        const avgFill = ((zones[i].currentCount / zones[i].capacity) + (zones[j].currentCount / zones[j].capacity)) / 2;
        
        let congestionLevel: FlowLink['congestionLevel'] = 'low';
        if (avgFill >= 0.8) congestionLevel = 'critical';
        else if (avgFill >= 0.6) congestionLevel = 'high';
        else if (avgFill >= 0.35) congestionLevel = 'medium';

        // Simulate flow rate based on density difference
        const densityDiff = Math.abs(
          (zones[i].currentCount / zones[i].capacity) - (zones[j].currentCount / zones[j].capacity)
        );
        const flowRate = Math.round(densityDiff * 30 + Math.random() * 5);

        links.push({
          from: zones[i].id,
          to: zones[j].id,
          fromCenter: centerA,
          toCenter: centerB,
          congestionLevel,
          flowRate,
        });
      }
    }
  }

  return links;
}

// --- Time-to-Danger Prediction ---

// History tracker: stores last N density snapshots per zone
const densityHistory: Record<string, { time: number; count: number }[]> = {};
const HISTORY_WINDOW = 20; // keep last 20 snapshots

export function recordDensitySnapshot(zones: Zone[]) {
  const now = Date.now();
  for (const zone of zones) {
    if (!densityHistory[zone.id]) {
      densityHistory[zone.id] = [];
    }
    densityHistory[zone.id].push({ time: now, count: zone.currentCount });
    
    // Keep only last N entries
    if (densityHistory[zone.id].length > HISTORY_WINDOW) {
      densityHistory[zone.id] = densityHistory[zone.id].slice(-HISTORY_WINDOW);
    }
  }
}

function getRateOfChange(zoneId: string): number {
  const history = densityHistory[zoneId];
  if (!history || history.length < 2) return 0;

  const recent = history[history.length - 1];
  const older = history[Math.max(0, history.length - 5)];
  const timeDiffMin = (recent.time - older.time) / 60000; // ms → minutes

  if (timeDiffMin < 0.01) return 0; // too small interval
  return (recent.count - older.count) / timeDiffMin;
}

export function generatePredictions(zones: Zone[]): AIPrediction[] {
  return zones.map(zone => {
    const fillPercent = zone.capacity > 0 ? (zone.currentCount / zone.capacity) * 100 : 0;
    const rate = getRateOfChange(zone.id);
    
    let trend: AIPrediction['trend'] = 'stable';
    if (rate > 2) trend = 'rising';
    else if (rate < -2) trend = 'falling';

    // Predict time to warning (50% fill)
    let predictedTimeToWarning: number | null = null;
    if (fillPercent < 50 && rate > 0) {
      const remainingToWarning = (zone.capacity * 0.5) - zone.currentCount;
      predictedTimeToWarning = Math.round(remainingToWarning / rate);
    }

    // Predict time to danger (80% fill)
    let predictedTimeToDanger: number | null = null;
    if (fillPercent < 80 && rate > 0) {
      const remainingToDanger = (zone.capacity * 0.8) - zone.currentCount;
      predictedTimeToDanger = Math.round(remainingToDanger / rate);
    }

    return {
      zoneId: zone.id,
      zoneName: zone.name,
      currentFillPercent: Math.round(fillPercent),
      predictedTimeToWarning: predictedTimeToWarning && predictedTimeToWarning > 0 ? predictedTimeToWarning : null,
      predictedTimeToDanger: predictedTimeToDanger && predictedTimeToDanger > 0 ? predictedTimeToDanger : null,
      trend,
      rateOfChange: Math.round(rate * 10) / 10,
    };
  });
}

// --- Smart Recommendations ---

export function generateRecommendations(zones: Zone[], canvasWidth: number, canvasHeight: number): AIRecommendation[] {
  const recommendations: AIRecommendation[] = [];

  const dangerZones = zones.filter(z => z.status === 'danger');
  const warningZones = zones.filter(z => z.status === 'warning');
  const safeZones = zones.filter(z => z.status === 'safe');

  // For each danger zone, generate recommendations
  for (const dz of dangerZones) {
    const fillPct = Math.round((dz.currentCount / dz.capacity) * 100);

    // Find adjacent zones that could absorb crowd
    const dzCenter = getZoneCenter(dz);
    const nearbySafe = safeZones
      .map(sz => ({ zone: sz, dist: distance(dzCenter, getZoneCenter(sz)) }))
      .filter(s => s.dist < 500)
      .sort((a, b) => a.dist - b.dist);

    // Recommendation: Divert to nearest safe zone
    if (nearbySafe.length > 0) {
      const target = nearbySafe[0].zone;
      const spareCapacity = target.capacity - target.currentCount;
      recommendations.push({
        id: `rec-divert-${dz.id}-${Date.now()}`,
        type: 'divert_crowd',
        severity: 'critical',
        title: `Divert crowd from ${dz.name} → ${target.name}`,
        description: `${dz.name} is at ${fillPct}% capacity. Route overflow to ${target.name} which has ${spareCapacity} spare capacity.`,
        targetZoneId: dz.id,
        divertToZoneId: target.id,
      });
    }

    // Recommendation: Halt entry from connected zones or external
    if (dz.type === 'entrance') {
      recommendations.push({
        id: `rec-halt-ext-${dz.id}-${Date.now()}`,
        type: 'halt_entry',
        severity: 'critical',
        title: `Halt External Entry at ${dz.name}`,
        description: `${dz.name} (Entrance) is at ${fillPct}% capacity. Halt new visitor entry at the perimeter gates until density drops.`,
        targetZoneId: dz.id,
      });
    } else {
      // Find connected zones that flow INTO this danger zone
      const connectedZones = zones.filter(z => {
        if (z.id === dz.id) return false;
        const dist = distance(getZoneCenter(z), dzCenter);
        if (dist > 400) return false;
        
        // Logical flow check: cz -> dz
        // Entrances flow to Normal/Exit. Normal flows to Exit.
        if (z.type === 'entrance' && (dz.type === 'normal' || dz.type === 'exit')) return true;
        if (z.type === 'normal' && dz.type === 'exit') return true;
        
        // Bidirectional fallback if types are same (maybe they are just adjacent normal zones)
        if (z.type === dz.type) {
           // Use index as a tie-breaker for flow direction if types same
           const zIdx = zones.indexOf(z);
           const dzIdx = zones.indexOf(dz);
           return zIdx < dzIdx;
        }

        return false;
      });

      for (const cz of connectedZones) {
        if (cz.currentCount > cz.capacity * 0.2) {
          recommendations.push({
            id: `rec-halt-${cz.id}-${dz.id}-${Date.now()}`,
            type: 'halt_entry',
            severity: 'critical',
            title: `Halt entry: ${cz.name} → ${dz.name}`,
            description: `Block crowd flow from ${cz.name} into ${dz.name} (at ${fillPct}% capacity). Redirect ${cz.name} visitors to alternate routes.`,
            targetZoneId: dz.id,
          });
          break; // One halt recommendation per danger zone
        }
      }
    }

    // Recommendation: Create overflow zone if no safe zones nearby
    if (nearbySafe.length === 0) {
      const suggested = findFreeSpaceForZone(zones, canvasWidth, canvasHeight, dzCenter);
      if (suggested) {
        recommendations.push({
          id: `rec-create-${dz.id}-${Date.now()}`,
          type: 'create_zone',
          severity: 'warning',
          title: `Create overflow zone near ${dz.name}`,
          description: `No nearby zones with spare capacity. Suggest creating a new zone at position (${suggested.x}, ${suggested.y}) with dimensions ${suggested.width}×${suggested.height} to absorb overflow.`,
          targetZoneId: dz.id,
          suggestedZoneRect: suggested,
        });
      }
    }
  }

  // For warning zones, give early alerts
  for (const wz of warningZones) {
    const fillPct = Math.round((wz.currentCount / wz.capacity) * 100);
    const prediction = generatePredictions([wz])[0];
    
    if (prediction.predictedTimeToDanger && prediction.predictedTimeToDanger < 10) {
      recommendations.push({
        id: `rec-warn-${wz.id}-${Date.now()}`,
        type: 'divert_crowd',
        severity: 'warning',
        title: `${wz.name} approaching danger`,
        description: `${wz.name} is at ${fillPct}% and rising. Estimated ${prediction.predictedTimeToDanger} min to DANGER. Consider preemptive crowd diversion.`,
        targetZoneId: wz.id,
      });
    }
  }

  return recommendations;
}

// Find an empty space on the canvas for a suggested new zone
function findFreeSpaceForZone(
  zones: Zone[],
  canvasWidth: number,
  canvasHeight: number,
  nearPoint: Point
): { x: number; y: number; width: number; height: number } | null {
  const zoneW = 120;
  const zoneH = 80;

  // Try positions radiating outward from nearPoint
  const offsets = [
    { dx: 150, dy: 0 }, { dx: -150, dy: 0 },
    { dx: 0, dy: 120 }, { dx: 0, dy: -120 },
    { dx: 150, dy: 120 }, { dx: -150, dy: -120 },
  ];

  for (const offset of offsets) {
    const candidateX = nearPoint.x + offset.dx;
    const candidateY = nearPoint.y + offset.dy;

    // Bounds check
    if (candidateX < 0 || candidateX + zoneW > canvasWidth) continue;
    if (candidateY < 0 || candidateY + zoneH > canvasHeight) continue;

    // Check no overlap with existing zones
    const overlaps = zones.some(z => {
      return !(candidateX + zoneW < z.rect.x || candidateX > z.rect.x + z.rect.width ||
               candidateY + zoneH < z.rect.y || candidateY > z.rect.y + z.rect.height);
    });

    if (!overlaps) {
      return { x: candidateX, y: candidateY, width: zoneW, height: zoneH };
    }
  }

  return null;
}

// --- Wait Time Estimation ---

export function estimateWaitTime(zone: Zone): number {
  const fillRatio = zone.currentCount / zone.capacity;
  if (fillRatio < 0.3) return 0;
  if (fillRatio < 0.5) return Math.round(2 + Math.random() * 3);
  if (fillRatio < 0.8) return Math.round(8 + Math.random() * 7);
  return Math.round(20 + Math.random() * 15); // Danger: 20-35 min wait
}
