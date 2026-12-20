import type { Vec2 } from './intersections';
import { epsLen, EPS_ANG } from '../validation/tolerances';

export type CircularArc = { center: Vec2; radius: number; startAngle: number; sweep: number };
const tau = 2 * Math.PI;
const positive = (a: number) => ((a % tau) + tau) % tau;
export function constructCircularArc(points: Vec2[], mode: 'semicircle' | 'center_start_end'): CircularArc | null {
  if (points.length !== (mode === 'semicircle' ? 2 : 3)) return null;
  const [a, b, c] = points;
  if (!a || !b) return null;
  const center: Vec2 = mode === 'semicircle' ? [(a[0]+b[0])/2, (a[1]+b[1])/2] : a;
  const start = mode === 'semicircle' ? a : b;
  const end = mode === 'semicircle' ? b : c!;
  const radius = Math.hypot(start[0]-center[0], start[1]-center[1]);
  const endRadius = Math.hypot(end[0]-center[0], end[1]-center[1]);
  if (!Number.isFinite(radius + endRadius) || Math.min(radius,endRadius) <= epsLen(Math.max(radius,endRadius))) return null;
  const startAngle = Math.atan2(start[1]-center[1],start[0]-center[0]);
  const sweep = mode === 'semicircle' ? -Math.PI : positive(Math.atan2(end[1]-center[1],end[0]-center[0])-startAngle);
  if (Math.abs(sweep) <= EPS_ANG || tau-Math.abs(sweep) <= EPS_ANG) return null;
  return {center,radius,startAngle,sweep};
}
export function arcPoint(arc: CircularArc, t: number): Vec2 {
  const a = arc.startAngle + Math.max(0,Math.min(1,t))*arc.sweep;
  return [arc.center[0]+arc.radius*Math.cos(a),arc.center[1]+arc.radius*Math.sin(a)];
}
function relativeAngle(arc: CircularArc, p: Vec2): number {
  const angle = positive(Math.sign(arc.sweep)*(Math.atan2(p[1]-arc.center[1],p[0]-arc.center[0])-arc.startAngle));
  return tau-angle <= EPS_ANG ? 0 : angle;
}
export function containsArcPoint(arc: CircularArc, p: Vec2): boolean {
  return Math.abs(Math.hypot(p[0]-arc.center[0],p[1]-arc.center[1])-arc.radius) <= epsLen(arc.radius)*10 &&
    relativeAngle(arc,p) <= Math.abs(arc.sweep)+EPS_ANG;
}
export function projectArcPoint(arc: CircularArc,p: Vec2): {parameter:number;x:number;y:number} {
  const angle = relativeAngle(arc,p);
  let parameter = angle/Math.abs(arc.sweep);
  if (parameter>1) {
    const a=arcPoint(arc,0), b=arcPoint(arc,1);
    parameter=Math.hypot(p[0]-a[0],p[1]-a[1]) <= Math.hypot(p[0]-b[0],p[1]-b[1]) ? 0 : 1;
  }
  const [x,y]=arcPoint(arc,parameter);
  return {parameter,x,y};
}
export function sampleCircularArc(arc: CircularArc): Vec2[] {
  const steps = Math.max(16,Math.ceil(256*Math.abs(arc.sweep)/tau));
  return Array.from({length:steps+1},(_,i)=>arcPoint(arc,i/steps));
}
