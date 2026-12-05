/**
 * The app's icon set, in one place. Backed by Lucide (lucide.dev), in two registers:
 *
 *   things    anything that names a thing: a page, a section, a stat, a post type. A 1.75 stroke,
 *             a touch lighter than Lucide's default, so a nav or a card full of them reads as
 *             refined rather than heavy.
 *   controls  chevrons, close, arrows, plus and minus: Lucide's crisp 2 stroke.
 *
 * Exported under the names the app already uses, so a restyle is an edit to this file rather than
 * to the hundred that import it. Icons size to the text around them (1em) unless a class or `size`
 * says otherwise.
 *
 * `weight` (kept from the previous set) adjusts one icon: 'fill' fills it, as a liked heart is;
 * 'bold' and 'light' move the stroke.
 *
 * Lucide has no football, helmet or stadium, and no brand marks since 1.0: those few are drawn here
 * on Lucide's own grid (24 units, round caps and joins) so they sit beside the rest.
 */

import { forwardRef, type ComponentType, type SVGProps } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';
import {
  Activity as LActivity, TriangleAlert, ChartColumn, BookOpenText, CalendarDays as LCalendarDays,
  ClipboardCheck as LClipboardCheck, ClipboardList as LClipboardList, Clock as LClock, Cloud as LCloud,
  CloudFog as LCloudFog, CloudLightning as LCloudLightning, CloudRain as LCloudRain, CloudSnow as LCloudSnow,
  Database as LDatabase, Droplets as LDroplets, Flame as LFlame, FlaskConical as LFlaskConical, Gavel as LGavel,
  GitBranch as LGitBranch, Heart as LHeart, House, Info as LInfo, Layers as LLayers, LayoutDashboard as LLayoutDashboard,
  ChartLine, ListOrdered as LListOrdered, Lock as LLock, Megaphone as LMegaphone, MessageCircle as LMessageCircle,
  MousePointerClick as LMousePointerClick, Newspaper as LNewspaper, Camera as LCamera, Radio as LRadio,
  Receipt as LReceipt, Rocket as LRocket, Scale as LScale, ScrollText, ShieldCheck as LShieldCheck, Shirt as LShirt,
  Shuffle as LShuffle, Sofa as LSofa, Sparkles as LSparkles, Star as LStar, Sword as LSword, Swords as LSwords,
  Target as LTarget, Thermometer as LThermometer, Tag as LTag, Ticket as LTicket, TrendingDown as LTrendingDown,
  TrendingUp as LTrendingUp, Trophy as LTrophy, FileSpreadsheet, FileBraces, User as LUser, UserPlus as LUserPlus,
  Users as LUsers, Wind as LWind, Zap as LZap, Crown, Beer as LBeer, Smile as LSmile, Handshake, Lightbulb,
  BadgeCheck, ArrowDown as LArrowDown, Download as LDownload, Pencil as LPencil, ArrowLeft as LArrowLeft,
  ArrowLeftRight as LArrowLeftRight, ArrowRight as LArrowRight, ArrowRightLeft as LArrowRightLeft, ArrowUp as LArrowUp,
  ArrowUpRight as LArrowUpRight, Check as LCheck, ChevronDown as LChevronDown, ChevronLeft as LChevronLeft,
  ChevronRight as LChevronRight, Copy as LCopy, CornerDownLeft as LCornerDownLeft, Eraser as LEraser,
  ExternalLink as LExternalLink, Funnel, GripVertical, Maximize2 as LMaximize2, Menu as LMenu, Minimize2 as LMinimize2,
  Minus as LMinus, Moon as LMoon, Plus as LPlus, RefreshCw as LRefreshCw, Repeat2 as LRepeat2, RotateCcw as LRotateCcw,
  Search as LSearch, PanelLeft, Vibrate as LVibrate, Music as LMusic, Headphones as LHeadphones, Pointer as LPointer,
  Play as LPlay, Pause as LPause, Volume2 as LVolume2, VolumeX as LVolumeX, Settings as LSettings, Share2 as LShare2,
  SlidersHorizontal as LSlidersHorizontal, Sun as LSun, Trash2 as LTrash2, Upload as LUpload, X as LX,
  CircleAlert, Eye,
} from 'lucide-react';

