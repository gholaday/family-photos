import {
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Download,
  LogOut,
  Play,
  RefreshCw,
  SquareCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";

// lucide-react is shadcn's icon set; this maps the app's names onto it.
const ICONS = {
  upload: Upload,
  download: Download,
  select: SquareCheck,
  refresh: RefreshCw,
  logout: LogOut,
  close: X,
  left: ChevronLeft,
  right: ChevronRight,
  play: Play,
  live: CircleDot,
  delete: Trash2,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  const Svg = ICONS[name];
  return (
    <Svg
      // Inline size wins over the components' default icon size.
      style={{ width: size, height: size }}
      strokeWidth={2}
      fill={name === "play" ? "currentColor" : "none"}
      aria-hidden
    />
  );
}
