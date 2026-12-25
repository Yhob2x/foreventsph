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

// Plans know a service by its slug only. A service an admin added later gets the general icon.
const SERVICE_KEYS: Record<string, string> = {
  photography: 'camera', videography: 'video', catering: 'utensils', venues: 'building-2', 'event-styling-florists': 'flower-2', 'event-coordinators': 'clipboard-list', 'hair-makeup': 'sparkles',
  'sounds-lights': 'speaker', 'hosts-entertainment': 'mic', 'cakes-desserts': 'cake', rentals: 'chair', souvenirs: 'gift', transportation: 'car',
}

export const ServiceIcon = ({ slug, className }: { slug: string | null | undefined; className?: string }) => <CategoryIcon iconKey={(slug && SERVICE_KEYS[slug]) || null} className={className} />
