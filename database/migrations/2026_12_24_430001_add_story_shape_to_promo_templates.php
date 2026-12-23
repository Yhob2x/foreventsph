<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Promo Studio Story shape (1080×1920, audit R15): every template that comes in portrait also comes as a Story. */
return new class extends Migration
{
    public function up(): void
    {
        $this->each(fn (array $ratios) => in_array('portrait', $ratios, true) && ! in_array('story', $ratios, true) ? [...$ratios, 'story'] : $ratios);
    }

    public function down(): void
    {
        DB::table('promo_designs')->where('ratio', 'story')->update(['ratio' => 'portrait']);
        $this->each(fn (array $ratios) => array_values(array_diff($ratios, ['story'])));
    }

    /** @param callable(list<string>): list<string> $change */
    private function each(callable $change): void
    {
        foreach (DB::table('promo_templates')->pluck('ratios', 'id') as $id => $json) {
            $ratios = json_decode($json, true);
            $next = $change($ratios);
            if ($next !== $ratios && $next !== []) {
                DB::table('promo_templates')->where('id', $id)->update(['ratios' => json_encode($next)]);
            }
        }
    }
};
