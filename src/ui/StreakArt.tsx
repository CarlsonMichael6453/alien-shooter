import { useId } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, Polygon, RadialGradient, Stop } from 'react-native-svg';
import type { Medal, TierId } from '../leaderboard/dailyStreak';

/**
 * Streak flame, tier badges and weekly medals. Drawn in code, like the power-up and upgrade
 * badges: glossy radial and linear gradients, a soft highlight and a dark rim, so they read as
 * painted pieces rather than flat icons. Looks only.
 */

function uid(): string {
  return `sa${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
}

/** The small flame beside the streak count. `lit` false greys it out for a streak of zero. */
export function Flame({ size, lit = true }: { size: number; lit?: boolean }) {
  const g = uid();
  const outer = lit ? ['#FFB347', '#FF6A1F', '#B8280E'] : ['#6B7686', '#47505E', '#2A313C'];
  const mid = lit ? ['#FFE29A', '#FFAA3D'] : ['#8B95A4', '#5C6674'];
  const core = lit ? ['#FFFFFF', '#FFF0B8'] : ['#A5AEBB', '#7A8493'];
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id={`${g}-o`} x1="0.5" y1="0" x2="0.5" y2="1">
          <Stop offset="0" stopColor={outer[0]} />
          <Stop offset="0.55" stopColor={outer[1]} />
          <Stop offset="1" stopColor={outer[2]} />
        </LinearGradient>
        <LinearGradient id={`${g}-m`} x1="0.5" y1="0" x2="0.5" y2="1">
          <Stop offset="0" stopColor={mid[0]} />
          <Stop offset="1" stopColor={mid[1]} />
        </LinearGradient>
        <LinearGradient id={`${g}-c`} x1="0.5" y1="0" x2="0.5" y2="1">
          <Stop offset="0" stopColor={core[0]} />
          <Stop offset="1" stopColor={core[1]} />
        </LinearGradient>
        <RadialGradient id={`${g}-h`} cx="50%" cy="62%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={lit ? '#FF8A2A' : '#5C6674'} stopOpacity={lit ? 0.5 : 0.25} />
          <Stop offset="1" stopColor={lit ? '#FF8A2A' : '#5C6674'} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx="32" cy="38" r="30" fill={`url(#${g}-h)`} />
      <Path d="M32 4 C36 14 50 20 50 38 C50 51 42 60 32 60 C22 60 14 51 14 38 C14 30 18 25 22 20 C23 26 26 28 28 28 C27 20 28 11 32 4 Z" fill={`url(#${g}-o)`} />
      <Path d="M32 18 C35 26 44 30 44 41 C44 50 39 56 32 56 C25 56 20 50 20 42 C20 37 22 34 25 31 C26 35 28 36 30 36 C29 30 30 24 32 18 Z" fill={`url(#${g}-m)`} />
      <Path d="M32 34 C34 39 38 41 38 46 C38 51 35 54 32 54 C29 54 26 51 26 47 C26 44 28 42 30 40 C31 42 32 42 32 42 C31 39 31 36 32 34 Z" fill={`url(#${g}-c)`} />
      <Ellipse cx="25" cy="30" rx="3" ry="6" fill="#FFFFFF" opacity={lit ? 0.22 : 0.1} transform="rotate(-18 25 30)" />
    </Svg>
  );
}

const TIER_LOOK: Record<TierId, { rim: string[]; disk: string[]; ink: string; glow: string }> = {
  ember: { rim: ['#FFD9A0', '#C9692A', '#6A2E10'], disk: ['#4A2210', '#1A0C06'], ink: '#FF9A3C', glow: '#FF7A2A' },
  comet: { rim: ['#F2FAFF', '#7DB6E8', '#2B5A96'], disk: ['#10305A', '#06142A'], ink: '#9FE2FF', glow: '#5AB4FF' },
  ribbon: { rim: ['#FFE6FA', '#C060E0', '#4B1E78'], disk: ['#2A1250', '#0D0620'], ink: '#FF6AD8', glow: '#C060FF' },
  void: { rim: ['#C9A0FF', '#6A28C8', '#1C0838'], disk: ['#14041E', '#030108'], ink: '#B05CFF', glow: '#7A2CFF' },
  nova: { rim: ['#FFFBE0', '#FFC93A', '#9A5A08'], disk: ['#5A3A06', '#241402'], ink: '#FFF3B0', glow: '#FFD24A' },
};

