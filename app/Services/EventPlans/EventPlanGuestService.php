<?php

namespace App\Services\EventPlans;

use App\Enums\EventPlanGuestReply;
use App\Exceptions\ApiException;
use App\Http\Requests\Api\EventPlans\SaveEventPlanGuestRequest;
use App\Models\EventPlan;
use App\Models\EventPlanGuest;
use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

/**
 * The guest list of a plan (WP-6.4). Changes take the plan's row lock like every other change, so the limit holds.
 * The activity never names a guest: viewers can read it, and they do not see the list.
 */
class EventPlanGuestService
{
    public const MAX_GUESTS = 1500;

    /** Column names a file may use, in the words people write. */
    private const COLUMNS = [
        'name' => 'name', 'full name' => 'name', 'guest' => 'name', 'guest name' => 'name',
        'group' => 'group_name', 'side' => 'group_name', 'category' => 'group_name',
        'seats' => 'seats', 'pax' => 'seats', 'persons' => 'seats', 'number of guests' => 'seats',
        'reply' => 'reply', 'rsvp' => 'reply', 'status' => 'reply',
        'food needs' => 'dietary', 'food' => 'dietary', 'dietary' => 'dietary', 'meal' => 'dietary',
        'table' => 'table_name', 'notes' => 'notes', 'note' => 'notes',
    ];

    /** Other words for a reply in a file: what this page calls it, and what people write. */
    private const REPLIES = [
        'coming' => 'attending', 'yes' => 'attending', 'going' => 'attending', 'confirmed' => 'attending', 'accepted' => 'attending',
        'not_coming' => 'declined', 'no' => 'declined', 'not_going' => 'declined', 'not_attending' => 'declined',
        'not_invited_yet' => 'not_invited', 'invited,_no_answer' => 'invited', 'no_answer' => 'invited', 'no_answer_yet' => 'invited', 'pending' => 'invited',
    ];

    public function __construct(private readonly EventPlanService $plans) {}

    /** @param  array<string, mixed>  $data */
    public function add(EventPlan $plan, User $actor, array $data): EventPlanGuest
    {
        $guest = new EventPlanGuest;
        $this->plans->change($plan, function (EventPlan $plan) use ($actor, $data, $guest): void {
            $this->assertRoom($plan, 1);
            $guest->forceFill($data + ['event_plan_id' => $plan->id])->save();
            $this->log($plan, $actor, 'guests.added');
        });

        return $guest->refresh();
    }

    /** @param  array<string, mixed>  $data */
    public function update(EventPlan $plan, string $ulid, array $data): EventPlanGuest
    {
        $this->plans->change($plan, function (EventPlan $plan) use ($ulid, $data, &$guest): void {
            $guest = $plan->guests()->where('ulid', $ulid)->firstOrFail();
            $guest->forceFill(Arr::except($data, ['attended']));
            if (isset($data['attended']) && $data['attended'] !== ($guest->attended_at !== null)) {
                $guest->attended_at = $data['attended'] ? now() : null;
            }
            $guest->save();
        });

        return $guest;
    }

    public function remove(EventPlan $plan, User $actor, string $ulid): void
    {
        $this->plans->change($plan, function (EventPlan $plan) use ($actor, $ulid): void {
            $plan->guests()->where('ulid', $ulid)->firstOrFail()->delete();
            $this->log($plan, $actor, 'guests.removed');
        });
    }

    public function clear(EventPlan $plan, User $actor): void
    {
        $this->plans->change($plan, function (EventPlan $plan) use ($actor): void {
            if ($plan->guests()->reorder()->delete() > 0) {
                $this->plans->log($plan, $actor, 'guests.cleared');
            }
        });
    }

    /**
     * Adds every row of a CSV file, or none when a row is wrong. A guest already on the list, by name and group, is
     * skipped, so importing a corrected file again does not make doubles. Equal rows inside one file are all added: a list may
     * have three times "Plus one".
     *
     * @return array{added: int, skipped: int}
     */
    public function import(EventPlan $plan, User $actor, string $contents): array
    {
        $rows = $this->rows($contents);
        $result = ['added' => 0, 'skipped' => 0];
        $this->plans->change($plan, function (EventPlan $plan) use ($actor, $rows, &$result): void {
            $key = fn (string $name, ?string $group): string => mb_strtolower("{$name}\n{$group}");
            $known = $plan->guests()->get(['name', 'group_name'])->mapWithKeys(fn (EventPlanGuest $guest) => [$key($guest->name, $guest->group_name) => true])->all();
            $new = [];
            foreach ($rows as $row) {
                $row += ['group_name' => null];
                if (isset($known[$key($row['name'], $row['group_name'])])) {
                    continue;
                }
                $new[] = $row + [
                    'ulid' => (new EventPlanGuest)->newUniqueId(), 'event_plan_id' => $plan->id, 'seats' => 1, 'reply' => EventPlanGuestReply::NotInvited->value,
                    'dietary' => null, 'table_name' => null, 'notes' => null, 'created_at' => now(), 'updated_at' => now(),
                ];
            }
            $this->assertRoom($plan, count($new));
            foreach (array_chunk($new, 200) as $chunk) {
                // Rows of one insert need the same columns in the same order.
                EventPlanGuest::query()->insert(array_map(function (array $row): array {
                    ksort($row);

                    return $row;
                }, $chunk));
            }
            $result = ['added' => count($new), 'skipped' => count($rows) - count($new)];
            if ($new !== []) {
                $this->plans->log($plan, $actor, 'guests.imported', (string) count($new));
            }
        });

        return $result;
    }

