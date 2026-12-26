<?php

namespace App\Support\ContentStudio;

use App\Support\LocalDate;
use Illuminate\Support\Carbon;

/** Whole Manila days, both ends included. */
final class ContentPeriod
{
    public const PRESETS = ['7d', '30d', 'month', 'custom'];

    private function __construct(public readonly Carbon $from, public readonly Carbon $to) {}

    /** @param array{period?: ?string, from?: ?string, to?: ?string} $filters validated */
    public static function from(array $filters): self
    {
        $today = LocalDate::now()->startOfDay();

        return match ($filters['period'] ?? '30d') {
            '7d' => new self($today->copy()->subDays(6), $today),
            'month' => new self($today->copy()->startOfMonth(), $today),
            'custom' => new self(Carbon::parse($filters['from'], LocalDate::TIMEZONE)->startOfDay(), Carbon::parse($filters['to'], LocalDate::TIMEZONE)->startOfDay()),
            default => new self($today->copy()->subDays(29), $today),
        };
    }

    public function days(): int
    {
        return (int) round($this->from->diffInDays($this->to)) + 1;
    }

    /** The same number of days just before this period. */
    public function previous(): self
    {
        return new self($this->from->copy()->subDays($this->days()), $this->from->copy()->subDay());
    }

    /** First instant, for timestamp columns. */
    public function since(): Carbon
    {
        return $this->from->copy()->utc();
    }

    /** First instant after the period. */
    public function until(): Carbon
    {
        return $this->to->copy()->addDay()->utc();
    }

    /** "December 2026" for a whole month, else "1–27 December 2026". */
    public function label(): string
    {
        if ($this->from->day === 1 && $this->to->isSameDay($this->from->copy()->endOfMonth())) {
            return $this->from->format('F Y');
        }

        return match (true) {
            $this->from->isSameDay($this->to) => $this->to->format('j F Y'),
            $this->from->isSameMonth($this->to, true) => $this->from->format('j').'–'.$this->to->format('j F Y'),
            $this->from->isSameYear($this->to) => $this->from->format('j F').' – '.$this->to->format('j F Y'),
            default => $this->from->format('j F Y').' – '.$this->to->format('j F Y'),
        };
    }

    /** @return array{from: string, to: string, label: string} */
    public function toArray(): array
    {
        return ['from' => $this->from->toDateString(), 'to' => $this->to->toDateString(), 'label' => $this->label()];
    }
}
