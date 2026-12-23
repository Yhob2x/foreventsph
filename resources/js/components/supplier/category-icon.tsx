import {
  BuildingsIcon, CakeIcon, CameraIcon, CarIcon, ChairIcon, ClipboardListIcon, FlowerIcon, GiftIcon, MicrophoneIcon, SpeakerIcon, StarsIcon, TagsIcon, UtensilsIcon, VideoIcon,
  type DafynIcon,
} from 'dafyn'

// Only the icons the category seeder uses (icon_key = the seeded key), so the bundle stays small.
const ICONS: Record<string, DafynIcon> = {
  camera: CameraIcon,
  video: VideoIcon,
  utensils: UtensilsIcon,
  'building-2': BuildingsIcon,
  'flower-2': FlowerIcon,
  'clipboard-list': ClipboardListIcon,
  sparkles: StarsIcon,
  speaker: SpeakerIcon,
  mic: MicrophoneIcon,
  cake: CakeIcon,
  chair: ChairIcon,
  gift: GiftIcon,
  car: CarIcon,
}

export function CategoryIcon({ iconKey, className }: { iconKey: string | null; className?: string }) {
  const Icon = (iconKey && ICONS[iconKey]) || TagsIcon
  return <Icon aria-hidden="true" className={className} />
}
