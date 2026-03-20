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
  const recommendations: AIRecommendation[] = []

  const dangerZones = zones.filter(z => z.status === 'danger')
  const warningZones = zones.filter(z => z.status === 'warning')
  const safeZones = zones.filter(z => z.status === 'safe')
  const predictions = generatePredictions(zones)

  for (const dz of dangerZones) {
    const fillPct = Math.round((dz.currentCount / dz.capacity) * 100)
    const pred = predictions.find(p => p.zoneId === dz.id)
    const dzCenter = getZoneCenter(dz)

    // Find nearest safe zone to divert to
    const nearbySafe = safeZones
      .map(sz => ({
        zone: sz,
        dist: distance(dzCenter, getZoneCenter(sz)),
        spare: sz.capacity - sz.currentCount,
      }))
      .filter(s => s.dist < 600)
      .sort((a, b) => a.dist - b.dist)

    const target = nearbySafe[0]

    // Calculate specific numbers
    const excessPeople = dz.currentCount - Math.floor(dz.capacity * 0.7)
    const entryReduction = Math.min(80, Math.round((fillPct - 70) * 1.5))
    const officersNeeded = Math.min(6, Math.ceil(excessPeople / 50))
    const minutesToCritical = pred?.predictedTimeToDanger ?? null

    const actions: string[] = []

    // Action 1 — reduce entry flow
    actions.push(
      `Reduce entry flow at ${dz.name} gate to ${Math.max(20, 100 - entryReduction)} people/min for next ${minutesToCritical ? Math.min(15, minutesToCritical + 2) : 10} minutes`
    )

    // Action 2 — divert to nearest safe zone
    if (target) {
      actions.push(
        `Redirect crowd to ${target.zone.name} — currently at ${Math.round((target.zone.currentCount / target.zone.capacity) * 100)}% with ${target.spare} spare capacity`
      )
    }

    // Action 3 — activate overflow queuing
    if (fillPct >= 85) {
      actions.push(
        `Activate overflow queuing area adjacent to ${dz.name} — estimated ${excessPeople} people need redirection`
      )
    }

    // Action 4 — deploy personnel
    actions.push(
      `Deploy ${officersNeeded} additional personnel to ${dz.name} for crowd control and active redirection`
    )

    // Action 5 — announcement
    actions.push(
      `Broadcast dispersal announcement in Hindi, English, and Marathi via PA system at ${dz.name} and surrounding zones`
    )

    // Action 6 — time warning
    if (minutesToCritical && minutesToCritical <= 10) {
      actions.push(
        `URGENT: Situation will reach critical threshold in ~${minutesToCritical} minutes — execute immediately`
      )
    }

    recommendations.push({
      id: `rec-danger-${dz.id}-${Date.now()}`,
      type: 'divert_crowd',
      severity: 'critical',
      title: `${dz.name} at ${fillPct}% — Immediate Intervention Required`,
      description: actions.map((a, i) => `${i + 1}. ${a}`).join('\n'),
      targetZoneId: dz.id,
      divertToZoneId: target?.zone.id,
    })

    // Halt entry recommendation
    if (dz.type === 'entrance' || fillPct >= 90) {
      recommendations.push({
        id: `rec-halt-${dz.id}-${Date.now()}`,
        type: 'halt_entry',
        severity: 'critical',
        title: `Halt External Entry at ${dz.name}`,
        description: [
          `1. Close entry gates at ${dz.name} perimeter immediately`,
          `2. Current occupancy ${dz.currentCount}/${dz.capacity} — ${excessPeople} people over safe limit`,
          `3. Hold incoming visitors at pre-entry holding area until density drops below 70%`,
          `4. Estimated wait before re-opening: ${Math.ceil(excessPeople / 30)} minutes at normal exit rate`,
          `5. Assign ${Math.max(2, officersNeeded - 1)} officers to manage holding queue`,
        ].join('\n'),
        targetZoneId: dz.id,
      })
    }
  }

  // Warning zone recommendations — early action
  for (const wz of warningZones) {
    const fillPct = Math.round((wz.currentCount / wz.capacity) * 100)
    const pred = predictions.find(p => p.zoneId === wz.id)

    if (!pred) continue

    const minutesToDanger = pred.predictedTimeToDanger
    const ratePerMin = pred.rateOfChange

    if (minutesToDanger !== null && minutesToDanger <= 15) {
      const wzCenter = getZoneCenter(wz)
      const nearbySafe = safeZones
        .map(sz => ({
          zone: sz,
          spare: sz.capacity - sz.currentCount,
          dist: distance(wzCenter, getZoneCenter(sz)),
        }))
        .filter(s => s.dist < 600)
        .sort((a, b) => a.dist - b.dist)

      const target = nearbySafe[0]
      const peopleToMove = Math.ceil(ratePerMin * minutesToDanger * 0.4)

      recommendations.push({
        id: `rec-warn-${wz.id}-${Date.now()}`,
        type: 'divert_crowd',
        severity: 'warning',
        title: `${wz.name} reaching danger in ~${minutesToDanger} min — Preemptive Action`,
        description: [
          `1. ${wz.name} is at ${fillPct}% and rising at ${ratePerMin > 0 ? '+' : ''}${ratePerMin} people/min`,
          `2. Predicted to hit DANGER threshold in approximately ${minutesToDanger} minutes`,
          target
            ? `3. Begin preemptive diversion of ~${peopleToMove} people to ${target.zone.name} (${target.spare} spare capacity)`
            : `3. No nearby safe zones found — consider creating overflow area`,
          `4. Reduce incoming flow by 30% now to stabilise density before it escalates`,
          `5. Position 1-2 officers at ${wz.name} entry points for proactive guidance`,
        ].join('\n'),
        targetZoneId: wz.id,
        divertToZoneId: target?.zone.id,
      })
    }
  }

  // Suggest overflow zone if no safe zones exist at all
  if (safeZones.length === 0 && zones.length > 0) {
    const mostCrowded = [...zones].sort((a, b) =>
      (b.currentCount / b.capacity) - (a.currentCount / a.capacity)
    )[0]
    const center = getZoneCenter(mostCrowded)
    const suggested = findFreeSpaceForZone(zones, canvasWidth, canvasHeight, center)

    if (suggested) {
      recommendations.push({
        id: `rec-create-overflow-${Date.now()}`,
        type: 'create_zone',
        severity: 'warning',
        title: `No Safe Zones Available — Create Overflow Area`,
        description: [
          `1. All active zones are at WARNING or DANGER status`,
          `2. Suggest creating an overflow zone at coordinates (${Math.round(suggested.x)}, ${Math.round(suggested.y)})`,
          `3. Estimated capacity of new zone: ${Math.floor((suggested.width * suggested.height) / 100)} people`,
          `4. Deploy barriers and signage to guide crowd to new zone`,
          `5. Assign minimum 2 officers to manage new overflow area`,
        ].join('\n'),
        targetZoneId: mostCrowded.id,
        suggestedZoneRect: suggested,
      })
    }
  }

  return recommendations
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
