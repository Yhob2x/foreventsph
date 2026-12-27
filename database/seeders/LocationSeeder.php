<?php

namespace Database\Seeders;

use App\Models\Location;
use App\Support\Locations\LocationSlug;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Negros locations from the committed PSGC extract (config locations.data_file), produced by
 * `php artisan locations:import-psgc`. No codes are typed by hand.
 *
 * Rows are matched on psgc_code. New rows are active only if listed in OPEN_AT_LAUNCH. Existing rows
 * keep their is_active value so an admin's choice is never undone.
 */
class LocationSeeder extends Seeder
{
    /** Kabankalan and its neighbours (owner decision 2026-12-27). An admin opens the other Negros towns later (OD-19). */
    public const OPEN_AT_LAUNCH = ['kabankalan-city', 'candoni', 'cauayan', 'hinoba-an', 'ilog', 'sipalay-city'];

    public function run(): void
    {
        $path = config('locations.data_file');

        if (! is_file($path)) {
            $this->command?->warn("Locations not seeded: {$path} is missing. Import the official PSGC datafile with `php artisan locations:import-psgc` (docs/DEPLOYMENT.md).");

            return;
        }

        $rows = $this->read($path);
        $order = ['region' => 0, 'province' => 1, 'city' => 2, 'municipality' => 2];
        usort($rows, fn ($a, $b) => [$order[$a['type']], $a['name']] <=> [$order[$b['type']], $b['name']]);

        DB::transaction(function () use ($rows) {
            $idByCode = [];
            foreach ($rows as $i => $row) {
                $slug = $this->uniqueSlug(LocationSlug::for($row['name'], $row['type']), $row, $idByCode);

                $location = Location::firstOrNew(['psgc_code' => $row['psgc_code']]);
                if (! $location->exists) {
                    $location->slug = $slug;
                    $location->is_active = in_array($slug, self::OPEN_AT_LAUNCH, true);
                    $location->sort_order = ($i + 1) * 10;
                }

                $location->fill([
                    'name' => $row['name'],
                    'type' => $row['type'],
                    'parent_id' => $row['parent_psgc_code'] !== '' ? $idByCode[$row['parent_psgc_code']] : null,
                    'province_id' => $row['province_psgc_code'] !== '' ? $idByCode[$row['province_psgc_code']] : null,
                    'psgc_release' => $row['psgc_release'],
                ])->save();

                $idByCode[$row['psgc_code']] = $location->id;
            }
        });
    }

    /**
     * @param  array<string, string>  $row
     * @param  array<string, int>  $idByCode
     */
    private function uniqueSlug(string $slug, array $row, array $idByCode): string
    {
        $taken = Location::where('slug', $slug)->where('psgc_code', '!=', $row['psgc_code'])->exists();
        if (! $taken || $row['province_psgc_code'] === '') {
            return $slug;
        }

        $province = Location::find($idByCode[$row['province_psgc_code']] ?? null);

        return $province ? "{$slug}-{$province->slug}" : $slug;
    }

    /**
     * @return list<array<string, string>>
     */
    private function read(string $path): array
    {
        $handle = fopen($path, 'rb');
        $header = fgetcsv($handle, escape: '\\');
        $rows = [];
        while (($line = fgetcsv($handle, escape: '\\')) !== false) {
            if ($line === [null]) {
                continue;
            }
            $rows[] = array_combine($header, $line);
        }
        fclose($handle);

        return $rows;
    }
}
