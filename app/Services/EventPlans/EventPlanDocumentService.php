<?php

namespace App\Services\EventPlans;

use App\Enums\EventPlanRole;
use App\Exceptions\ApiException;
use App\Models\EventPlan;
use App\Models\EventPlanDocument;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * Private files of a plan (WP-6.5). They are on the private disk, which has no public address, and leave it only
 * through EventPlanDocumentController. Files are not scanned for viruses, so they are always downloaded, never opened
 * on this site.
 */
class EventPlanDocumentService
{
    public const DISK = 'local';

    public const MAX_FILES = 50;

    /** All files of a plan together: 100 MB. */
    public const MAX_BYTES = 100 * 1024 * 1024;

    /** What a file may be, and what the browser is told it is. */
    public const TYPES = [
        'pdf' => 'application/pdf', 'jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp',
        'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ];

    public function __construct(private readonly EventPlanService $plans, private readonly AuditLogger $audit) {}

    /** Where the files of a plan are; the whole folder goes when the plan is erased. */
    public static function folder(EventPlan $plan): string
    {
        return "event-plans/{$plan->ulid}";
    }

    /** @param  array<string, mixed>  $data */
    public function add(EventPlan $plan, User $actor, UploadedFile $file, array $data): void
    {
        $extension = self::typeOf($file);
        $this->plans->change($plan, function (EventPlan $plan) use ($actor, $file, $data, $extension): void {
            if ($plan->documents()->count() >= self::MAX_FILES) {
                throw new ApiException(409, 'PLAN_LIST_FULL', 'A plan can have up to '.self::MAX_FILES.' documents. Delete one you no longer need.', ['max' => self::MAX_FILES]);
            }
            if ((int) $plan->documents()->sum('size_bytes') + $file->getSize() > self::MAX_BYTES) {
                throw new ApiException(409, 'PLAN_STORAGE_FULL', 'The documents of a plan can take up to 100 MB together. Delete one you no longer need, or upload a smaller file.');
            }
            $document = new EventPlanDocument;
            $document->forceFill([
                'ulid' => $document->newUniqueId(), 'event_plan_id' => $plan->id, 'uploaded_by_user_id' => $actor->id,
                'name' => self::cleanName($data['name'] ?? pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME)),
                'extension' => $extension, 'size_bytes' => $file->getSize(),
            ] + $this->columns($plan, $data));
            $document->path = $file->storeAs(self::folder($plan)."/{$document->ulid}", "file.{$extension}", self::DISK)
                ?: throw new RuntimeException('Unable to store a plan document.');
            // A later failure rolls the row back; the file must not stay behind, unseen by the purge.
            DB::afterRollBack(fn () => Storage::disk(self::DISK)->delete($document->path));
            $document->save();
            $this->plans->log($plan, $actor, 'documents.added', $document->name);
            $this->audit->record('event_plan.document_uploaded', $actor, $document, changes: ['plan' => $plan->ulid, 'category' => $document->category->value, 'extension' => $extension]);
        });
    }

    /** @param  array<string, mixed>  $data */
    public function update(EventPlan $plan, User $actor, string $ulid, array $data): void
    {
        $this->plans->change($plan, function (EventPlan $plan) use ($actor, $ulid, $data): void {
            $document = $this->find($plan, $ulid);
            $document->forceFill($this->columns($plan, $data) + (isset($data['name']) ? ['name' => self::cleanName($data['name'])] : []));
            if ($document->isDirty()) {
                $document->save();
                $this->plans->log($plan, $actor, 'documents.updated', $document->name);
            }
        });
    }

    /** People delete what they uploaded; the owner and administrators delete anything. */
    public function remove(EventPlan $plan, User $actor, string $ulid): void
    {
        $this->plans->change($plan, function (EventPlan $plan) use ($actor, $ulid): void {
            $document = $this->find($plan, $ulid);
            if (! self::mayDelete($plan->roleOf($actor), $document, $actor)) {
                throw new ApiException(403, 'FORBIDDEN', 'Only the person who uploaded this document, or someone who manages this plan, can delete it.');
            }
            $document->delete();
            $this->plans->log($plan, $actor, 'documents.removed', $document->name);
            $this->audit->record('event_plan.document_deleted', $actor, $document, changes: ['plan' => $plan->ulid, 'category' => $document->category->value]);
            DB::afterCommit(fn () => self::erase(dirname($document->path)));
        });
    }

    /** Files that stay behind have no row that points to them, so a failure is reported. */
    public static function erase(string $folder): bool
    {
        $done = Storage::disk(self::DISK)->deleteDirectory($folder);
        if (! $done) {
            report(new RuntimeException("Could not delete the private folder {$folder}."));
        }

        return $done;
    }

    public static function mayDelete(?EventPlanRole $role, EventPlanDocument $document, User $user): bool
    {
        return $role?->canManage() || $document->uploaded_by_user_id === $user->id;
    }

    /** By its public id, inside this plan only. */
    public function find(EventPlan $plan, string $ulid): EventPlanDocument
    {
        return $plan->documents()->where('ulid', $ulid)->firstOrFail();
    }

    /**
     * What the bytes are, not what the name says; both must agree. Word and Excel files are zip files, so those are
     * told apart by the parts inside them, and files with macros are refused.
     */
    public static function typeOf(UploadedFile $file, string $field = 'file'): string
    {
        $named = strtolower($file->getClientOriginalExtension());
        $named = $named === 'jpeg' ? 'jpg' : $named;
        $found = array_search($file->getMimeType(), Arr::only(self::TYPES, ['pdf', 'jpg', 'png', 'webp']), true);
        if ($found === false && in_array($named, ['docx', 'xlsx'], true)) {
            $bytes = $file->get();
            $part = $named === 'docx' ? 'word/document.xml' : 'xl/workbook.xml';
            if (str_starts_with($bytes, "PK\x03\x04") && str_contains($bytes, '[Content_Types].xml') && str_contains($bytes, $part) && ! str_contains($bytes, 'vbaProject.bin')) {
                $found = $named;
            }
        }
        if ($found === false || $found !== $named) {
            throw ValidationException::withMessages([$field => 'Choose a PDF, a JPG, PNG or WebP picture, or a Word (.docx) or Excel (.xlsx) file.']);
        }

        return $found;
    }

    /** Without the characters that no file name may have, or that hide what a name really is. */
    public static function cleanName(string $name): string
    {
        $clean = trim(preg_replace(['/[\/\\\\:*?"<>|%]+/u', '/[\p{C}]+/u', '/\s+/u'], [' ', '', ' '], mb_scrub($name)), " .\t");

        return $clean === '' ? 'Document' : mb_substr($clean, 0, 150);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function columns(EventPlan $plan, array $data): array
    {
        $columns = Arr::only($data, ['category']);
        foreach (['task' => ['tasks', 'event_plan_task_id', 'This task is no longer in the plan.'], 'budget_item' => ['budgetItems', 'event_plan_budget_item_id', 'This budget item is no longer in the plan.']] as $key => [$relation, $column, $gone]) {
            if (array_key_exists($key, $data)) {
                $columns[$column] = $data[$key] === null ? null
                    : $plan->{$relation}()->where('ulid', $data[$key])->value('id') ?? throw ValidationException::withMessages([$key => $gone]);
            }
        }

        return $columns;
    }
}
