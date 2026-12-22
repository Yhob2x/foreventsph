<?php

namespace App\Console\Commands;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use RuntimeException;

/**
 * Builds database/seeders/data/psgc-negros.csv from the official PSGC publication datafile
 * (Philippine Statistics Authority), saved as CSV. No location codes are typed by hand
 * (docs/DATABASE_DESIGN.md §9).
 */
#[Signature('locations:import-psgc {source : Path to the PSA PSGC datafile saved as CSV (UTF-8)} {--release= : PSGC release label, e.g. 2025-Q1} {--output= : Output path (defaults to config locations.data_file)}')]
#[Description('Extract Negros region, provinces, cities and municipalities from the official PSGC CSV')]
class ImportPsgcLocations extends Command
{
    private const LEVELS = ['reg' => 'region', 'prov' => 'province', 'city' => 'city', 'mun' => 'municipality'];

    public function handle(): int
    {
        $release = (string) $this->option('release');
        if ($release === '') {
            $this->error('--release is required (the PSGC release you downloaded, e.g. 2025-Q1).');

            return self::FAILURE;
        }

        try {
            $rows = $this->readSource((string) $this->argument('source'));
            $locations = $this->extract($rows, $release);
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $output = (string) ($this->option('output') ?: config('locations.data_file'));
        $this->write($output, $locations);

        $counts = array_count_values(array_column($locations, 'type'));
        ksort($counts);
        $this->info('Wrote '.count($locations)." locations to {$output}: ".json_encode($counts));

        return self::SUCCESS;
    }

    /**
     * @return list<array{code: string, name: string, level: string}>
     */
    private function readSource(string $path): array
    {
        if (! is_file($path)) {
            throw new RuntimeException("Source file not found: {$path}");
        }

        $handle = fopen($path, 'rb');
        $header = fgetcsv($handle, escape: '\\');
        if ($header === false) {
            throw new RuntimeException('The source file is empty.');
        }

        $header = array_map(fn ($h) => strtolower(trim(preg_replace('/^\xEF\xBB\xBF/', '', (string) $h))), $header);
        $codeCol = $this->findColumn($header, fn ($h) => str_contains($h, 'psgc'));
        $nameCol = $this->findColumn($header, fn ($h) => $h === 'name');
        $levelCol = $this->findColumn($header, fn ($h) => str_contains($h, 'geographic level'));

        $rows = [];
        while (($line = fgetcsv($handle, escape: '\\')) !== false) {
            $code = preg_replace('/\D/', '', (string) ($line[$codeCol] ?? ''));
            if ($code === '') {
                continue;
            }
            $rows[] = [
                'code' => str_pad($code, 10, '0', STR_PAD_LEFT),
                'name' => trim((string) ($line[$nameCol] ?? '')),
                'level' => strtolower(trim((string) ($line[$levelCol] ?? ''))),
            ];
        }
        fclose($handle);

        return $rows;
    }

    /**
     * @param  list<string>  $header
     * @param  callable(string): bool  $match
     */
    private function findColumn(array $header, callable $match): int
    {
        foreach ($header as $i => $h) {
            if ($match($h)) {
                return $i;
            }
        }

        throw new RuntimeException('Unexpected PSGC header. Need "10-digit PSGC", "Name" and "Geographic Level" columns; got: '.implode(', ', $header));
    }

    /**
     * 10-digit PSGC: region (2) + province (3) + city/municipality (2) + barangay (3).
     *
     * @param  list<array{code: string, name: string, level: string}>  $rows
     * @return list<array<string, string>>
     */
    private function extract(array $rows, string $release): array
    {
        $wanted = array_map('strtolower', config('locations.provinces'));
        $provinces = array_values(array_filter($rows, fn ($r) => $r['level'] === 'prov' && in_array(strtolower($r['name']), $wanted, true)));

        if (count($provinces) !== count($wanted)) {
            throw new RuntimeException('Expected provinces not found in the datafile: '.implode(', ', config('locations.provinces')));
        }

        $regionCodes = array_unique(array_map(fn ($p) => substr($p['code'], 0, 2).'00000000', $provinces));
        $regions = array_values(array_filter($rows, fn ($r) => $r['level'] === 'reg' && in_array($r['code'], $regionCodes, true)));
        if (count($regions) !== count($regionCodes)) {
            throw new RuntimeException('Region row(s) for the Negros provinces not found in the datafile.');
        }

        $allProvincePrefixes = array_map(fn ($r) => substr($r['code'], 0, 5), array_filter($rows, fn ($r) => $r['level'] === 'prov'));
        $provinceByPrefix = [];
        foreach ($provinces as $p) {
            $provinceByPrefix[substr($p['code'], 0, 5)] = $p;
        }
        $provinceByName = array_column($provinces, null, 'name');
        $independent = config('locations.independent_cities');

        $out = [];
        foreach ($regions as $r) {
            $out[] = $this->row($r, 'region', null, null, $release);
        }
        foreach ($provinces as $p) {
            $out[] = $this->row($p, 'province', substr($p['code'], 0, 2).'00000000', null, $release);
        }

        $unmapped = [];
        foreach ($rows as $r) {
            if (! in_array($r['level'], ['city', 'mun'], true) || ! in_array(substr($r['code'], 0, 2).'00000000', $regionCodes, true)) {
                continue;
            }

            $prefix = substr($r['code'], 0, 5);
            if (isset($provinceByPrefix[$prefix])) {
                $province = $provinceByPrefix[$prefix];
                $out[] = $this->row($r, self::LEVELS[$r['level']], $province['code'], $province['code'], $release);

                continue;
            }

            if (in_array($prefix, $allProvincePrefixes, true)) {
                continue; // belongs to another province in the same region (e.g. Siquijor): out of scope
            }

            $provinceName = collect($independent)->first(fn ($prov, $fragment) => str_contains(strtolower($r['name']), $fragment));
            if ($provinceName === null || ! isset($provinceByName[$provinceName])) {
                $unmapped[] = $r['name'];

                continue;
            }

            $province = $provinceByName[$provinceName];
            $out[] = $this->row($r, self::LEVELS[$r['level']], substr($r['code'], 0, 2).'00000000', $province['code'], $release);
        }

        if ($unmapped !== []) {
            throw new RuntimeException('Independent cities without a province mapping in config/locations.php: '.implode(', ', $unmapped));
        }

        return $out;
    }

    /**
     * @param  array{code: string, name: string, level: string}  $r
     * @return array<string, string>
     */
    private function row(array $r, string $type, ?string $parent, ?string $province, string $release): array
    {
        return [
            'psgc_code' => $r['code'],
            'name' => $r['name'],
            'type' => $type,
            'parent_psgc_code' => $parent ?? '',
            'province_psgc_code' => $province ?? '',
            'psgc_release' => $release,
        ];
    }

    /**
     * @param  list<array<string, string>>  $locations
     */
    private function write(string $path, array $locations): void
    {
        if (! is_dir(dirname($path))) {
            mkdir(dirname($path), 0755, true);
        }

        $handle = fopen($path, 'wb');
        fputcsv($handle, ['psgc_code', 'name', 'type', 'parent_psgc_code', 'province_psgc_code', 'psgc_release'], escape: '\\');
        foreach ($locations as $location) {
            fputcsv($handle, array_values($location), escape: '\\');
        }
        fclose($handle);
    }
}