export type IconWeight = 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone';
export type IconProps = Omit<LucideProps, 'ref'> & { weight?: IconWeight };
export type Icon = ComponentType<IconProps>;

const THING = 1.75;
const CONTROL = 2;
const STROKE: Record<Exclude<IconWeight, 'fill' | 'duotone'>, number> = { thin: 1.25, light: 1.5, regular: 2, bold: 2.5 };

/** The props an icon renders with: its register's stroke, a weight's adjustment, sized to the text. */
function resolve(register: number, { weight, size = '1em', strokeWidth, fill, ...props }: IconProps) {
  const filled = weight === 'fill';
  return {
    size,
    strokeWidth: strokeWidth ?? (weight && weight !== 'fill' && weight !== 'duotone' ? STROKE[weight] : register),
    fill: fill ?? (filled ? 'currentColor' : 'none'),
    'aria-hidden': props['aria-label'] ? undefined : true,
    ...props,
  };
}

function make(Glyph: LucideIcon, register: number, name: string, base: Partial<IconProps> = {}): Icon {
  const C = forwardRef<SVGSVGElement, IconProps>((props, ref) => <Glyph ref={ref} {...resolve(register, { ...base, ...props })} />);
  C.displayName = name;
  return C as unknown as Icon;
}

const thing = (g: LucideIcon, n: string) => make(g, THING, n);
const control = (g: LucideIcon, n: string) => make(g, CONTROL, n);

/** An icon of our own, drawn on Lucide's grid with Lucide's conventions. */
function drawn(name: string, register: number, body: React.ReactNode): Icon {
  const C = forwardRef<SVGSVGElement, IconProps>((p, ref) => {
    const { size, strokeWidth, fill, color, absoluteStrokeWidth: _a, ...rest } = resolve(register, p) as IconProps & { size: string | number };
    return (
      <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size} fill={fill as string}
        stroke={color ?? 'currentColor'} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
        {...(rest as SVGProps<SVGSVGElement>)}>
        {body}
      </svg>
    );
  });
  C.displayName = name;
  return C as unknown as Icon;
}

