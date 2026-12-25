<?php

use App\Support\Discovery\SearchText;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * WP-9.8: the search dictionary admins manage (synonyms, aliases, spelling corrections), filled once with the words
 * that were in the code plus the launch list, and what search insights need on `search_logs`. Search logs still hold
 * no user, address or visitor id: `token` names the search, not the person. Additive only.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('search_terms', function (Blueprint $table) {
            $table->id();
            $table->string('kind', 16); // SearchTermKind
            $table->string('phrase', 100);
            // The phrase as search reads it (SearchText::key), so "Event places" and "event place" are one rule.
            $table->string('phrase_key', 100)->unique();
            $table->string('means', 100);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->index(['kind', 'is_active']);
        });

        $rows = [];
        foreach (require database_path('seeders/data/search_terms.php') as $kind => $meanings) {
            foreach ($meanings as $means => $phrases) {
                foreach ($phrases as $phrase) {
                    $rows[SearchText::key($phrase)] = ['kind' => $kind, 'phrase' => $phrase, 'phrase_key' => SearchText::key($phrase),
                        'means' => $means, 'is_active' => true, 'created_at' => now(), 'updated_at' => now()];
                }
            }
        }
        foreach (array_chunk(array_values($rows), 100) as $chunk) {
            DB::table('search_terms')->insert($chunk);
        }

        Schema::table('search_logs', function (Blueprint $table) {
            $table->char('token', 26)->nullable()->unique()->after('id');
            $table->string('normalized_term', 100)->nullable()->after('term');
            $table->string('corrected_term', 120)->nullable()->after('normalized_term');
            $table->foreignId('matched_category_id')->nullable()->after('corrected_term')->constrained('supplier_categories')->nullOnDelete();
            $table->json('filters')->nullable()->after('event_type_id');
            $table->unsignedInteger('duration_ms')->nullable()->after('result_count');
            $table->unsignedSmallInteger('profile_clicks')->default(0)->after('duration_ms');
            $table->unsignedSmallInteger('inquiries')->default(0)->after('profile_clicks');
        });
    }

    public function down(): void
    {
        Schema::table('search_logs', function (Blueprint $table) {
            $table->dropConstrainedForeignId('matched_category_id');
            $table->dropUnique(['token']);
            $table->dropColumn(['token', 'normalized_term', 'corrected_term', 'filters', 'duration_ms', 'profile_clicks', 'inquiries']);
        });
        Schema::dropIfExists('search_terms');
    }
};