    /** @return array{rows: int, seats: int, attending: int, maybe: int, declined: int, waiting: int, not_invited: int, attended: int} counted in seats, except rows */
    public static function totals(EventPlan $plan): array
    {
        $byReply = $plan->guests()->reorder()->toBase()->groupBy('reply')
            ->selectRaw('reply, count(*) as entries, sum(seats) as seats, sum(case when attended_at is null then 0 else seats end) as attended')->get()->keyBy('reply');
        $seats = fn (EventPlanGuestReply $reply): int => (int) ($byReply->get($reply->value)?->seats ?? 0);

        return [
            'rows' => (int) $byReply->sum('entries'),
            'seats' => (int) $byReply->sum('seats'),
            'attending' => $seats(EventPlanGuestReply::Attending),
            'maybe' => $seats(EventPlanGuestReply::Maybe),
            'declined' => $seats(EventPlanGuestReply::Declined),
            'waiting' => $seats(EventPlanGuestReply::Invited),
            'not_invited' => $seats(EventPlanGuestReply::NotInvited),
            'attended' => (int) $byReply->sum('attended'),
        ];
    }

    /**
     * The checked rows of a CSV file. The first line names the columns; Excel's semicolons and Windows letters work too.
     *
     * @return list<array<string, mixed>>
     */
    private function rows(string $contents): array
    {
        $refuse = fn (string|array $why) => throw ValidationException::withMessages(['file' => $why]);
        $contents = preg_replace('/\A\xEF\xBB\xBF/', '', $contents);
        if (trim($contents) === '' || str_contains($contents, "\0")) {
            $refuse('This is not a CSV file. In Excel or Google Sheets, save or download the list as CSV and choose that file.');
        }
        if (! mb_check_encoding($contents, 'UTF-8')) {
            $contents = mb_convert_encoding($contents, 'UTF-8', 'Windows-1252');
        }
        $first = strtok($contents, "\r\n");
        $separator = substr_count($first, ';') > substr_count($first, ',') ? ';' : ',';

        $stream = fopen('php://temp', 'r+');
        fwrite($stream, $contents);
        rewind($stream);
        $columns = array_map(fn (?string $title) => self::COLUMNS[mb_strtolower(trim((string) $title))] ?? null, fgetcsv($stream, separator: $separator, escape: ''));
        if (! in_array('name', $columns, true)) {
            $refuse('The first line must name the columns, and one of them must be "Name".');
        }

        $used = array_filter($columns);
        if (count($used) !== count(array_unique($used))) {
            $refuse('Two columns of this file mean the same, for example "Name" and "Guest". Keep one of them.');
        }

        $rows = $errors = [];
        $rules = SaveEventPlanGuestRequest::guestRules(true);
        for ($line = 2; ($cells = fgetcsv($stream, separator: $separator, escape: '')) !== false; $line++) {
            $row = [];
            // Only the known columns: a header of thousands of empty ones would multiply the work of every line.
            foreach ($used as $i => $column) {
                $value = trim((string) ($cells[$i] ?? ''));
                if ($value !== '') {
                    $reply = str_replace(' ', '_', mb_strtolower($value));
                    $row[$column] = $column === 'reply' ? self::REPLIES[$reply] ?? $reply : $value;
                }
            }
            if ($row === []) {
                continue; // an empty line
            }
            if (count($rows) >= self::MAX_GUESTS) {
                $refuse('A guest list can have up to '.number_format(self::MAX_GUESTS).' entries.');
            }
            $check = Validator::make($row, $rules, SaveEventPlanGuestRequest::texts());
            if ($check->fails()) {
                $errors[] = "Row {$line}: {$check->errors()->first()}";
                if (count($errors) >= 10) {
                    break;
                }
            }
            $rows[] = $row;
        }
        fclose($stream);
        if ($errors !== []) {
            $refuse($errors);
        }
        if ($rows === []) {
            $refuse('This file has no guests below its first line.');
        }

        return $rows;
    }

    private function assertRoom(EventPlan $plan, int $more): void
    {
        if ($plan->guests()->count() + $more > self::MAX_GUESTS) {
            throw new ApiException(409, 'PLAN_LIST_FULL', 'A guest list can have up to '.number_format(self::MAX_GUESTS).' entries.', ['max' => self::MAX_GUESTS]);
        }
    }

    /** Adding thirty guests one by one is one line of activity, not thirty. */
    private function log(EventPlan $plan, User $actor, string $action): void
    {
        $last = $plan->activities()->first();
        if ($last?->action !== $action || $last->user_id !== $actor->id) {
            $this->plans->log($plan, $actor, $action);
        }
    }
}
