// Все значки интерфейса — линейные иконки Lucide в одном стиле.
import type { LucideProps } from 'lucide-react'
import { ArrowDownLeft, Pencil, Coins, Database, FileSpreadsheet, Ellipsis, ArrowUpRight, ChevronLeft, ChevronRight, Download, House, List, PiggyBank, Plus, Scale, Settings, Share, Smartphone, Star, Trash2, Upload, Wallet, X, Cloud, Bell, Eye, EyeOff, Delete, Check, ChartPie, Folder, FolderOpen } from 'lucide-react'

const p: LucideProps = { size: 22, strokeWidth: 1.75, 'aria-hidden': true }

export const IconHome = () => <House {...p} />
export const IconList = () => <List {...p} />
export const IconJar = () => <Wallet {...p} />
export const IconSettings = () => <Settings {...p} />
export const IconPlus = () => <Plus {...p} strokeWidth={2.25} />
export const IconChevronLeft = () => <ChevronLeft {...p} />
export const IconChevronRight = () => <ChevronRight {...p} />
export const IconClose = () => <X {...p} />
export const IconTrash = () => <Trash2 {...p} size={18} />
export const IconDownload = () => <Download {...p} size={18} />
export const IconUpload = () => <Upload {...p} size={18} />
export const IconShare = () => <Share {...p} size={16} />
export const IconArrowDown = () => <ArrowDownLeft {...p} size={18} />
export const IconArrowUp = () => <ArrowUpRight {...p} size={18} />
export const IconPhone = () => <Smartphone {...p} />
export const IconSavings = ({ size = 16 }: { size?: number }) => <PiggyBank {...p} size={size} />
export const IconStar = () => <Star {...p} size={14} fill="currentColor" strokeWidth={0} />
export const IconScale = () => <Scale {...p} size={18} />
export const IconMore = () => <Ellipsis {...p} size={20} />
export const IconCoins = () => <Coins {...p} size={20} />
export const IconDatabase = () => <Database {...p} size={20} />
export const IconSheet = () => <FileSpreadsheet {...p} size={20} />
export const IconEdit = () => <Pencil {...p} size={18} />
export const IconCloud = () => <Cloud {...p} size={20} />
export const IconPlan = () => <ChartPie {...p} size={20} />
export const IconBell = () => <Bell {...p} size={18} />
export const IconEye = () => <Eye {...p} size={16} />
export const IconEyeOff = () => <EyeOff {...p} size={16} />
export const IconBackspace = () => <Delete {...p} size={22} />
export const IconCheck = ({ size = 28 }: { size?: number }) => <Check {...p} size={size} />
export const IconFolder = () => <Folder {...p} size={26} />
export const IconFolderOpen = () => <FolderOpen {...p} size={26} />
