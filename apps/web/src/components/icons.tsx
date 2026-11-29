/**
 * The one door to the icon set (Hugeicons Free, MIT). Pages import icons from
 * here, never from the package, so a swap happens in this file only.
 */
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import {
  Add01Icon,
  Alert02Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Calendar03Icon,
  Cancel01Icon,
  ChartUpIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Copy01Icon,
  CreditCardIcon,
  DashboardSquare01Icon,
  Delete02Icon,
  Download04Icon,
  Invoice01Icon,
  Link01Icon,
  LiveStreaming01Icon,
  Logout01Icon,
  Moon02Icon,
  PencilEdit02Icon,
  RefreshIcon as Refresh,
  Settings02Icon,
  Sun03Icon,
  Tick02Icon,
  UserGroupIcon,
  Wallet01Icon,
} from '@hugeicons/core-free-icons';

type IconProps = { size?: number; className?: string; strokeWidth?: number };

function make(icon: IconSvgElement) {
  return function Icon({ size = 20, className, strokeWidth = 1.7 }: IconProps) {
    return (
      <HugeiconsIcon
        icon={icon}
        size={size}
        strokeWidth={strokeWidth}
        className={className}
        aria-hidden="true"
      />
    );
  };
}

export const PlusIcon = make(Add01Icon);
export const AlertIcon = make(Alert02Icon);
export const ChevronLeftIcon = make(ArrowLeft01Icon);
export const ChevronRightIcon = make(ArrowRight01Icon);
export const CalendarIcon = make(Calendar03Icon);
export const XIcon = make(Cancel01Icon);
export const ChartIcon = make(ChartUpIcon);
export const CheckCircleIcon = make(CheckmarkCircle02Icon);
export const ClockIcon = make(Clock01Icon);
export const CopyIcon = make(Copy01Icon);
export const CardIcon = make(CreditCardIcon);
export const HomeIcon = make(DashboardSquare01Icon);
export const TrashIcon = make(Delete02Icon);
export const DownloadIcon = make(Download04Icon);
export const SlipIcon = make(Invoice01Icon);
export const LinkIcon = make(Link01Icon);
export const LiveIcon = make(LiveStreaming01Icon);
export const LogOutIcon = make(Logout01Icon);
export const MoonIcon = make(Moon02Icon);
export const EditIcon = make(PencilEdit02Icon);
export const SunIcon = make(Sun03Icon);
export const RefreshIcon = make(Refresh);
export const SettingsIcon = make(Settings02Icon);
export const CheckIcon = make(Tick02Icon);
export const HostsIcon = make(UserGroupIcon);
export const WalletIcon = make(Wallet01Icon);

/** The Hostroll mark: a spotlight, four rays around a lit centre. */
export function LogoMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="4.2" fill="currentColor" />
      <path
        d="M12 2.5v3.2M12 18.3v3.2M2.5 12h3.2M18.3 12h3.2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
