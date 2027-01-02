<?php

namespace App\Support;

use Closure;
use Throwable;

/** Runs the rows of a scheduled job one by one: a row that fails is reported, stays due for the next run, and never stops the others. */
final class EachRow
{
    public int $failed = 0;

    /** What the row counted; 0 when it failed. */
    public function run(Closure $row): int
    {
        try {
            return (int) $row();
        } catch (Throwable $e) {
            report($e);
            $this->failed++;

            return 0;
        }
    }

    /** Of an Artisan command: a failed row shows on the admin overview. */
    public function exitCode(): int
    {
        return $this->failed === 0 ? 0 : 1;
    }
}
