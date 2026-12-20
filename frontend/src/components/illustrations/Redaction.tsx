import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/*
 * The HireBlind illustrations. All of them are built from the two shapes in the logo: a circle
 * (a person) and a bar across where the face would be. Each scene arranges those shapes to say
 * one thing about the product.
 *
 * Colours are fixed inside the artwork and are not design tokens: they are never used for
 * surfaces, text or state anywhere else in the product.
 */
const CORAL = '#E8674A';
const AMBER = '#F1C24B';
const BLUE = '#4A56D6';
const BLEND = 'mix-blend-multiply dark:mix-blend-screen';

function Scene({ className, viewBox = '0 0 500 285', children }: { className?: string; viewBox?: string; children: ReactNode }) {
  return (
    <svg viewBox={viewBox} className={cn('aspect-[500/285]', className)} aria-hidden>
      {children}
    </svg>
  );
}

function Person({ cx, cy, r, fill }: { cx: number; cy: number; r: number; fill: string }) {
  return <circle cx={cx} cy={cy} r={r} fill={fill} className={BLEND} />;
}

/** A place that is not filled yet. */
function Seat({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return <circle cx={cx} cy={cy} r={r} fill="none" strokeWidth="3" strokeDasharray="10 9" strokeLinecap="round" className="stroke-foreground/30" />;
}

function Bar({ x, width, y = 114, transform }: { x: number; width: number; y?: number; transform?: string }) {
  return <rect x={x} y={y} width={width} height="56" rx="28" transform={transform} className="fill-foreground" />;
}

/** Three people behind one bar. The product in one picture; used on the landing page. */
export function PeopleBehindBar({ className }: { className?: string }) {
  return (
    <Scene className={className} viewBox="30 35 500 285">
      <Person cx={170} cy={190} r={105} fill={CORAL} />
      <Person cx={290} cy={150} r={105} fill={AMBER} />
      <Person cx={400} cy={205} r={105} fill={BLUE} />
      <Bar x={40} width={480} y={152} />
    </Scene>
  );
}

/** Candidates in order of match, largest first, all still anonymous. For returning to the shortlist. */
export function RankedBehindBar({ className }: { className?: string }) {
  return (
    <Scene className={className}>
      <Person cx={102} cy={142} r={92} fill={BLUE} />
      <Person cx={238} cy={142} r={72} fill={CORAL} />
      <Person cx={350} cy={142} r={54} fill={AMBER} />
      <Person cx={436} cy={142} r={38} fill={BLUE} />
      <Bar x={8} width={484} />
    </Scene>
  );
}

/** One person in place and seats still open. For starting a new workspace. */
export function FirstSeat({ className }: { className?: string }) {
  return (
    <Scene className={className}>
      <Person cx={128} cy={142} r={104} fill={AMBER} />
      <Seat cx={308} cy={142} r={66} />
      <Seat cx={424} cy={142} r={44} />
      <Bar x={16} width={468} />
    </Scene>
  );
}

/** A team, and one more joining it. For accepting an invitation. */
export function JoiningTheTeam({ className }: { className?: string }) {
  return (
    <Scene className={className}>
      <Person cx={150} cy={156} r={92} fill={CORAL} />
      <Person cx={250} cy={128} r={92} fill={BLUE} />
      <circle cx={396} cy={150} r={62} fill="none" stroke={AMBER} strokeWidth="14" />
      <Bar x={30} width={440} />
    </Scene>
  );
}

/** The bar has slipped. For a page that is not there. */
export function BarAskew({ className }: { className?: string }) {
  return (
    <Scene className={className}>
      <Person cx={250} cy={130} r={104} fill={AMBER} />
      <Bar x={96} width={308} y={150} transform="rotate(-13 250 178)" />
    </Scene>
  );
}

/** One person behind the bar: the logo, drawn large. For an application that has been received. */
export function OneBehindBar({ className }: { className?: string }) {
  return (
    <Scene className={className}>
      <Person cx={250} cy={142} r={108} fill={CORAL} />
      <Bar x={86} width={328} />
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
