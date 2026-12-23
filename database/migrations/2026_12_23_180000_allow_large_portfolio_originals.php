<?php

use App\Support\Database\MySqlSchema;
use Illuminate\Database\Migrations\Migration;

/**
 * Uploads accept images up to 50 MB (StoreSupplierImageRequest), but the first schema capped portfolio
 * originals at 10 MB, so a larger photo failed with a server error on MySQL. Widens the check; no data changes.
 */
return new class extends Migration
{
    private const NAME = 'media_assets_portfolio_size_check';

    public function up(): void
    {
        MySqlSchema::dropCheck('media_assets', self::NAME);
        MySqlSchema::addCheck('media_assets', self::NAME, "`collection` <> 'portfolio' OR `size_bytes` <= 52428800");
    }

    public function down(): void
    {
        // Originals over 10 MB may exist by now; the old limit would refuse to come back, so the wider one stays.
    }
};
