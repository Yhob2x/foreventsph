<?php

namespace App\Services\ContentStudio;

use App\Enums\CaptionStyle;
use App\Enums\ContentApprovalAction;
use App\Enums\ContentLayout;
use App\Enums\ContentStatus;
use App\Enums\ContentType;
use App\Enums\PromoRatio;
use App\Exceptions\ApiException;
use App\Models\ContentApproval;
use App\Models\ContentDataSnapshot;
use App\Models\ContentPublicationLog;
use App\Models\ContentTemplate;
use App\Models\GeneratedContent;
use App\Models\GeneratedContentAsset;
use App\Models\Supplier;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use App\Support\ContentStudio\CaptionWriter;
use App\Support\ContentStudio\ClaimCheck;
use App\Support\ContentStudio\ContentDesign;
use App\Support\ContentStudio\ContentPainter;
use App\Support\ContentStudio\CopyDeck;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * The life of a social media post (WP-9.19): made from recorded data, edited, reviewed, approved, downloaded and
 * recorded as published. Nothing is posted anywhere from here. Every step is audited.
 */
final class ContentStudioService
{
    public function __construct(
        private readonly ContentDataService $data,
        private readonly ContentPhotos $photos,
        private readonly ContentPictures $pictures,
        private readonly AuditLogger $audit,
    ) {}

    /** @param array<string, mixed> $filters validated step 2 */
    public function create(User $admin, ContentType $type, array $filters, ContentTemplate $template, PromoRatio $ratio): GeneratedContent
    {
        ['payload' => $payload, 'methodology' => $methodology] = $this->data->build($type, $filters);
        $design = ContentDesign::normalize(CopyDeck::for($type, $payload, $filters) + [
            'palette' => $template->palette, 'typography' => $template->typography, 'hidden' => $template->hidden_sections ?? [],
            'photos' => array_map(fn (string $id) => ['id' => $id], $payload['photos'] ?? []),
        ], $template->layout);

        return DB::transaction(function () use ($admin, $type, $filters, $template, $ratio, $payload, $methodology, $design): GeneratedContent {
            $content = new GeneratedContent;
            $content->forceFill([
                'title' => Str::limit(implode(' · ', array_filter([$type->label(), self::subject($payload)])), 140, '…'), 'category' => $type->category(), 'type' => $type,
                'status' => ContentStatus::Generated, 'content_template_id' => $template->id, 'ratio' => self::ratio($template->layout, $ratio), 'filters' => $filters, 'design' => $design,
                'supplier_ulids' => $this->businesses($payload, $design), 'caption' => CaptionWriter::write($type, $payload, $design, CaptionStyle::Professional),
                'caption_style' => CaptionStyle::Professional, 'hashtags' => CaptionWriter::hashtags($type, $payload), 'version' => 1, 'author_user_id' => $admin->id,
            ])->save();
            $this->keep($content, $admin, $payload, $methodology);
            $this->audit->record('content.created', $admin, $content, changes: ['type' => $type->value, 'metric' => $methodology['metric'] ?? null, 'filters' => $filters]);

            return $content;
        });
    }

    /**
     * Texts, look, photos and caption. Names and figures cannot be sent: they stay in the snapshot.
     *
     * @param  array{title?: string, design?: array<string, mixed>, caption?: string, caption_style?: string, hashtags?: list<string>, ratio?: string}  $input
     */
    public function update(User $admin, GeneratedContent $content, array $input, int $version, ?ContentTemplate $template = null): GeneratedContent
    {
        return $this->change($content, $version, ContentStatus::EDITABLE, 'This post is approved, so it cannot be changed. Reopen it or make a copy.', function (GeneratedContent $content) use ($admin, $input, $template): void {
            $payload = $content->snapshot->payload;
            if ($template !== null) {
                $this->assertFits($content->type, $template);
                $content->forceFill(['content_template_id' => $template->id])->setRelation('template', $template);
            }
            $layout = $content->template->layout;
            $design = ContentDesign::normalize($input['design'] ?? $content->design, $layout);
            $this->assertPhotos($content, $design);
            $content->forceFill([
                'title' => $input['title'] ?? $content->title, 'design' => $design, 'caption' => $input['caption'] ?? $content->caption,
                'caption_style' => $input['caption_style'] ?? $content->caption_style, 'hashtags' => $input['hashtags'] ?? $content->hashtags,
                'ratio' => self::ratio($layout, isset($input['ratio']) ? PromoRatio::from($input['ratio']) : $content->ratio),
                'supplier_ulids' => $this->businesses($payload, $design), 'status' => ContentStatus::Draft,
            ]);
            $this->assertNoClaims($content, $payload);
            $changed = array_values(array_diff(array_keys($content->getDirty()), ['status', 'supplier_ulids']));
            $this->audit->record('content.updated', $admin, $content, changes: ['changed' => $changed]);
        });
    }