/** One badge per streak tier. Locked badges are dimmed and drawn without their glow. */
export function TierBadge({ id, size, locked = false }: { id: TierId; size: number; locked?: boolean }) {
  const g = uid();
  const look = TIER_LOOK[id];
  const c = 32;
  const dim = locked ? 0.35 : 1;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" opacity={dim}>
      <Defs>
        <LinearGradient id={`${g}-rim`} x1="0.2" y1="0" x2="0.8" y2="1">
          <Stop offset="0" stopColor={look.rim[0]} />
          <Stop offset="0.5" stopColor={look.rim[1]} />
          <Stop offset="1" stopColor={look.rim[2]} />
        </LinearGradient>
        <RadialGradient id={`${g}-disk`} cx="50%" cy="38%" rx="70%" ry="70%">
          <Stop offset="0" stopColor={look.disk[0]} />
          <Stop offset="1" stopColor={look.disk[1]} />
        </RadialGradient>
        <RadialGradient id={`${g}-glow`} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={look.glow} stopOpacity={0.6} />
          <Stop offset="1" stopColor={look.glow} stopOpacity={0} />
        </RadialGradient>
        <ClipPath id={`${g}-clip`}>
          <Circle cx={c} cy={c} r={22} />
        </ClipPath>
      </Defs>
      {locked ? null : <Circle cx={c} cy={c} r={31} fill={`url(#${g}-glow)`} />}
      {id === 'nova' ? <NovaRays /> : null}
      {id === 'void' ? <VoidSpikes color={look.rim[1]} /> : null}
      <Circle cx={c} cy={c} r={25} fill={`url(#${g}-rim)`} />
      <Circle cx={c} cy={c} r={22} fill={`url(#${g}-disk)`} />
      <G clipPath={`url(#${g}-clip)`}>
        <TierMark id={id} ink={look.ink} />
        <Ellipse cx={c} cy={c - 12} rx={17} ry={8} fill="#FFFFFF" opacity={0.16} />
      </G>
      <Circle cx={c} cy={c} r={22} fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth={1.2} />
      {id === 'comet' || id === 'ribbon' ? <Studs count={id === 'comet' ? 4 : 8} color={look.rim[0]} /> : null}
    </Svg>
  );
}

function Studs({ count, color }: { count: number; color: string }) {
  const dots = [];
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + Math.PI / count;
    dots.push(<Circle key={i} cx={32 + Math.cos(a) * 23.6} cy={32 + Math.sin(a) * 23.6} r={1.5} fill={color} />);
  }
  return <G>{dots}</G>;
}

function NovaRays() {
  const rays = [];
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const long = i % 3 === 0;
    const r1 = 24;
    const r2 = long ? 31.5 : 28;
    const w = 0.12;
    rays.push(
      <Polygon
        key={i}
        points={`${32 + Math.cos(a - w) * r1},${32 + Math.sin(a - w) * r1} ${32 + Math.cos(a) * r2},${32 + Math.sin(a) * r2} ${32 + Math.cos(a + w) * r1},${32 + Math.sin(a + w) * r1}`}
        fill="#FFE27A"
      />,
    );
  }
  return <G>{rays}</G>;
}

function VoidSpikes({ color }: { color: string }) {
  const spikes = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const w = 0.2;
    spikes.push(
      <Polygon
        key={i}
        points={`${32 + Math.cos(a - w) * 24},${32 + Math.sin(a - w) * 24} ${32 + Math.cos(a) * 30.5},${32 + Math.sin(a) * 30.5} ${32 + Math.cos(a + w) * 24},${32 + Math.sin(a + w) * 24}`}
        fill={color}
      />,
    );
  }
  return <G>{spikes}</G>;
}

