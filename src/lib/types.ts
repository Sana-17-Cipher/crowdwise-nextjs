export type ZoneStatus = 'safe' | 'warning' | 'danger';

export interface Point {
  x: number;
  y: number;
}

export interface Zone {
  id: string;
  name: string;
  type: 'entrance' | 'exit' | 'normal';
  rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  capacity: number;
  currentCount: number;
  status: ZoneStatus;
}

// AI Engine Types

export interface FlowLink {
  from: string;     // zone id
  to: string;       // zone id
  fromCenter: Point;
  toCenter: Point;
  congestionLevel: 'low' | 'medium' | 'high' | 'critical';
  flowRate: number; // estimated people/min flowing between
}

export interface AIPrediction {
  zoneId: string;
  zoneName: string;
  currentFillPercent: number;
  predictedTimeToWarning: number | null;  // minutes, null if already past or N/A
  predictedTimeToDanger: number | null;   // minutes, null if already past or N/A
  trend: 'rising' | 'stable' | 'falling';
  rateOfChange: number; // people per minute
}

export type RecommendationType = 'halt_entry' | 'divert_crowd' | 'create_zone' | 'evacuate';

export interface AIRecommendation {
  id: string;
  type: RecommendationType;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  description: string;
  targetZoneId: string;
  suggestedZoneRect?: { x: number; y: number; width: number; height: number }; // for create_zone
  divertToZoneId?: string; // for divert_crowd
}

export interface SignboardData {
  zoneName: string;
  welcomeMessage: string;
  waitTimeMinutes: number;
  crowdLevel: ZoneStatus;
  currentCount: number;
  capacity: number;
}
