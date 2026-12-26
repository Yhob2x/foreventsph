import { Button } from '@/components/ui/button'

export function SlidePicker({ slide, slides, onChange }: { slide: number; slides: number; onChange: (slide: number) => void }) {
  return (
    <div role="group" aria-label="Slides" className="flex items-center justify-between gap-3 text-sm">
      <Button variant="outline" className="h-11" disabled={slide <= 1} onClick={() => onChange(slide - 1)}>Previous slide</Button>
      <span className="tabular-nums">Slide {slide} of {slides}</span>
      <Button variant="outline" className="h-11" disabled={slide >= slides} onClick={() => onChange(slide + 1)}>Next slide</Button>
    </div>
  )
}