function TierMark({ id, ink }: { id: TierId; ink: string }) {
  switch (id) {
    case 'ember':
      return (
        <G>
          <Path d="M32 15 C35 22 42 25 42 34 C42 41 37.5 46 32 46 C26.5 46 22 41 22 35 C22 31 24 28.5 26 26.5 C26.5 29.5 28 30.5 29.5 30.5 C29 25 30 20 32 15 Z" fill={ink} />
          <Path d="M32 28 C34 32 37 34 37 38 C37 41.5 34.8 43.5 32 43.5 C29.2 43.5 27 41.5 27 38.5 C27 36 28.5 34.5 30 33 C30.5 34.5 31.5 35 31.5 35 C31 32 31 30 32 28 Z" fill="#FFF0C0" />
          <Circle cx="40" cy="22" r="1.6" fill="#FFC27A" />
          <Circle cx="24" cy="21" r="1.2" fill="#FFB060" />
        </G>
      );
    case 'comet':
      return (
        <G>
          <Path d="M45 17 L26 36 L30 40 Z" fill="#6EBBFF" opacity={0.55} />
          <Path d="M45 17 L22 40 L27 43 Z" fill="#9FE2FF" opacity={0.35} />
          <Path d="M45 17 L30 33 L33 36 Z" fill="#FFFFFF" opacity={0.9} />
          <Circle cx="29" cy="38" r="7.5" fill="#CFEFFF" />
          <Circle cx="27.5" cy="36.5" r="4" fill="#FFFFFF" />
          <Circle cx="40" cy="45" r="1.3" fill="#BFE8FF" />
          <Circle cx="19" cy="25" r="1.2" fill="#BFE8FF" />
        </G>
      );
    case 'ribbon':
      return (
        <G>
          <Path d="M20 17 C30 22 34 30 24 36 C16 41 22 47 30 50" stroke="#FF5AD0" strokeWidth={4.4} strokeLinecap="round" fill="none" opacity={0.85} />
          <Path d="M44 17 C34 22 30 30 40 36 C48 41 42 47 34 50" stroke="#55E6FF" strokeWidth={4.4} strokeLinecap="round" fill="none" opacity={0.85} />
          <Path d="M20 17 C30 22 34 30 24 36 C16 41 22 47 30 50" stroke="#FFE3F8" strokeWidth={1.4} strokeLinecap="round" fill="none" />
          <Path d="M44 17 C34 22 30 30 40 36 C48 41 42 47 34 50" stroke="#E6FDFF" strokeWidth={1.4} strokeLinecap="round" fill="none" />
          <Circle cx="46" cy="30" r="1.4" fill="#FFD6F6" />
          <Circle cx="18" cy="44" r="1.4" fill="#C9F7FF" />
        </G>
      );
    case 'void':
      return (
        <G>
          <Path d="M32 13 C36 21 45 25 45 36 C45 44 39 50 32 50 C25 50 19 44 19 37 C19 32 22 28 25 25 C25.5 29.5 28 31 30 31 C29 24 29 18 32 13 Z" fill="#6A22C8" />
          <Path d="M32 22 C35 28 41 31 41 38 C41 44 37 48 32 48 C27 48 23 44 23 39 C23 35 25.5 32.5 28 30.5 C28.5 33 30 34 31 34 C30.5 29.5 30.5 25.5 32 22 Z" fill="#0A0214" />
          <Path d="M32 33 C33.5 36 36 37.5 36 41 C36 44 34.2 46 32 46 C29.8 46 28 44 28 41.5 C28 39.5 29.5 38.5 30.5 37.5 C31 38.5 31.5 39 31.5 39 C31 36.5 31 34.8 32 33 Z" fill="#FF6AD8" opacity={0.85} />
          <Circle cx="43" cy="22" r="1.7" fill="#FF6AD8" />
          <Circle cx="20" cy="26" r="1.4" fill="#FF9A3C" />
          <Circle cx="46" cy="42" r="1.2" fill="#B05CFF" />
        </G>
      );
    case 'nova':
    default:
      return (
        <G>
          <Polygon points="32,11 36,27 52,32 36,37 32,53 28,37 12,32 28,27" fill="#FFE27A" opacity={0.9} />
          <Polygon points="32,17 34.5,29.5 47,32 34.5,34.5 32,47 29.5,34.5 17,32 29.5,29.5" fill="#FFFFFF" />
          <Path d="M36 14 L28 30 L33 30 L27 50 L40 28 L34.5 28 Z" fill="#FFF9D0" stroke="#E0A010" strokeWidth={0.8} strokeLinejoin="round" />
          <Circle cx="32" cy="32" r="3.4" fill="#FFFFFF" />
        </G>
      );
  }
}