    /**
     * Reads the data again, with the same or other choices. Texts the admin did not change follow the new data.
     *
     * @param  array<string, mixed>  $filters
     */
    public function refresh(User $admin, GeneratedContent $content, array $filters, int $version): GeneratedContent
    {
        ['payload' => $payload, 'methodology' => $methodology] = $this->data->build($content->type, $filters);

        return $this->change($content, $version, ContentStatus::EDITABLE, 'This post is approved, so its data cannot be changed. Reopen it or make a copy.', function (GeneratedContent $content) use ($admin, $filters, $payload, $methodology): void {
            [$before, $old] = [$content->snapshot->payload, $content->design];
            [$then, $now] = [CopyDeck::for($content->type, $before, $content->filters), CopyDeck::for($content->type, $payload, $filters)];
            $design = $old;
            foreach ($now as $field => $text) {
                if (($old[$field] ?? null) === $then[$field]) {
                    $design[$field] = $text;
                }
            }
            $kept = $before['shape'] === 'supplier' && $before['suppliers'] !== $payload['suppliers'] ? [] : array_values(array_filter($old['photos'], fn (array $photo) => $this->photos->find([$photo['id']])->isNotEmpty()));
            $design['photos'] = $kept !== [] && ! $this->albumChanged($content, $filters) ? $kept : array_map(fn (string $id) => ['id' => $id], $payload['photos'] ?? []);
            $design = ContentDesign::normalize($design, $content->template->layout);
            $written = CaptionWriter::write($content->type, $before, $old, $content->caption_style);
            $content->forceFill([
                'filters' => $filters, 'design' => $design, 'supplier_ulids' => $this->businesses($payload, $design), 'status' => ContentStatus::Draft,
                'caption' => $content->caption === $written ? CaptionWriter::write($content->type, $payload, $design, $content->caption_style) : $content->caption,
            ]);
            $this->keep($content, $admin, $payload, $methodology);
            $this->audit->record('content.data_refreshed', $admin, $content, changes: ['filters' => $filters]);
        });
    }

    /** A new draft with the same data, look and texts. */
    public function duplicate(User $admin, GeneratedContent $content): GeneratedContent
    {
        return DB::transaction(function () use ($admin, $content): GeneratedContent {
            $copy = new GeneratedContent;
            $copy->forceFill([
                'title' => Str::limit("Copy of {$content->title}", 150, ''), 'status' => ContentStatus::Draft, 'version' => 1, 'author_user_id' => $admin->id,
            ] + $content->only(['category', 'type', 'content_template_id', 'ratio', 'filters', 'design', 'supplier_ulids', 'caption', 'caption_style', 'hashtags']))->save();
            $this->keep($copy, $admin, $content->snapshot->payload, $content->snapshot->methodology);
            $this->audit->record('content.created', $admin, $copy, changes: ['copy_of' => $content->ulid]);

            return $copy;
        });
    }

    public function submit(User $admin, GeneratedContent $content, int $version): GeneratedContent
    {
        return $this->change($content, $version, [ContentStatus::Generated, ContentStatus::Draft], 'Only a draft can be sent for review.', function (GeneratedContent $content) use ($admin): void {
            $this->assertReady($content);
            $content->forceFill(['status' => ContentStatus::InReview]);
            $this->step($content, $admin, ContentApprovalAction::Submitted);
        });
    }

    public function return(User $admin, GeneratedContent $content, int $version, string $note): GeneratedContent
    {
        return $this->change($content, $version, [ContentStatus::InReview], 'This post is not in review.', function (GeneratedContent $content) use ($admin, $note): void {
            $content->forceFill(['status' => ContentStatus::Draft]);
            $this->step($content, $admin, ContentApprovalAction::Returned, $note);
        });
    }

