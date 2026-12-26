<?php

namespace Tests\Feature\Database;

use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Permission;
use Tests\TestCase;

/** WP-9.18: help chats that exist become tickets, and rolling back keeps them without showing internal notes. */
class SupportTicketMigrationTest extends TestCase
{
    use DatabaseMigrations;

    public function test_existing_chats_become_tickets_and_go_back(): void
    {
        $migration = require database_path('migrations/2027_01_03_100000_turn_help_chats_into_support_tickets.php');
        $migration->down();
        $at = '2026-12-20 01:00:00';
        $chat = function (string $status, bool $answered) use ($at): int {
            $id = DB::table('support_threads')->insertGetId(['ulid' => strtolower((string) str()->ulid()), 'user_id' => User::factory()->create()->id, 'status' => $status, 'last_message_at' => $at, 'created_at' => $at, 'updated_at' => $at]);
            foreach ($answered ? [false, true] : [false] as $fromAdmin) {
                DB::table('support_messages')->insert(['ulid' => strtolower((string) str()->ulid()), 'support_thread_id' => $id, 'from_admin' => $fromAdmin, 'body' => 'Hello', 'created_at' => $at, 'updated_at' => $at]);
            }

            return $id;
        };
        $ids = [$chat('waiting', false), $chat('waiting', true), $chat('answered', true), $chat('closed', true)];

        $migration->up();
        $rows = DB::table('support_threads')->orderBy('id')->get();
        $this->assertSame(['new', 'waiting_for_admin', 'waiting_for_customer', 'closed'], $rows->pluck('status')->all());
        $this->assertSame([null, $at, $at, $at], $rows->pluck('first_response_at')->all());
        $this->assertCount(4, $rows->pluck('ticket_number')->filter()->unique());
        $this->assertSame([$ids[0], $ids[1]], DB::table('support_messages')->where('from_admin', false)->whereNull('read_at')->orderBy('id')->pluck('support_thread_id')->all());

        // A second ticket of the same person and a note, then back: one chat with both questions, no note.
        $second = DB::table('support_threads')->insertGetId(['ulid' => strtolower((string) str()->ulid()), 'ticket_number' => 'FP-SECOND', 'user_id' => $rows[0]->user_id, 'status' => 'resolved', 'last_message_at' => '2026-12-21 01:00:00', 'created_at' => $at, 'updated_at' => $at]);
        foreach ([['More', false], ['HIDDEN', true]] as [$body, $note]) {
            DB::table('support_messages')->insert(['ulid' => strtolower((string) str()->ulid()), 'support_thread_id' => $second, 'from_admin' => $note, 'is_internal_note' => $note, 'body' => $body, 'created_at' => $at, 'updated_at' => $at]);
        }
        $migration->down();
        $this->assertFalse(Schema::hasTable('support_attachments'));
        $this->assertSame(1, DB::table('support_threads')->where('user_id', $rows[0]->user_id)->count());
        $this->assertSame(2, DB::table('support_messages')->where('support_thread_id', $second)->count());
        $this->assertSame(0, DB::table('support_messages')->where('body', 'HIDDEN')->count());
        $migration->up();
    }

    /** An installed site has its roles before this migration; an empty database does not. */
    public function test_the_admin_roles_of_an_installed_site_get_the_permission(): void
    {
        $this->seed(RoleSeeder::class);
        $migration = require database_path('migrations/2027_01_03_100000_turn_help_chats_into_support_tickets.php');
        $migration->down();
        $this->assertSame(0, Permission::query()->where('name', 'support.manage')->count());
        $migration->up();
        $this->assertSame(['admin', 'super_admin'], Permission::findByName('support.manage', 'web')->roles->pluck('name')->sort()->values()->all());
    }
}
