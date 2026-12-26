<?php

namespace App\Support\ContentStudio;

use App\Enums\CaptionStyle;
use App\Enums\ContentCategory;
use App\Enums\ContentType;

/** Facebook captions from a post's data and texts (WP-9.19). Says only what the snapshot holds; admins edit the result. */
final class CaptionWriter
{
    /**
     * @param  array<string, mixed>  $payload
     * @param  array<string, mixed>  $design
     */
    public static function write(ContentType $type, array $payload, array $design, CaptionStyle $style): string
    {
        [$opening, $body, $call] = self::parts($type, $payload, $design, $style);
        $link = self::url($type, $payload);
        if ($style === CaptionStyle::Short) {
            return implode("\n\n", array_filter([$opening, $payload['basis'] ?? null, "{$call} {$link}"]));
        }

        return implode("\n\n", array_filter([$opening, $body, "{$call}\n{$link}"]));
    }

    /** The public page the post leads to. */
    public static function url(ContentType $type, array $payload): string
    {
        $path = match (true) {
            $payload['shape'] === 'supplier' => '/suppliers/'.rawurlencode($payload['supplier']['slug']),
            $payload['shape'] === 'category' => '/categories/'.rawurlencode($payload['slug']),
            $payload['shape'] === 'location' => '/locations/'.rawurlencode($payload['slug']),
            $type === ContentType::EventChecklist => '/event-planner',
            $type === ContentType::WhatIs, $type === ContentType::WhyJoin => '/about',
            default => '/',
        };

        return rtrim((string) config('app.url'), '/').$path;
    }

    /** @return list<string> */
    public static function hashtags(ContentType $type, array $payload): array
    {
        $place = $payload['shape'] === 'location' ? $payload['name'] : ($payload['location'] ?? $payload['supplier']['town'] ?? null);
        $service = $payload['shape'] === 'category' ? $payload['name'] : ($payload['category'] ?? $payload['supplier']['category'] ?? null);

        return array_values(array_unique(array_filter([
            '#foreventsPh', self::tag($place), '#NegrosEvents', self::tag($service),
            match (true) {
                $type->category() === ContentCategory::Education => '#EventPlanning',
                in_array($type, [ContentType::WeddingGuide, ContentType::SeasonWeddings], true) => '#WeddingPlanning',
                default => '#EventSuppliers',
            },
        ])));
    }

    private static function tag(?string $name): ?string
    {
        $words = $name === null ? '' : preg_replace('/[^\p{L}\p{N}]+/u', '', ucwords($name));

        return $words === '' ? null : "#{$words}";
    }

    /** @return array{string, string, string} opening, description, call to action */
    private static function parts(ContentType $type, array $payload, array $design, CaptionStyle $style): array
    {
        $headline = $design['headline'] !== '' ? $design['headline'] : $type->label();
        $end = preg_match('/[.!?]$/u', $headline) === 1 ? '' : '.';
        $hello = match ($style) {
            CaptionStyle::Friendly => 'Hello, Negros! ',
            default => '',
        };
        $browse = match ($style) {
            CaptionStyle::Professional => 'View the profiles on foreventsPh:',
            CaptionStyle::Friendly => 'Take a look and say hello to them:',
            CaptionStyle::Promotional => 'Planning an event? Start here:',
            CaptionStyle::Informative => 'See the details on foreventsPh:',
            CaptionStyle::Short => 'See them here:',
        };

        switch ($payload['shape']) {
            case 'ranking':
                $list = implode("\n", array_map(fn (array $entry) => ($payload['ordered'] ? "{$entry['place']}. " : '• ').$entry['name']
                    .(($detail = implode(', ', array_filter([$entry['category'], $entry['town']]))) === '' ? '' : " ({$detail})"), $payload['entries']));
                $lead = match ($style) {
                    CaptionStyle::Promotional => 'Looking for event suppliers? See who people are looking at.',
                    CaptionStyle::Friendly => 'See what people have been looking at lately.',
                    default => null,
                };

                return ["{$hello}{$headline}".($design['subtitle'] === '' ? $end : " ({$design['subtitle']})."), implode("\n\n", array_filter([$lead, $list, $payload['basis']])), $type->ranksCategories() ? 'Browse services on foreventsPh:' : $browse];
            case 'stats':
                $lines = array_map(fn (array $stat) => '• '.$stat['label'].': '.($stat['rows'] === [] ? number_format((int) $stat['value'])
                    : implode(', ', array_map(fn (array $row) => $row['name'].($row['value'] === null ? '' : " {$row['value']}"), $stat['rows']))),
                    array_filter($payload['stats'], fn (array $stat) => ! in_array($stat['key'], $design['hidden'] ?? [], true)));

                return ["{$hello}{$headline}{$end}", implode("\n", $lines)."\n\n".$payload['basis'], $style === CaptionStyle::Promotional ? 'Be part of it:' : 'Visit foreventsPh:'];
            case 'supplier':
                $supplier = $payload['supplier'];
                $where = $supplier['town'] === null ? '' : " in {$supplier['town']}";
                $what = $supplier['category'] === null ? 'an event supplier' : 'a business that offers '.mb_strtolower($supplier['category']);
                $opening = match ($style) {
                    CaptionStyle::Friendly => "Say hello to {$supplier['name']}, {$what}{$where}!",
                    CaptionStyle::Promotional => "Planning an event? Take a look at {$supplier['name']}, {$what}{$where}.",
                    default => "{$headline}: {$supplier['name']}, {$what}{$where}.",
                };
                $intro = $supplier['intro'] === null || in_array('intro', $design['hidden'] ?? [], true) ? null : "In their words: \"{$supplier['intro']}\"";

                return [$opening, implode("\n\n", array_filter([
                    $payload['item'] === null ? null : ($type === ContentType::FeaturedService ? 'Service: ' : 'Album: ').$payload['item'],
                    $intro, $supplier['services'] === [] ? null : 'Services: '.implode(', ', $supplier['services']).'.', $payload['basis'],
                ])), 'See their work and send a message:'];
            case 'category':
            case 'location':
                $count = $payload['count'] === 1 ? '1 published supplier' : "{$payload['count']} published suppliers";
                $lines = in_array('lines', $design['hidden'] ?? [], true) || $payload['lines'] === [] ? null
                    : implode("\n", array_map(fn (array $line) => "• {$line['name']}: {$line['value']}", $payload['lines']));

                return ["{$hello}{$headline}", implode("\n\n", array_filter([$design['description'] ?: null, in_array('count', $design['hidden'] ?? [], true) ? null : "{$payload['name']}: {$count} on foreventsPh.", $lines])),
                    $payload['shape'] === 'category' ? 'Browse the suppliers:' : 'See who is near you:'];
            default:
                $points = implode("\n", array_map(fn (string $point, int $i) => ($i + 1).". {$point}", $design['points'], array_keys($design['points'])));
                $figure = isset($payload['figure']) ? "{$payload['figure']['label']}: ".number_format($payload['figure']['value']) : null;

                return ["{$hello}{$headline}".($type->startsEmpty() ? '' : $end), implode("\n\n", array_filter([$design['subtitle'] === '' ? null : $design['subtitle'].(preg_match('/[.!?]$/u', $design['subtitle']) === 1 ? '' : '.'), $figure, $design['description'] ?: null, $points ?: null])),
                    match ($style) {
                        CaptionStyle::Friendly => 'Save this post for later, and visit us here:',
                        CaptionStyle::Promotional => ($design['cta'] !== '' ? $design['cta'] : 'Find your event suppliers').':',
                        default => 'Visit foreventsPh:',
                    }];
        }
    }
}
