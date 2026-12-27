import './styles/index.css';

// Utilities
export { cn } from './lib/cn';

// Brand Identity
export {
  BrandMark,
  type BrandMarkProps,
  type BrandMarkSize,
  type BrandMarkVariant,
} from './components/brand/BrandMark';

// Providers & Notifications
export {
  AccountingUiProvider,
  ThemeProvider,
  useAccountingUi,
  useOptionalAccountingUi,
  type AccountingUiContextValue,
  type AccountingUiProviderProps,
  type Direction,
  type ResolvedThemeMode,
  type ThemeMode,
} from './providers/AccountingUiProvider';
export { notify, type NotifyPromiseMessages } from './providers/notify';
export {
  ErrorBoundary,
  type ErrorBoundaryFallbackContext,
  type ErrorBoundaryProps,
} from './components/feedback/ErrorBoundary';

// Motion Primitives (Framer Motion)
export {
  AnimatedCard,
  PageTransition,
  StaggerGrid,
  type AnimatedCardProps,
  type PageTransitionProps,
  type StaggerGridProps,
} from './components/motion/MotionPrimitives';

// Financial Charts (Recharts)
export {
  FinancialAreaChart,
  FinancialBarChart,
  FinancialDonutChart,
  type FinancialAreaChartProps,
  type FinancialBarChartProps,
  type FinancialChartSeries,
  type FinancialDonutChartProps,
  type FinancialDonutSlice,
} from './components/charts/FinancialCharts';

// Formal Document Preview
export {
  DocumentPreviewCard,
  type DocumentPreviewCardProps,
} from './components/documents/DocumentPreviewCard';

// CSS Grid & Layout System
export {
  Grid,
  GridItem,
  type GridColumns,
  type GridGap,
  type GridItemProps,
  type GridProps,
  type GridSpan,
} from './components/layout/Grid';
export { AppShell, type AppShellProps } from './components/layout/AppShell';
export { PageHeader, type BreadcrumbItem, type PageHeaderProps } from './components/layout/PageHeader';
export { SectionCard, type SectionCardProps } from './components/layout/SectionCard';
export {
  KpiCard,
  type KpiAccentTone,
  type KpiCardProps,
  type KpiTrendDirection,
} from './components/layout/KpiCard';

// Primitives
export { Button, type ButtonProps, type ButtonSize, type ButtonVariant } from './components/primitives/Button';
export { Input, type InputProps } from './components/primitives/Input';
export { Textarea, type TextareaProps } from './components/primitives/Textarea';
export { Label, type LabelProps } from './components/primitives/Label';
export { FormField, type FormFieldProps } from './components/primitives/FormField';
export {
  Select,
  StyledSelect,
  type SelectProps,
  type SelectSize,
  type StyledSelectProps,
} from './components/primitives/Select';
export {
  Switch,
  SwitchCard,
  type SwitchCardProps,
  type SwitchProps,
} from './components/primitives/Switch';
export {
  SaudiRiyalSymbol,
  type SaudiRiyalSymbolProps,
} from './components/primitives/SaudiRiyalSymbol';
export { Badge, type BadgeProps, type BadgeVariant } from './components/primitives/Badge';
export {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './components/primitives/Card';
export { Tabs, TabsContent, TabsList, TabsTrigger } from './components/primitives/Tabs';
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './components/primitives/Tooltip';
export { Skeleton } from './components/primitives/Skeleton';
export { EmptyState, type EmptyStateProps } from './components/primitives/EmptyState';
export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './components/primitives/DropdownMenu';
export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogOverlay,
  DialogPortal,
  DialogTrigger,
  type DialogContentProps,
  type DialogSize,
} from './components/primitives/Dialog';
export { ConfirmDialog, type ConfirmDialogProps } from './components/primitives/ConfirmDialog';
export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  type SheetContentProps,
  type SheetSide,
  type SheetSize,
} from './components/primitives/Sheet';
export {
  DataTable,
  type DataTableColumn,
  type DataTableProps,
  type ServerPaginationConfig,
} from './components/primitives/DataTable';
export { FinancialAmount, type FinancialAmountProps } from './components/primitives/FinancialAmount';

// Odoo-Style Smart Components
export {
  SmartSelect,
  type SmartSelectOption,
  type SmartSelectProps,
} from './components/smart/SmartSelect';
export {
  SmartStatButtons,
  type SmartStatButtonItem,
  type SmartStatButtonsProps,
} from './components/smart/SmartStatButtons';
export {
  StatusRibbon,
  type StatusRibbonProps,
  type StatusRibbonStep,
} from './components/smart/StatusRibbon';
export {
  SmartLineItemsGrid,
  createEmptyLineItem,
  type SmartLineItemRow,
  type SmartLineItemsGridLabels,
  type SmartLineItemsGridProps,
} from './components/smart/SmartLineItemsGrid';
