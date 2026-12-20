import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/*
 * The HireBlind illustrations. All of them are built from the two shapes in the logo: a circle
 * (a person) and a bar across where the face would be. Each scene arranges those shapes to say
 * one thing about the product.
 *
 * The scenes move, quietly. People arrive one after another, the bar sweeps across them, and
 * afterwards each person drifts a little and grows when pointed at. The bar never moves out of
 * the way: whatever the people do, they stay covered. The motion itself lives in index.css.
 *
 * Colours are fixed inside the artwork and are not design tokens: they are never used for
 * surfaces, text or state anywhere else in the product.
 */
const CORAL = '#E8674A';
const AMBER = '#F1C24B';
const BLUE = '#4A56D6';
const BLEND = 'mix-blend-multiply dark:mix-blend-screen';

/** People arrive this far apart; the bar follows the last of them. */
const STAGGER = 110;

/** Per-shape motion settings, read by the rules in index.css. */
function motion(order: number, drift?: [number, number, number]): CSSProperties {
  return {
    '--hb-delay': `${order * STAGGER}ms`,
    ...(drift && { '--hb-dx': `${drift[0]}px`, '--hb-dy': `${drift[1]}px`, '--hb-dur': `${drift[2]}s` }),
  } as CSSProperties;
}

function Scene({ className, viewBox = '0 0 500 285', children }: { className?: string; viewBox?: string; children: ReactNode }) {
  return (
    <svg viewBox={viewBox} className={cn('hb-scene aspect-[500/285] overflow-visible', className)} aria-hidden>
      {children}
    </svg>
  );
}

function Person({ cx, cy, r, fill, order, drift }: { cx: number; cy: number; r: number; fill: string; order: number; drift: [number, number, number] }) {
  return <circle cx={cx} cy={cy} r={r} fill={fill} className={cn('hb-person', BLEND)} style={motion(order, drift)} />;
}

/** A place that is not filled yet. */
function Seat({ cx, cy, r, order }: { cx: number; cy: number; r: number; order: number }) {
  return (
    <circle
      cx={cx} cy={cy} r={r} fill="none" strokeWidth="3" strokeDasharray="10 9" strokeLinecap="round"
      className="hb-person stroke-foreground/30"
      style={motion(order, [0, 0, 1])}
    />
  );
}

function Bar({ x, width, y = 114, order, slipped = false }: { x: number; width: number; y?: number; order: number; slipped?: boolean }) {
  return <rect x={x} y={y} width={width} height="56" rx="28" className={cn('fill-foreground', slipped ? 'hb-bar-slipped' : 'hb-bar')} style={motion(order)} />;
}

/** Three people behind one bar. The product in one picture; used on the landing page. */
export function PeopleBehindBar({ className }: { className?: string }) {
  return (
    <Scene className={className} viewBox="30 35 500 285">
      <Person cx={170} cy={190} r={105} fill={CORAL} order={0} drift={[-7, 6, 9]} />
      <Person cx={290} cy={150} r={105} fill={AMBER} order={1} drift={[5, -8, 11]} />
      <Person cx={400} cy={205} r={105} fill={BLUE} order={2} drift={[8, 5, 10]} />
      <Bar x={40} width={480} y={152} order={4} />
    </Scene>
  );
}

/** Candidates in order of match, largest first, all still anonymous. For returning to the shortlist. */
export function RankedBehindBar({ className }: { className?: string }) {
  return (
    <Scene className={className}>
      <Person cx={102} cy={142} r={92} fill={BLUE} order={0} drift={[0, -5, 9]} />
      <Person cx={238} cy={142} r={72} fill={CORAL} order={1} drift={[0, 5, 10]} />
      <Person cx={350} cy={142} r={54} fill={AMBER} order={2} drift={[0, -4, 8]} />
      <Person cx={436} cy={142} r={38} fill={BLUE} order={3} drift={[0, 4, 11]} />
      <Bar x={8} width={484} order={5} />
    </Scene>
  );
}

/** One person in place and seats still open. For starting a new workspace. */
export function FirstSeat({ className }: { className?: string }) {
  return (
    <Scene className={className}>
      <Person cx={128} cy={142} r={104} fill={AMBER} order={0} drift={[-4, -5, 10]} />
      <Seat cx={308} cy={142} r={66} order={2} />
      <Seat cx={424} cy={142} r={44} order={3} />
      <Bar x={16} width={468} order={5} />
    </Scene>
  );
}

/** A team, and one more joining it. For accepting an invitation. */
export function JoiningTheTeam({ className }: { className?: string }) {
  return (
    <Scene className={className}>
      <Person cx={150} cy={156} r={92} fill={CORAL} order={0} drift={[-5, 4, 10]} />
      <Person cx={250} cy={128} r={92} fill={BLUE} order={1} drift={[4, -5, 9]} />
      <circle cx={396} cy={150} r={62} fill="none" stroke={AMBER} strokeWidth="14" className="hb-person" style={motion(3, [-10, 0, 7])} />
      <Bar x={30} width={440} order={5} />
    </Scene>
  );
}

/** The bar has slipped. For a page that is not there. */
export function BarAskew({ className }: { className?: string }) {
  return (
    <Scene className={className}>
      <Person cx={250} cy={130} r={104} fill={AMBER} order={0} drift={[0, -5, 9]} />
      <Bar x={96} width={308} y={150} order={3} slipped />
    </Scene>
  );
}

/** One person behind the bar: the logo, drawn large. For an application that has been received. */
export function OneBehindBar({ className }: { className?: string }) {
  return (
    <Scene className={className}>
      <Person cx={250} cy={142} r={108} fill={CORAL} order={0} drift={[0, -5, 9]} />
      <Bar x={86} width={328} order={3} />
    </Scene>
  );
}

/** Small avatar for a candidate whose identity is hidden. */
export function BarAvatar({ className }: { className?: string }) {
  return (
    <span className={cn('relative inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-border', className)} aria-hidden>
      <span className="h-[22%] w-[72%] rounded-full bg-foreground" />
    </span>
  );
}
