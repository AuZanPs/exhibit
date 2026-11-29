/**
 * The one door to the icon set: Hugeicons Free (core-free-icons +
 * @hugeicons/react). Screens import icons from here, never from the package,
 * so a swap or a rename happens in this file only.
 */
import { forwardRef, type ComponentType, type SVGProps } from 'react';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';
import {
  Add01Icon,
  Alert02Icon,
  Analytics01Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowReloadHorizontalIcon,
  ArrowRight01Icon,
  ArrowUpDownIcon,
  ArrowUpRight01Icon,
  BookOpen01Icon,
  Calendar03Icon,
  Cancel01Icon,
  CheckListIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  CloudUploadIcon,
  Coins01Icon,
  Copy01Icon,
  DashboardSquare01Icon,
  Delete02Icon,
  Download04Icon,
  File02Icon,
  FileImportIcon,
  FilterIcon,
  Flag01Icon,
  InformationCircleIcon,
  KeyboardIcon,
  LibraryIcon,
  LockKeyIcon,
  Logout01Icon,
  Menu01Icon,
  Moon02Icon,
  MoreHorizontalIcon,
  PauseIcon,
  PencilEdit01Icon,
  PlayIcon,
  QuoteDownIcon,
  RepeatIcon,
  Search01Icon,
  SecurityCheckIcon,
  Settings02Icon,
  Shield01Icon,
  SparklesIcon,
  Sun03Icon,
  Task01Icon,
  TextIcon,
  Tick02Icon,
  UserGroupIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons';

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'color' | 'ref'> & {
  size?: number | string;
  strokeWidth?: number;
  color?: string;
};

export type Icon = ComponentType<IconProps>;

function wrap(data: IconSvgElement, name: string): Icon {
  const Wrapped = forwardRef<SVGSVGElement, IconProps>(function ExhibitIcon(
    { size = 20, strokeWidth = 1.75, color = 'currentColor', ...rest },
    ref,
  ) {
    return (
      <HugeiconsIcon
        ref={ref}
        icon={data}
        size={size}
        color={color}
        strokeWidth={strokeWidth}
        aria-hidden="true"
        focusable="false"
        {...rest}
      />
    );
  });
  Wrapped.displayName = name;
  return Wrapped;
}

export const AddIcon = wrap(Add01Icon, 'AddIcon');
export const AlertIcon = wrap(Alert02Icon, 'AlertIcon');
export const ChartIcon = wrap(Analytics01Icon, 'ChartIcon');
export const ChevronDownIcon = wrap(ArrowDown01Icon, 'ChevronDownIcon');
export const ChevronLeftIcon = wrap(ArrowLeft01Icon, 'ChevronLeftIcon');
export const ChevronRightIcon = wrap(ArrowRight01Icon, 'ChevronRightIcon');
export const RefreshIcon = wrap(ArrowReloadHorizontalIcon, 'RefreshIcon');
export const SortIcon = wrap(ArrowUpDownIcon, 'SortIcon');
export const ArrowUpRightIcon = wrap(ArrowUpRight01Icon, 'ArrowUpRightIcon');
export const BookIcon = wrap(BookOpen01Icon, 'BookIcon');
export const CalendarIcon = wrap(Calendar03Icon, 'CalendarIcon');
export const CloseIcon = wrap(Cancel01Icon, 'CloseIcon');
export const ChecklistIcon = wrap(CheckListIcon, 'ChecklistIcon');
export const CheckCircleIcon = wrap(CheckmarkCircle02Icon, 'CheckCircleIcon');
export const ClockIcon = wrap(Clock01Icon, 'ClockIcon');
export const UploadIcon = wrap(CloudUploadIcon, 'UploadIcon');
export const CoinsIcon = wrap(Coins01Icon, 'CoinsIcon');
export const CopyIcon = wrap(Copy01Icon, 'CopyIcon');
export const DashboardIcon = wrap(DashboardSquare01Icon, 'DashboardIcon');
export const DeleteIcon = wrap(Delete02Icon, 'DeleteIcon');
export const DownloadIcon = wrap(Download04Icon, 'DownloadIcon');
export const FileIcon = wrap(File02Icon, 'FileIcon');
export const ImportIcon = wrap(FileImportIcon, 'ImportIcon');
export const FilterIcon2 = wrap(FilterIcon, 'FilterIcon');
export const FlagIcon = wrap(Flag01Icon, 'FlagIcon');
export const InfoIcon = wrap(InformationCircleIcon, 'InfoIcon');
export const KeyboardIcon2 = wrap(KeyboardIcon, 'KeyboardIcon');
export const LibraryIcon2 = wrap(LibraryIcon, 'LibraryIcon');
export const LockIcon = wrap(LockKeyIcon, 'LockIcon');
export const LogoutIcon = wrap(Logout01Icon, 'LogoutIcon');
export const MenuIcon = wrap(Menu01Icon, 'MenuIcon');
export const MoonIcon = wrap(Moon02Icon, 'MoonIcon');
export const MoreIcon = wrap(MoreHorizontalIcon, 'MoreIcon');
export const PauseIcon2 = wrap(PauseIcon, 'PauseIcon');
export const EditIcon = wrap(PencilEdit01Icon, 'EditIcon');
export const PlayIcon2 = wrap(PlayIcon, 'PlayIcon');
export const QuoteIcon = wrap(QuoteDownIcon, 'QuoteIcon');
export const RedraftIcon = wrap(RepeatIcon, 'RedraftIcon');
export const SearchIcon = wrap(Search01Icon, 'SearchIcon');
export const VerifiedIcon = wrap(SecurityCheckIcon, 'VerifiedIcon');
export const SettingsIcon = wrap(Settings02Icon, 'SettingsIcon');
export const ShieldIcon = wrap(Shield01Icon, 'ShieldIcon');
export const SparkIcon = wrap(SparklesIcon, 'SparkIcon');
export const SunIcon = wrap(Sun03Icon, 'SunIcon');
export const TaskIcon = wrap(Task01Icon, 'TaskIcon');
export const TextIcon2 = wrap(TextIcon, 'TextIcon');
export const CheckIcon = wrap(Tick02Icon, 'CheckIcon');
export const TeamIcon = wrap(UserGroupIcon, 'TeamIcon');
export const ViewIcon2 = wrap(ViewIcon, 'ViewIcon');

/** The Exhibit mark: a case file with an evidence tab. */
export function LogoMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path
        d="M4.5 4.5h9.25L19.5 9.25V19.5h-15z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M8 12.25h8M8 15.75h5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <rect x="12.5" y="2" width="8.5" height="4.5" rx="1" fill="var(--signal)" />
    </svg>
  );
}