// ── Things: pages, sections, stats, post types ───────────────────────────────
export const Activity        = thing(LActivity, 'Activity');
export const AlertTriangle   = thing(TriangleAlert, 'AlertTriangle');
export const BarChart3       = thing(ChartColumn, 'BarChart3');
export const BookOpen        = thing(BookOpenText, 'BookOpen');
export const CalendarDays    = thing(LCalendarDays, 'CalendarDays');
export const ClipboardCheck  = thing(LClipboardCheck, 'ClipboardCheck');
export const ClipboardList   = thing(LClipboardList, 'ClipboardList');
export const Clock           = thing(LClock, 'Clock');
export const Cloud           = thing(LCloud, 'Cloud');
export const CloudFog        = thing(LCloudFog, 'CloudFog');
export const CloudLightning  = thing(LCloudLightning, 'CloudLightning');
export const CloudRain       = thing(LCloudRain, 'CloudRain');
export const CloudSnow       = thing(LCloudSnow, 'CloudSnow');
export const Database        = thing(LDatabase, 'Database');
export const Droplets        = thing(LDroplets, 'Droplets');
export const Flame           = thing(LFlame, 'Flame');
export const FlaskConical    = thing(LFlaskConical, 'FlaskConical');
export const Gavel           = thing(LGavel, 'Gavel');
export const GitBranch       = thing(LGitBranch, 'GitBranch');
export const Heart           = control(LHeart, 'Heart');
export const Home            = thing(House, 'Home');
export const Info            = thing(LInfo, 'Info');
export const Layers          = thing(LLayers, 'Layers');
export const LayoutDashboard = thing(LLayoutDashboard, 'LayoutDashboard');
export const LineChart       = thing(ChartLine, 'LineChart');
export const ListOrdered     = thing(LListOrdered, 'ListOrdered');
export const Lock            = thing(LLock, 'Lock');
export const Megaphone       = thing(LMegaphone, 'Megaphone');
export const MessageCircle   = thing(LMessageCircle, 'MessageCircle');
export const MousePointerClick = thing(LMousePointerClick, 'MousePointerClick');
export const Newspaper       = thing(LNewspaper, 'Newspaper');
export const Camera          = thing(LCamera, 'Camera');
export const Radio           = thing(LRadio, 'Radio');
export const Receipt         = thing(LReceipt, 'Receipt');
export const Rocket          = thing(LRocket, 'Rocket');
export const Scale           = thing(LScale, 'Scale');
export const Scroll          = thing(ScrollText, 'Scroll');
export const ShieldCheck     = thing(LShieldCheck, 'ShieldCheck');
export const Shirt           = thing(LShirt, 'Shirt');
export const Shuffle         = thing(LShuffle, 'Shuffle');
export const Sofa            = thing(LSofa, 'Sofa');
export const Sparkles        = thing(LSparkles, 'Sparkles');
export const Star            = thing(LStar, 'Star');
export const Sword           = thing(LSword, 'Sword');
export const Swords          = thing(LSwords, 'Swords');
export const Target          = thing(LTarget, 'Target');
export const Thermometer     = thing(LThermometer, 'Thermometer');
export const Tag             = thing(LTag, 'Tag');
export const Ticket          = thing(LTicket, 'Ticket');
export const TrendingDown    = thing(LTrendingDown, 'TrendingDown');
export const TrendingUp      = thing(LTrendingUp, 'TrendingUp');
export const Trophy          = thing(LTrophy, 'Trophy');
export const FileCsvIcon     = thing(FileSpreadsheet, 'FileCsv');
export const FileExcel       = thing(FileSpreadsheet, 'FileExcel');
export const FileJson        = thing(FileBraces, 'FileJson');
export const User            = thing(LUser, 'User');
export const UserPlus        = thing(LUserPlus, 'UserPlus');
export const Users           = thing(LUsers, 'Users');
export const Wind            = thing(LWind, 'Wind');
export const Zap             = thing(LZap, 'Zap');
export const CrownIcon       = thing(Crown, 'CrownIcon');
export const Beer            = thing(LBeer, 'Beer');
export const Smile           = thing(LSmile, 'Smile');
export const Rivalry         = thing(Handshake, 'Rivalry');
export const Idea            = thing(Lightbulb, 'Idea');
export const Verified        = thing(BadgeCheck, 'Verified');

/** A football helmet, facing right: the shell, its ear hole, a stripe, and the face mask. */
export const Helmet = drawn('Helmet', THING, <>
  <path d="M3.5 15.5a8.5 8.5 0 0 1 17.3-3.5H13l-1.4 5.5H5.6a2.1 2.1 0 0 1-2.1-2Z" />
  <path d="M13.6 14.6h7.4" />
  <path d="M16.6 12v5.5" />
  <path d="M21 12v2.6a3 3 0 0 1-3 2.9h-6" />
  <circle cx="8.4" cy="13" r="1.3" />
</>);

/** A football, on the diagonal, with its laces. */
export const Ball = drawn('Ball', THING, <>
  <path d="M20.3 3.7C14 2.6 7.2 5.4 4.6 11.7c-1 2.6-1.1 5.6-.9 8.6 3 .2 6 .1 8.6-.9 6.3-2.6 9.1-9.4 8-15.7Z" />
  <path d="M9 15l6-6" />
  <path d="M10 12l2 2" />
  <path d="M12 10l2 2" />
</>);

/** A stadium: the bowl, the field inside it, two pennants flying from the back rim. */
export const Stadium = drawn('Stadium', THING, <>
  <ellipse cx="12" cy="12.5" rx="9" ry="3.5" />
  <path d="M3 12.5V16c0 1.9 4 3.5 9 3.5s9-1.6 9-3.5v-3.5" />
  <path d="M7.5 18.8v-2.6M16.5 18.8v-2.6" />
  <path d="M7 9.4V4l3.5 1.4L7 6.8" />
  <path d="M17 9.4V4l3.5 1.4L17 6.8" />
</>);