    /** Draws and stores the pictures of every size, with a copy of the texts. From here on downloads come from these files only. */
    public function approve(User $admin, GeneratedContent $content, int $version, ?string $note = null): GeneratedContent
    {
        $approval = strtolower((string) Str::ulid());
        $folder = "content-studio/{$content->ulid}/{$approval}";
        $disk = Storage::disk('local');
        try {
            return $this->change($content, $version, [ContentStatus::InReview], 'Send the post for review before you approve it.', function (GeneratedContent $content) use ($admin, $note, $approval, $folder, $disk): void {
                $this->assertReady($content);
                $row = $this->step($content, $admin, ContentApprovalAction::Approved, $note, [
                    'title' => $content->title, 'template' => $content->template->name, 'layout' => $content->template->layout->value, 'ratio' => $content->ratio->value,
                    'design' => $content->design, 'caption' => $content->caption, 'hashtags' => $content->hashtags,
                ], $approval);
                $layout = $content->template->layout;
                foreach ($layout->ratios() as $ratio) {
                    foreach (range(1, ContentPainter::slides($layout, $content->design)) as $slide) {
                        $bytes = $this->pictures->draw($layout, $content->snapshot->payload, $content->design, $ratio, 'png', null, $slide);
                        $path = "{$folder}/{$ratio->value}-{$slide}.png";
                        if (! $disk->put($path, $bytes)) {
                            throw new ApiException(503, 'CONTENT_NOT_STORED', 'The pictures could not be saved. Please try again.');
                        }
                        [$width, $height] = $ratio->size();
                        (new GeneratedContentAsset)->forceFill([
                            'generated_content_id' => $content->id, 'content_approval_id' => $row->id, 'ratio' => $ratio, 'slide' => $slide, 'width' => $width, 'height' => $height,
                            'path' => $path, 'size_bytes' => strlen($bytes), 'checksum_sha256' => hash('sha256', $bytes),
                        ])->save();
                    }
                }
                $content->forceFill(['status' => ContentStatus::Approved, 'approved_by_user_id' => $admin->id, 'approved_at' => now()]);
            });
        } catch (Throwable $error) {
            $disk->deleteDirectory($folder);
            throw $error;
        }
    }

    /** Back to draft. The approved pictures stay in the history; the changed post needs a new approval. */
    public function reopen(User $admin, GeneratedContent $content, int $version, string $note): GeneratedContent
    {
        return $this->change($content, $version, [ContentStatus::Approved, ContentStatus::Scheduled], 'Only an approved post that is not published can be reopened. Make a copy instead.', function (GeneratedContent $content) use ($admin, $note): void {
            $content->forceFill(['status' => ContentStatus::Draft, 'approved_by_user_id' => null, 'approved_at' => null, 'scheduled_for' => null]);
            $this->step($content, $admin, ContentApprovalAction::Reopened, $note);
        });
    }

    /** A planned date for the admins, or null to clear it. Nothing is posted at that time. */
    public function schedule(User $admin, GeneratedContent $content, int $version, ?Carbon $at): GeneratedContent
    {
        return $this->change($content, $version, [ContentStatus::Approved, ContentStatus::Scheduled], 'Approve the post before you plan a date.', function (GeneratedContent $content) use ($admin, $at): void {
            if ($at !== null) {
                $this->assertAvailable($content);
            }
            $content->forceFill(['status' => $at === null ? ContentStatus::Approved : ContentStatus::Scheduled, 'scheduled_for' => $at]);
            $this->audit->record($at === null ? 'content.unscheduled' : 'content.scheduled', $admin, $content, changes: $at === null ? null : ['scheduled_for' => $at->toIso8601String()]);
        });
    }

    /** An admin posted it by hand and records where. Also for a correction or a second post. */
    public function publish(User $admin, GeneratedContent $content, int $version, Carbon $at, ?string $url): GeneratedContent
    {
        return $this->change($content, $version, ContentStatus::FROZEN, 'Approve the post before you record it as published.', function (GeneratedContent $content) use ($admin, $at, $url): void {
            if ($content->status !== ContentStatus::Published) {
                $this->assertAvailable($content);
            }
            // Dates are whole minutes, so compare with the start of the minute.
            if ($at->lt($content->approved_at->copy()->startOfMinute())) {
                throw ValidationException::withMessages(['published_at' => 'The post was approved after this time. Enter when it was really published.']);
            }
            (new ContentPublicationLog)->forceFill([
                'generated_content_id' => $content->id, 'channel' => 'facebook', 'method' => 'manual', 'published_at' => $at, 'url' => $url, 'recorded_by_user_id' => $admin->id,
            ])->save();
            $content->forceFill(['status' => ContentStatus::Published, 'published_at' => $at, 'scheduled_for' => null]);
            $this->audit->record('content.published', $admin, $content, changes: ['published_at' => $at->toIso8601String(), 'url' => $url, 'method' => 'manual']);
        });
    }

