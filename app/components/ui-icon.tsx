import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  Clock3,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Mail,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Upload,
  UserRound,
  UsersRound,
  Vote,
  WalletCards,
  X,
  type LucideIcon,
} from "lucide-react";

export type AppIconName =
  | "dashboard"
  | "organization"
  | "elections"
  | "voters"
  | "candidates"
  | "results"
  | "bar-chart"
  | "finance"
  | "members"
  | "activity"
  | "settings"
  | "building"
  | "users"
  | "plus"
  | "arrow-up-right"
  | "user"
  | "copy"
  | "external-link"
  | "check"
  | "success"
  | "warning"
  | "close"
  | "loader"
  | "logout"
  | "upload"
  | "download"
  | "spreadsheet"
  | "mail"
  | "calendar"
  | "shield"
  | "clock"
  | "search"
  | "credit-card"
  | "clipboard"
  | "chevron-right";

const icons: Record<AppIconName, LucideIcon> = {
  dashboard: LayoutDashboard,
  organization: Building2,
  elections: Vote,
  voters: UsersRound,
  candidates: UserRound,
  results: BarChart3,
  "bar-chart": BarChart3,
  finance: WalletCards,
  members: UsersRound,
  activity: Activity,
  settings: Settings2,
  building: Building2,
  users: UsersRound,
  plus: Plus,
  "arrow-up-right": ArrowUpRight,
  user: UserRound,
  copy: Copy,
  "external-link": ExternalLink,
  check: Check,
  success: CheckCircle2,
  warning: CircleAlert,
  close: X,
  loader: LoaderCircle,
  logout: LogOut,
  upload: Upload,
  download: Download,
  spreadsheet: FileSpreadsheet,
  mail: Mail,
  calendar: CalendarDays,
  shield: ShieldCheck,
  clock: Clock3,
  search: Search,
  "credit-card": CreditCard,
  clipboard: ClipboardList,
  "chevron-right": ChevronRight,
};

export function AppIcon({
  name,
  size = 18,
  className,
}: {
  name: AppIconName;
  size?: number;
  className?: string;
}) {
  const Icon = icons[name];
  return (
    <Icon
      aria-hidden="true"
      focusable="false"
      size={size}
      strokeWidth={1.8}
      className={className}
    />
  );
}
