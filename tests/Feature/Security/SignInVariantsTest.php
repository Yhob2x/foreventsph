<?php

namespace Tests\Feature\Security;

use App\Models\AuditLog;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Session;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SignInVariantsTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'correct-horse-battery';

    private const EMAIL = 'kiko@example.test';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
    }

    private function admin(string $role = 'admin', bool $two = false): User
    {
        $user = ($two ? User::factory()->withTwoFactor('JBSWY3DPEHPK3PXP') : User::factory())->create(['email' => self::EMAIL, 'password' => self::PASSWORD]);
        $user->assignRole($role);

        return $user;
    }

    private function ip(string $ip): static
    {
        app('auth')->forgetGuards();

        return $this->withServerVariables(['REMOTE_ADDR' => $ip]);
    }

    public static function urls(): array
    {
        return ['slash' => ['/login/'], 'index.php' => ['/index.php/login'], 'encoded' => ['/%6Cogin'], 'query' => ['/login?email=other@example.test'], 'double slash' => ['//login']];
    }

    #[DataProvider('urls')]
    public function test_password_guesses_by_other_spellings_and_types_count(string $url): void
    {
        $this->admin();
        foreach (range(1, 14) as $n) {
            $headers = [[], ['Precognition' => 'true'], ['X-Inertia' => 'true', 'X-Inertia-Version' => 'old'], ['Accept' => 'application/json'], ['X-HTTP-Method-Override' => 'POST']][$n % 5];
            $this->ip("203.0.113.{$n}")->post($url, ['email' => self::EMAIL, 'password' => 'wrong-password'], $headers);
        }
        $this->assertLessThanOrEqual(10, AuditLog::where('action', 'admin.sign_in_failed')->count());
    }

    #[DataProvider('codeUrls')]
    public function test_code_guesses_by_other_spellings_and_types_count(string $url): void
    {
        $this->admin('super_admin', true);
        $this->ip('203.0.113.1')->postJson('/login', ['email' => self::EMAIL, 'password' => self::PASSWORD])->assertOk();
        foreach (range(1, 14) as $n) {
            $headers = [[], ['Precognition' => 'true'], ['X-Inertia' => 'true', 'X-Inertia-Version' => 'old'], ['Accept' => 'application/json']][$n % 4];
            $this->ip("203.0.113.{$n}")->post($url, $n % 2 ? ['code' => '000000'] : ['code' => 'aaaaa-bbbbb', 'recovery_code' => 'x'], $headers);
        }
        $this->assertLessThanOrEqual(10, AuditLog::where('action', 'admin.two_factor.failed')->count());
    }

    public static function codeUrls(): array
    {
        return ['slash' => ['/two-factor-challenge/'], 'index.php' => ['/index.php/two-factor-challenge'], 'encoded' => ['/two%2Dfactor-challenge'], 'double slash' => ['//two-factor-challenge']];
    }

    /** A stranger without any sign-in sends plain forms; the expired answer (409) must stay for everybody else. */
    public function test_a_stranger_cannot_fill_the_count_of_visitors_without_a_pending_sign_in(): void
    {
        $statuses = [];
        foreach (range(1, 11) as $n) {
            $statuses[] = $this->ip("203.0.113.{$n}")->post('/two-factor-challenge', ['code' => '000000'])->status();
        }
        Session::flush();
        $this->assertSame(409, $this->ip('198.51.100.1')->postJson('/two-factor-challenge', ['code' => '000000'])->status(), json_encode($statuses));
    }

    /** One password check takes 200 ms or more on a real server. The answer must take longer than that for every email, or its time shows which emails have an account. */
    #[DataProvider('emailQuestions')]
    public function test_an_unknown_email_gets_its_answer_as_late_as_a_known_one(string $url, int $status): void
    {
        $this->admin();
        foreach ([self::EMAIL, 'nobody@example.test'] as $n => $email) {
            $started = hrtime(true);
            $this->ip("203.0.113.{$n}")->postJson($url, ['email' => $email, 'password' => 'wrong-password'])->assertStatus($status);
            // The setting is 500 ms; a computer's timer can wake up a little early.
            $this->assertGreaterThan(450, (hrtime(true) - $started) / 1e6, $email);
        }
    }

    public static function emailQuestions(): array
    {
        return ['sign-in' => ['/login', 422], 'password reset' => ['/forgot-password', 202]];
    }

    public function test_a_user_agent_that_is_not_utf_8_is_not_stored(): void
    {
        $this->admin();
        $this->ip('203.0.113.1')->withHeader('User-Agent', "Agent \xFF\xFE")->postJson('/login', ['email' => self::EMAIL, 'password' => 'wrong-password']);
        $agent = AuditLog::where('action', 'admin.sign_in_failed')->sole()->user_agent;
        $this->assertTrue(mb_check_encoding((string) $agent, 'UTF-8'), 'MySQL refuses these bytes: the audit row is lost and the answer is a 500 only for admin emails.');
    }

    public function test_reset_mail_works_through_the_database_queue_and_the_token_is_not_in_the_tables(): void
    {
        $this->admin();
        config(['queue.default' => 'database']);
        $this->ip('203.0.113.1')->postJson('/forgot-password', ['email' => self::EMAIL])->assertAccepted();
        $payload = DB::table('jobs')->sole()->payload;
        Artisan::call('queue:work', ['--once' => true, '--stop-when-empty' => true]);
        $this->assertSame(0, DB::table('jobs')->count(), Artisan::output());
        $this->assertSame(0, DB::table('failed_jobs')->count());
        $message = app('mailer')->getSymfonyTransport()->messages()->sole()->getOriginalMessage()->getHtmlBody();
        $this->assertSame(1, preg_match('/reset-password\?token=([0-9a-f]{64})&/', html_entity_decode($message), $m));
        $this->assertStringNotContainsString($m[1], $payload);
        $this->assertStringNotContainsString($m[1], (string) base64_decode(json_decode($payload, true)['data']['command'], false));
        $this->ip('203.0.113.1')->postJson('/reset-password', ['token' => $m[1], 'email' => self::EMAIL, 'password' => 'a-brand-new-password', 'password_confirmation' => 'a-brand-new-password'])->assertOk();
        $this->ip('203.0.113.1')->postJson('/login', ['email' => self::EMAIL, 'password' => 'a-brand-new-password'])->assertOk();
        $this->ip('203.0.113.1')->getJson('/api/v1/admin/audit-logs')->assertOk();
    }

    public function test_a_second_sign_in_does_not_end_the_first(): void
    {
        $this->admin();
        $this->ip('203.0.113.1')->postJson('/login', ['email' => self::EMAIL, 'password' => self::PASSWORD])->assertOk();
        $first = Session::all();
        Session::flush();
        $this->ip('203.0.113.2')->postJson('/login', ['email' => self::EMAIL, 'password' => self::PASSWORD])->assertOk();
        Session::flush();
        $this->withSession($first)->ip('203.0.113.1')->getJson('/api/v1/admin/audit-logs')->assertOk();
    }

    public function test_malformed_input_answers_keep_id_and_headers(): void
    {
        foreach ([['/?q=%FF', []], ['/api/v1/suppliers?q=a%00b', []], ['/api/v1/suppliers?q[%FF]=1', ['Accept' => 'application/json']]] as [$url, $headers]) {
            $response = $this->get($url, $headers);
            $response->assertStatus(400)->assertHeader('X-Request-Id')->assertHeader('Content-Security-Policy')->assertHeader('X-Content-Type-Options', 'nosniff');
        }
    }

    /** MySQL in strict mode refuses invalid UTF-8 (error 1366); SQLite does not, so that refusal is imitated here. */
    private function refuseBadTextAsMySqlDoes(): void
    {
        AuditLog::creating(function (AuditLog $log): void {
            if (! mb_check_encoding((string) $log->user_agent, 'UTF-8')) {
                throw new \RuntimeException('1366 Incorrect string value');
            }
        });
    }

    public function test_a_bad_user_agent_does_not_show_which_emails_are_admins(): void
    {
        $this->admin();
        $this->refuseBadTextAsMySqlDoes();
        $this->withHeader('User-Agent', "Agent \xFF");
        $known = $this->ip('203.0.113.1')->postJson('/login', ['email' => self::EMAIL, 'password' => 'wrong-password'])->status();
        $unknown = $this->ip('203.0.113.1')->postJson('/login', ['email' => 'nobody@example.test', 'password' => 'wrong-password'])->status();
        $this->assertSame($unknown, $known);
    }

    public function test_a_bad_user_agent_does_not_give_an_admin_session_without_an_audit_row(): void
    {
        $this->admin();
        $this->refuseBadTextAsMySqlDoes();
        $this->ip('203.0.113.1')->withHeader('User-Agent', "Agent \xFF")->postJson('/login', ['email' => self::EMAIL, 'password' => self::PASSWORD]);
        $in = $this->ip('203.0.113.1')->withHeader('User-Agent', 'Agent')->getJson('/api/v1/admin/audit-logs')->status();
        $this->assertSame($in === 200 ? 1 : 0, AuditLog::where('action', 'admin.signed_in')->count(), "admin page answered {$in}");
    }
}
