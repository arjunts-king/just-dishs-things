import React, { useId } from 'react';
import type { SectionId } from '../../types/planner';

export interface GlossyIconProps {
  size?: number;
  className?: string;
  'aria-hidden'?: boolean;
}

function useIconUid(prefix: string): string {
  const uid = useId().replace(/:/g, '');
  return `${prefix}-${uid}`;
}

export const TodayIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('today');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-body`} x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE6F2" />
          <stop offset="100%" stopColor="#F9A8D4" />
        </linearGradient>
        <linearGradient id={`${id}-sun`} x1="11" y1="10" x2="21" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF7AE" />
          <stop offset="55%" stopColor="#FB7185" />
          <stop offset="100%" stopColor="#DB2777" />
        </linearGradient>
      </defs>
      <rect x="4" y="5" width="24" height="23" rx="8" fill={`url(#${id}-body)`} stroke="rgba(255,255,255,0.75)" strokeWidth="1" />
      <circle cx="16" cy="17" r="6" fill={`url(#${id}-sun)`} />
      <path d="M16 8.5V10.2M16 23.8V25.5M8.5 17H10.2M21.8 17H23.5" stroke="#9D174D" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M7 10C9 7.5 13 6.5 18 6.5H10C8 6.5 6.5 8 6.5 10V13C6.5 11.8 6.7 10.8 7 10Z" fill="white" opacity="0.55" />
    </svg>
  );
};

export const WeekIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('week');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-card`} x1="4" y1="6" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E9D5FF" />
        </linearGradient>
        <linearGradient id={`${id}-top`} x1="4" y1="5" x2="28" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF7AB8" />
          <stop offset="100%" stopColor="#9333EA" />
        </linearGradient>
      </defs>
      <rect x="4" y="6" width="24" height="22" rx="7" fill={`url(#${id}-card)`} stroke="rgba(255,255,255,0.7)" />
      <path d="M4 12C4 8.686 6.686 6 10 6H22C25.314 6 28 8.686 28 12V13H4V12Z" fill={`url(#${id}-top)`} />
      <rect x="9" y="16" width="4" height="4" rx="1.2" fill="#A855F7" />
      <rect x="14.5" y="16" width="4" height="4" rx="1.2" fill="#EC4899" />
      <rect x="20" y="16" width="3.5" height="4" rx="1.2" fill="#C084FC" />
      <rect x="9" y="21.5" width="9.5" height="3" rx="1.2" fill="#F472B6" opacity="0.8" />
      <path d="M6 9C8 7 12 7 15 7H10C8 7 6.5 8 6 9Z" fill="white" opacity="0.45" />
    </svg>
  );
};

export const SleepIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('sleep');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-bg`} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6D28D9" />
          <stop offset="100%" stopColor="#311042" />
        </linearGradient>
        <linearGradient id={`${id}-moon`} x1="10" y1="8" x2="23" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="24" height="24" rx="8" fill={`url(#${id}-bg)`} stroke="rgba(255,255,255,0.45)" />
      <path
        d="M20.8 19.6C19.6 20.1 18.2 20.2 16.8 19.8C13.5 18.8 11.6 15.3 12.6 12C13 10.6 13.9 9.5 15 8.7C11.3 9.1 8.4 12.3 8.5 16.2C8.6 20.4 12.1 23.7 16.3 23.6C19 23.5 21.3 22 22.6 19.8C22 19.8 21.4 19.7 20.8 19.6Z"
        fill={`url(#${id}-moon)`}
      />
      <circle cx="21.5" cy="11.5" r="1.4" fill="#FFFBEB" />
      <path d="M6.5 11C6.5 8 8.5 6 11.5 6H20C14 8.5 9.5 11 6.5 14V11Z" fill="white" opacity="0.22" />
    </svg>
  );
};

export const HabitsIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('habits');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-ring`} x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF85C0" />
          <stop offset="100%" stopColor="#DB2777" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="24" height="24" rx="8" fill={`url(#${id}-ring)`} stroke="rgba(255,255,255,0.55)" />
      <circle cx="16" cy="16" r="8" stroke="rgba(255,255,255,0.35)" strokeWidth="2.4" />
      <path d="M12.2 16.3L14.8 18.9L20 13.4" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 9.5C8.5 6.8 12 6 17 6H10C8 6 6.5 7.5 6.5 9.5V12C6.5 11 6.7 10 7 9.5Z" fill="white" opacity="0.4" />
    </svg>
  );
};