    public function archive(User $admin, GeneratedContent $content, int $version): GeneratedContent
    {
        $open = array_values(array_filter(ContentStatus::cases(), fn (ContentStatus $status) => $status !== ContentStatus::Archived));

        return $this->change($content, $version, $open, 'This post is already archived.', function (GeneratedContent $content) use ($admin): void {
            $content->forceFill(['status_before_archive' => $content->status, 'status' => ContentStatus::Archived]);
            $this->audit->record('content.archived', $admin, $content);
        });
    }

    public function restore(User $admin, GeneratedContent $content, int $version): GeneratedContent
    {
        return $this->change($content, $version, [ContentStatus::Archived], 'This post is not archived.', function (GeneratedContent $content) use ($admin): void {
            $content->forceFill(['status' => $content->status_before_archive ?? ContentStatus::Draft, 'status_before_archive' => null]);
            $this->audit->record('content.restored', $admin, $content);
        });
    }

    /** The approved file, checked against its stored checksum. */
    public function asset(GeneratedContent $content, PromoRatio $ratio, int $slide): string
    {
        $asset = $content->status->isFrozen() ? $content->approval?->assets->first(fn (GeneratedContentAsset $item) => $item->ratio === $ratio && $item->slide === $slide) : null;
        abort_if($asset === null, 404);
        $bytes = Storage::disk('local')->get($asset->path);
        if ($bytes === null || ! hash_equals($asset->checksum_sha256, hash('sha256', $bytes))) {
            throw new ApiException(409, 'CONTENT_FILE_CHANGED', 'The approved picture is missing or damaged. Reopen the post and approve it again.');
        }

        return $bytes;
    }

    /** Before a download: everyone on the picture still agrees. */
    public function assertAvailable(GeneratedContent $content): void
    {
        $problems = $this->problems($content);
        if ($problems !== []) {
            throw new ApiException(409, 'CONTENT_UNAVAILABLE', $problems[0], ['problems' => $problems]);
        }
    }

    /** Why a post may not be used (any more). @return list<string> */
    public function problems(GeneratedContent $content): array
    {
        $gone = array_values(array_diff($content->supplier_ulids ?? [], Supplier::query()->promotable()->whereIn('ulid', $content->supplier_ulids ?? [])->pluck('ulid')->all()));
        $names = $gone === [] ? [] : Supplier::withTrashed()->whereIn('ulid', $gone)->orderBy('name')->pluck('name')->all();
        $problems = array_map(fn (string $name) => "{$name} is not public any more, or does not agree to be shown.", $names);
        $photos = array_column($content->design['photos'], 'id');
        if ($gone === [] && $this->photos->find($photos)->count() < count(array_unique($photos))) {
            $problems[] = 'A photo in this post is not public any more.';
        }

        return $problems;
    }

    public function assertFits(ContentType $type, ContentTemplate $template): void
    {
        if (! in_array($type->shape(), $template->layout->shapes(), true)) {
            throw ValidationException::withMessages(['template' => 'This template does not fit this kind of post.']);
        }
    }

    /** Carousels are square; every other layout has all shapes. */
    public static function ratio(ContentLayout $layout, PromoRatio $ratio): PromoRatio
    {
        return in_array($ratio, $layout->ratios(), true) ? $ratio : $layout->ratios()[0];
    }

