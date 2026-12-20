import {
  Building2, Cake, Camera, ClipboardList, Flower2, Mic, Sparkles, Speaker, Tags, Utensils, Video, type LucideIcon,
} from 'lucide-react'

// Only the icons the category seeder uses (icon_key = Lucide name), so the bundle stays small.
const ICONS: Record<string, LucideIcon> = {
  camera: Camera,
  video: Video,
  utensils: Utensils,
  'building-2': Building2,
  'flower-2': Flower2,
  'clipboard-list': ClipboardList,
  sparkles: Sparkles,
  speaker: Speaker,
  mic: Mic,
  cake: Cake,
}

export function CategoryIcon({ iconKey, className }: { iconKey: string | null; className?: string }) {
  const Icon = (iconKey && ICONS[iconKey]) || Tags
  return <Icon aria-hidden="true" className={className} />
}