export const StudyIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('study');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-cover`} x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C4B5FD" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="24" height="24" rx="8" fill={`url(#${id}-cover)`} stroke="rgba(255,255,255,0.55)" />
      <path d="M9 10.5C9 9.7 9.7 9 10.5 9H15.5V22.5H10.5C9.7 22.5 9 21.8 9 21V10.5Z" fill="#FFFFFF" opacity="0.95" />
      <path d="M23 10.5C23 9.7 22.3 9 21.5 9H16.5V22.5H21.5C22.3 22.5 23 21.8 23 21V10.5Z" fill="#F3E8FF" />
      <path d="M6.5 10C7.8 7.5 11 6.5 16 6.5H10C8 6.5 6.5 8 6.5 10Z" fill="white" opacity="0.4" />
    </svg>
  );
};

export const NotesIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('notes');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-pad`} x1="5" y1="4" x2="27" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="100%" stopColor="#F472B6" />
        </linearGradient>
      </defs>
      <rect x="5" y="4" width="22" height="24" rx="7" fill={`url(#${id}-pad)`} stroke="rgba(255,255,255,0.65)" />
      <path d="M10 11.5H22M10 16H22M10 20.5H17.5" stroke="#5A0E31" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M7.5 7.5C9 5.8 12 5.5 16 5.5H10.5C8.5 5.5 7 7 7 9V11C7 9.5 7.2 8.2 7.5 7.5Z" fill="white" opacity="0.45" />
    </svg>
  );
};

export const CoachesIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('coaches');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-orb`} x1="5" y1="4" x2="27" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A5F3FC" />
          <stop offset="100%" stopColor="#0891B2" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="24" height="24" rx="8" fill={`url(#${id}-orb)`} stroke="rgba(255,255,255,0.6)" />
      <path
        d="M16 8.5L17.8 13.7L23 15.5L17.8 17.3L16 22.5L14.2 17.3L9 15.5L14.2 13.7L16 8.5Z"
        fill="#FFFFFF"
      />
      <circle cx="21.5" cy="10.5" r="1.4" fill="#FEF08A" />
      <path d="M7 9C8.5 6.8 12 6 16 6H10C8 6 6.5 7.5 6.5 9.5V12C6.5 11 6.7 9.8 7 9Z" fill="white" opacity="0.4" />
    </svg>
  );
};

export const GoalsIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('goals');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-target`} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF7AB8" />
          <stop offset="50%" stopColor="#E11D74" />
          <stop offset="100%" stopColor="#701A75" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="24" height="24" rx="8" fill={`url(#${id}-target)`} stroke="rgba(255,255,255,0.6)" />
      <circle cx="16" cy="16" r="7.5" stroke="#FFFFFF" strokeWidth="2.1" opacity="0.9" />
      <circle cx="16" cy="16" r="3.4" fill="#FDE047" />
      <path d="M7 9.5C8.5 6.8 12 6 16 6H10C8 6 6.5 7.5 6.5 9.5V12C6.5 11 6.7 10 7 9.5Z" fill="white" opacity="0.4" />
    </svg>
  );
};

export const MeIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('me');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-bg`} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F9A8D4" />
          <stop offset="100%" stopColor="#9D174D" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="24" height="24" rx="8" fill={`url(#${id}-bg)`} stroke="rgba(255,255,255,0.6)" />
      <circle cx="16" cy="12.5" r="3.6" fill="#FFFFFF" />
      <path d="M9.8 23C10.5 19.6 13 17.8 16 17.8C19 17.8 21.5 19.6 22.2 23H9.8Z" fill="#FFFFFF" opacity="0.95" />
      <path d="M7 9.5C8.5 6.8 12 6 16 6H10C8 6 6.5 7.5 6.5 9.5V12C6.5 11 6.7 10 7 9.5Z" fill="white" opacity="0.38" />
    </svg>
  );
};

export const WaterDropIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('water');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-drop`} x1="16" y1="4" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#BAE6FD" />
          <stop offset="55%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      <path
        d="M16 4.5C16 4.5 7.5 13.8 7.5 19.5C7.5 24.2 11.3 28 16 28C20.7 28 24.5 24.2 24.5 19.5C24.5 13.8 16 4.5 16 4.5Z"
        fill={`url(#${id}-drop)`}
        stroke="rgba(255,255,255,0.75)"
        strokeWidth="1.1"
      />
      <path d="M12.2 15.5C11.4 17.3 11.4 20 12.6 21.8" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
    </svg>
  );
};

