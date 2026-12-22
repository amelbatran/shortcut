import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 20): SVGProps<SVGSVGElement> => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2,
  strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
});

export const SearchIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>;
export const PinIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" /><circle cx="12" cy="9" r="2.5" /></svg>;
export const CompassIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></svg>;
export const CalendarIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>;
export const HeartIcon = ({ size, filled, ...p }: P & { filled?: boolean }) => (
  <svg {...base(size)} {...p} fill={filled ? 'currentColor' : 'none'}><path d="M12 20s-8-4.7-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.3 12 20 12 20z" /></svg>
);
export const UserIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>;
export const BackIcon = ({ size, className, ...p }: P) => <svg {...base(size)} className={`flip-rtl ${className ?? ''}`} {...p}><path d="M15 5l-7 7 7 7" /></svg>;
export const CheckIcon = ({ size, ...p }: P) => <svg {...base(size)} strokeWidth={2.5} {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
export const StarIcon = ({ size = 14, ...p }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" /></svg>
);
export const ClockIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
export const PlusIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><path d="M12 5v14M5 12h14" /></svg>;
export const ChevronLeft = ({ size, className, ...p }: P) => <svg {...base(size)} className={`flip-rtl ${className ?? ''}`} {...p}><path d="M15 6l-6 6 6 6" /></svg>;
export const ChevronRight = ({ size, className, ...p }: P) => <svg {...base(size)} className={`flip-rtl ${className ?? ''}`} {...p}><path d="M9 6l6 6-6 6" /></svg>;
export const MapIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><path d="M9 4L3.5 6v14L9 18l6 2 5.5-2V4L15 6z" /><path d="M9 4v14M15 6v14" /></svg>;
export const LocateIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><circle cx="12" cy="12" r="3.5" /><circle cx="12" cy="12" r="8" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22" /></svg>;
export const DirectionsIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><path d="M12 2.5l9.5 9.5-9.5 9.5L2.5 12z" /><path d="M9 14v-3h5M12.5 8.5L15 11l-2.5 2.5" /></svg>;
export const ExpandIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" /></svg>;
export const ListIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><path d="M8 6h12M8 12h12M8 18h12" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" /></svg>;
export const ScissorsIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M8.1 8.1L20 20M8.1 15.9L20 4" /></svg>;
export const SatelliteIcon = ({ size, ...p }: P) => <svg {...base(size)} {...p}><path d="M4.5 9.5l5-5 3 3-5 5zM11.5 16.5l5-5 3 3-5 5zM9.5 9.5l5 5" /><path d="M15 3.5a5.5 5.5 0 015.5 5.5M15 6.5a2.5 2.5 0 012.5 2.5" /></svg>;