    /**
     * One change at a time: the row is locked, its state and version are checked, and the version goes up.
     *
     * @param  list<ContentStatus>  $from
     * @param  callable(GeneratedContent): void  $do
     */
    private function change(GeneratedContent $content, int $version, array $from, string $refusal, callable $do): GeneratedContent
    {
        return DB::transaction(function () use ($content, $version, $from, $refusal, $do): GeneratedContent {
            $locked = GeneratedContent::query()->whereKey($content->id)->lockForUpdate()->with(['template', 'snapshot'])->firstOrFail();
            if (! in_array($locked->status, $from, true)) {
                throw new ApiException(409, 'CONTENT_STATUS', $refusal, ['status' => $locked->status->value]);
            }
            if ($locked->version !== $version) {
                throw new ApiException(409, 'CONTENT_CHANGED', 'Someone else changed this post. Reload the page to see it.', ['version' => $locked->version]);
            }
            $do($locked);
            $locked->forceFill(['version' => $version + 1])->save();

            return $locked->unsetRelations();
        });
    }

    private function keep(GeneratedContent $content, User $admin, array $payload, array $methodology): void
    {
        (new ContentDataSnapshot)->forceFill(['generated_content_id' => $content->id, 'payload' => $payload, 'methodology' => $methodology, 'created_by_user_id' => $admin->id])->save();
    }

    private function step(GeneratedContent $content, User $admin, ContentApprovalAction $action, ?string $note = null, ?array $frozen = null, ?string $ulid = null): ContentApproval
    {
        $row = new ContentApproval;
        $row->forceFill(array_filter(['ulid' => $ulid]) + [
            'generated_content_id' => $content->id, 'action' => $action, 'note' => $note, 'content_data_snapshot_id' => $content->snapshot->id, 'frozen' => $frozen, 'user_id' => $admin->id,
        ])->save();
        $this->audit->record("content.{$action->value}", $admin, $content, $note);

        return $row;
    }

    private function assertReady(GeneratedContent $content): void
    {
        if (trim($content->design['headline']) === '') {
            throw ValidationException::withMessages(['design.headline' => 'Write a headline first.']);
        }
        if (in_array('points', $content->template->layout->fields(), true) && $content->design['points'] === []) {
            throw ValidationException::withMessages(['design.points' => 'Write at least one tip first.']);
        }
        if (trim($content->caption) === '') {
            throw ValidationException::withMessages(['caption' => 'Write a caption first.']);
        }
        $this->assertNoClaims($content, $content->snapshot->payload);
        $this->assertAvailable($content);
    }

    /** Names of businesses, albums and services are theirs; the check is for what foreventsPh says. */
    private function assertNoClaims(GeneratedContent $content, array $payload): void
    {
        $names = array_filter([
            $payload['supplier']['name'] ?? null, $payload['item'] ?? null, ...($payload['supplier']['services'] ?? []),
            ...array_column($payload['entries'] ?? [], 'name'), ...array_column($payload['entries'] ?? [], 'album'),
        ]);
        $errors = [];
        $texts = ['caption' => $content->caption, 'hashtags' => implode(' ', $content->hashtags)];
        foreach (ContentDesign::texts($content->design) as $field => $text) {
            $texts["design.{$field}"] = $text;
        }
        foreach ($texts as $field => $text) {
            if (($claim = ClaimCheck::find(str_replace($names, ' ', $text))) !== null) {
                $errors[$field] = ClaimCheck::message($claim);
            }
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    /** Only usable photos; in a post about one business only its own, because the picture names that business. */
    private function assertPhotos(GeneratedContent $content, array $design): void
    {
        $ids = array_column($design['photos'], 'id');
        $payload = $content->snapshot->payload;
        $found = $this->photos->for($content->type, $payload, $content->filters)->whereIn('ulid', $ids)->count();
        if (count($ids) !== count(array_unique($ids)) || $found !== count($ids)) {
            throw ValidationException::withMessages(['design.photos' => $payload['shape'] === 'supplier' ? 'Choose public photos of this business.' : 'Choose public photos of businesses that agreed to be shown.']);
        }
    }

    private function albumChanged(GeneratedContent $content, array $filters): bool
    {
        return ($content->filters['album'] ?? null) !== ($filters['album'] ?? null);
    }

    /** Every business the post names or shows. @return list<string> */
    private function businesses(array $payload, array $design): array
    {
        $owners = $this->photos->find(array_column($design['photos'], 'id'))->map(fn ($item) => $item->supplier->ulid)->values()->all();

        return array_values(array_unique([...$payload['suppliers'], ...$owners]));
    }

    private static function subject(array $payload): ?string
    {
        return implode(' · ', array_filter([$payload['supplier']['name'] ?? $payload['name'] ?? $payload['location'] ?? null, $payload['period']['label'] ?? null])) ?: null;
    }
}