export const CapsuleIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('capsule');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-a`} x1="8" y1="8" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF85C0" />
          <stop offset="100%" stopColor="#DB2777" />
        </linearGradient>
        <linearGradient id={`${id}-b`} x1="14" y1="14" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#FBCFE8" />
        </linearGradient>
      </defs>
      <g transform="rotate(-45 16 16)">
        <rect x="6" y="10" width="20" height="12" rx="6" fill={`url(#${id}-b)`} stroke="rgba(255,255,255,0.8)" />
        <path d="M12 10H16V22H12C8.686 22 6 19.314 6 16C6 12.686 8.686 10 12 10Z" fill={`url(#${id}-a)`} />
        <path d="M9.5 12.5H21.5" stroke="white" strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />
      </g>
    </svg>
  );
};

export const StepsIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('steps');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-shoe`} x1="4" y1="6" x2="28" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="24" height="24" rx="8" fill={`url(#${id}-shoe)`} stroke="rgba(255,255,255,0.6)" />
      <ellipse cx="12.5" cy="14" rx="2.6" ry="4.4" transform="rotate(-12 12.5 14)" fill="#FFFFFF" />
      <ellipse cx="19.5" cy="18.5" rx="2.6" ry="4.4" transform="rotate(10 19.5 18.5)" fill="#FFFFFF" opacity="0.92" />
      <path d="M7 9.5C8.5 6.8 12 6 16 6H10C8 6 6.5 7.5 6.5 9.5V12C6.5 11 6.7 10 7 9.5Z" fill="white" opacity="0.38" />
    </svg>
  );
};

export const MedalIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('medal');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-gold`} x1="10" y1="11" x2="22" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <path d="M11 4H15L16.5 12H12.5L11 4Z" fill="#EC4899" />
      <path d="M17 4H21L19.5 12H15.5L17 4Z" fill="#F472B6" />
      <circle cx="16" cy="19" r="8" fill={`url(#${id}-gold)`} stroke="rgba(255,255,255,0.8)" strokeWidth="1.2" />
      <path d="M16 14.5L17.3 17.2L20.3 17.6L18.1 19.7L18.6 22.6L16 21.2L13.4 22.6L13.9 19.7L11.7 17.6L14.7 17.2L16 14.5Z" fill="#FFFBEB" />
    </svg>
  );
};

export const SparkleIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('sparkle');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-sp`} x1="6" y1="5" x2="26" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#F9A8D4" />
          <stop offset="100%" stopColor="#E879F9" />
        </linearGradient>
      </defs>
      <path
        d="M16 4L18.6 13.4L28 16L18.6 18.6L16 28L13.4 18.6L4 16L13.4 13.4L16 4Z"
        fill={`url(#${id}-sp)`}
      />
      <circle cx="24" cy="8" r="2" fill="#FEF08A" />
    </svg>
  );
};

export const BookIcon: React.FC<GlossyIconProps> = ({
  size = 24,
  className = '',
  'aria-hidden': ariaHidden = true,
}) => {
  const id = useIconUid('book');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden={ariaHidden}>
      <defs>
        <linearGradient id={`${id}-bk`} x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDBA74" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <rect x="6" y="4" width="20" height="24" rx="5" fill={`url(#${id}-bk)`} stroke="rgba(255,255,255,0.65)" />
      <rect x="10" y="9" width="12" height="3.5" rx="1.5" fill="#FFFFFF" opacity="0.92" />
      <path d="M10 16H21M10 20H18" stroke="rgba(255,255,255,0.85)" strokeWidth="2" strokeLinecap="round" />
      <path d="M8 7.5C9.5 6 12 5.5 15 5.5H10C8.5 5.5 7.5 6.5 7.5 8V10C7.5 9 7.7 8 8 7.5Z" fill="white" opacity="0.38" />
    </svg>
  );
};

export const SECTION_ICON_MAP: Record<SectionId, React.FC<GlossyIconProps>> = {
  today: TodayIcon,
  week: WeekIcon,
  sleep: SleepIcon,
  habits: HabitsIcon,
  study: StudyIcon,
  notes: NotesIcon,
  coaches: CoachesIcon,
  goals: GoalsIcon,
  me: MeIcon,
};