const MEDAL_LOOK: Record<Medal, { rim: string[]; face: string[]; ink: string }> = {
  bronze: { rim: ['#F7C99A', '#B8672C', '#5C2C0E'], face: ['#E29255', '#8E4A1C'], ink: '#FFD9B0' },
  silver: { rim: ['#FFFFFF', '#B7C2D0', '#5C6676'], face: ['#E6EDF5', '#8C99AB'], ink: '#FFFFFF' },
  gold: { rim: ['#FFF6C0', '#F5BE2E', '#8A5206'], face: ['#FFE07A', '#D9981A'], ink: '#FFFBE0' },
};

/** A weekly medal on a short ribbon. `empty` draws the outline of one not earned yet. */
export function MedalIcon({ medal, size, empty = false }: { medal: Medal; size: number; empty?: boolean }) {
  const g = uid();
  const look = MEDAL_LOOK[medal];
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id={`${g}-rim`} x1="0.2" y1="0" x2="0.8" y2="1">
          <Stop offset="0" stopColor={look.rim[0]} />
          <Stop offset="0.5" stopColor={look.rim[1]} />
          <Stop offset="1" stopColor={look.rim[2]} />
        </LinearGradient>
        <RadialGradient id={`${g}-face`} cx="42%" cy="34%" rx="75%" ry="75%">
          <Stop offset="0" stopColor={look.face[0]} />
          <Stop offset="1" stopColor={look.face[1]} />
        </RadialGradient>
        <LinearGradient id={`${g}-rb`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#E0364A" />
          <Stop offset="1" stopColor="#8E1426" />
        </LinearGradient>
        <LinearGradient id={`${g}-rb2`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#2E6FE0" />
          <Stop offset="1" stopColor="#173F94" />
        </LinearGradient>
      </Defs>
      <G opacity={empty ? 0.28 : 1}>
        <Polygon points="19,2 31,2 35,26 24,30" fill={`url(#${g}-rb)`} />
        <Polygon points="45,2 33,2 29,26 40,30" fill={`url(#${g}-rb2)`} />
        {empty ? (
          <Circle cx="32" cy="40" r="19" fill="none" stroke="#9BB0C9" strokeWidth={2} strokeDasharray="4 4" />
        ) : (
          <G>
            <Circle cx="32" cy="40" r="20" fill={`url(#${g}-rim)`} />
            <Circle cx="32" cy="40" r="16" fill={`url(#${g}-face)`} />
            <Circle cx="32" cy="40" r="16" fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth={1} />
            <Polygon points="32,29 35,37 43,37.5 37,43 39,51 32,46.5 25,51 27,43 21,37.5 29,37" fill={look.ink} opacity={0.95} />
            <Ellipse cx="27" cy="31" rx="9" ry="4.5" fill="#FFFFFF" opacity={0.25} transform="rotate(-24 27 31)" />
          </G>
        )}
      </G>
    </Svg>
  );
}