/** GitHub's mark, as Lucide drew it before brand icons left the set. */
export const GithubIcon = drawn('GithubIcon', CONTROL, <>
  <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
  <path d="M9 18c-4.51 2-5-2-7-2" />
</>);

// ── Controls ─────────────────────────────────────────────────────────────────
export const ArrowDown       = control(LArrowDown, 'ArrowDown');
export const Download        = control(LDownload, 'Download');
export const Pencil          = control(LPencil, 'Pencil');
export const ArrowLeft       = control(LArrowLeft, 'ArrowLeft');
export const ArrowLeftRight  = control(LArrowLeftRight, 'ArrowLeftRight');
export const ArrowRight      = control(LArrowRight, 'ArrowRight');
export const ArrowRightLeft  = control(LArrowRightLeft, 'ArrowRightLeft');
export const ArrowUp         = control(LArrowUp, 'ArrowUp');
export const ArrowUpRight    = control(LArrowUpRight, 'ArrowUpRight');
export const Check           = control(LCheck, 'Check');
export const ChevronDown     = control(LChevronDown, 'ChevronDown');
export const ChevronLeft     = control(LChevronLeft, 'ChevronLeft');
export const ChevronRight    = control(LChevronRight, 'ChevronRight');
export const Copy            = control(LCopy, 'Copy');
export const CornerDownLeft  = control(LCornerDownLeft, 'CornerDownLeft');
export const Eraser          = control(LEraser, 'Eraser');
export const ExternalLink    = control(LExternalLink, 'ExternalLink');
export const Filter          = control(Funnel, 'Filter');
export const GripHorizontal  = control(GripVertical, 'GripHorizontal');
export const Maximize2       = control(LMaximize2, 'Maximize2');
export const Menu            = control(LMenu, 'Menu');
export const Minimize2       = control(LMinimize2, 'Minimize2');
export const Minus           = control(LMinus, 'Minus');
export const Moon            = control(LMoon, 'Moon');
export const Plus            = control(LPlus, 'Plus');
export const RefreshCw       = control(LRefreshCw, 'RefreshCw');
export const Repeat2         = control(LRepeat2, 'Repeat2');
export const RotateCcw       = control(LRotateCcw, 'RotateCcw');
export const Search          = control(LSearch, 'Search');
export const Sidebar         = control(PanelLeft, 'Sidebar');
export const Vibrate         = thing(LVibrate, 'Vibrate');
export const Music           = thing(LMusic, 'Music');
export const Headphones      = thing(LHeadphones, 'Headphones');
export const Pointer         = thing(LPointer, 'Pointer');
/** Filled: a play button reads as one only when solid. */
export const Play            = make(LPlay, CONTROL, 'Play', { weight: 'fill' });
export const Pause           = make(LPause, CONTROL, 'Pause', { weight: 'fill' });
export const Volume2         = control(LVolume2, 'Volume2');
export const VolumeX         = control(LVolumeX, 'VolumeX');
export const Settings        = control(LSettings, 'Settings');
export const Share2          = control(LShare2, 'Share2');
export const SlidersHorizontal = control(LSlidersHorizontal, 'SlidersHorizontal');
export const Sun             = control(LSun, 'Sun');
export const Trash2          = control(LTrash2, 'Trash2');
export const Upload          = control(LUpload, 'Upload');
export const X               = control(LX, 'X');

// ── Older names, still used by a few views ───────────────────────────────────
export const ArrowPathIcon         = control(LRefreshCw, 'ArrowPathIcon');
export const ArrowTrendingDownIcon = TrendingDown;
export const ArrowTrendingUpIcon   = TrendingUp;
export const BoltIcon              = Zap;
export const ChartBarIcon          = BarChart3;
export const CheckIcon             = Check;
export const ExclamationCircleIcon = thing(CircleAlert, 'ExclamationCircleIcon');
export const EyeIcon               = thing(Eye, 'EyeIcon');
export const FireIcon              = Flame;
export const HeartIcon             = thing(LHeart, 'HeartIcon');
export const LockClosedIcon        = Lock;
export const StarIcon              = Star;
export const TrophyIcon            = Trophy;
