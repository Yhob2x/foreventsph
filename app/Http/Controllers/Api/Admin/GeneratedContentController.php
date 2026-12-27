<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\CaptionStyle;
use App\Enums\ContentCategory;
use App\Enums\ContentStatus;
use App\Enums\ContentType;
use App\Enums\PromoRatio;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ContentStudio\ContentDataRequest;
use App\Http\Requests\Admin\ContentStudio\PreviewContentRequest;
use App\Http\Requests\Admin\ContentStudio\StoreContentRequest;
use App\Http\Requests\Admin\ContentStudio\UpdateContentRequest;
use App\Http\Resources\ContentStudio\GeneratedContentDetailResource;
use App\Http\Resources\ContentStudio\GeneratedContentResource;
use App\Models\GeneratedContent;
use App\Services\ContentStudio\ContentPictures;
use App\Services\ContentStudio\ContentStudioService;
use App\Support\Audit\AuditLogger;
use App\Support\ContentStudio\CaptionWriter;
use App\Support\ContentStudio\ContentDesign;
use App\Support\LocalDate;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Posts of the Content Studio (WP-9.19): library, editor and review steps. Every route needs `content-studio.manage`. */
class GeneratedContentController extends Controller
{
    private const SORTS = ['created' => 'created_at', 'updated' => 'updated_at', 'title' => 'title'];

    public function __construct(private readonly ContentStudioService $studio) {}

    public function index(Request $request): JsonResponse
    {
        $input = $request->validate([
            'status' => ['nullable', Rule::in(['all', ...array_column(ContentStatus::cases(), 'value')])], 'category' => ['nullable', Rule::enum(ContentCategory::class)],
            'type' => ['nullable', Rule::enum(ContentType::class)], 'q' => ['nullable', 'string', 'max:100'],
            'from' => ['nullable', 'date_format:Y-m-d'], 'to' => ['nullable', 'date_format:Y-m-d'],
            'sort' => ['nullable', Rule::in(array_keys(self::SORTS))], 'direction' => ['nullable', Rule::in(['asc', 'desc'])], 'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $status = $input['status'] ?? 'all';
        $page = GeneratedContent::query()
            // "All" is everything in use; the archive has its own view.
            ->when($status === 'all', fn (Builder $q) => $q->where('status', '!=', ContentStatus::Archived), fn (Builder $q) => $q->where('status', $status))
            ->when($input['category'] ?? null, fn (Builder $q, string $category) => $q->where('category', $category))
            ->when($input['type'] ?? null, fn (Builder $q, string $type) => $q->where('type', $type))
            ->when($input['from'] ?? null, fn (Builder $q, string $day) => $q->where('created_at', '>=', Carbon::parse($day, LocalDate::TIMEZONE)->utc()))
            ->when($input['to'] ?? null, fn (Builder $q, string $day) => $q->where('created_at', '<', Carbon::parse($day, LocalDate::TIMEZONE)->addDay()->utc()))
            ->when(trim($input['q'] ?? ''), fn (Builder $q, string $text) => $q->whereRaw("title like ? escape '!'", ['%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $text).'%']))
            ->with('author')->orderBy(self::SORTS[$input['sort'] ?? 'created'], $input['direction'] ?? 'desc')->orderByDesc('id')->paginate(20);

        return response()->json([
            'data' => GeneratedContentResource::collection($page->getCollection())->resolve($request),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    public function store(StoreContentRequest $request): JsonResponse
    {
        return $this->answer($this->studio->create($request->user(), $request->type(), $request->filters(), $request->template(), PromoRatio::from($request->validated('ratio'))), 201);
    }

    public function show(GeneratedContent $content): JsonResponse
    {
        return $this->answer($content);
    }

    public function update(UpdateContentRequest $request, GeneratedContent $content): JsonResponse
    {
        return $this->answer($this->studio->update($request->user(), $content, $request->changes(), (int) $request->validated('version'), $request->template()));
    }

    /** Reads the figures again, with the same or other choices. */
    public function refresh(ContentDataRequest $request, GeneratedContent $content): JsonResponse
    {
        return $this->answer($this->studio->refresh($request->user(), $content, $request->filters(), (int) $request->validated('version')));
    }

    public function duplicate(Request $request, GeneratedContent $content): JsonResponse
    {
        return $this->answer($this->studio->duplicate($request->user(), $content), 201);
    }

    /** Unsaved changes, drawn small from the stored data. */
    public function preview(PreviewContentRequest $request, GeneratedContent $content, ContentPictures $pictures): Response
    {
        $template = $request->template() ?? $content->template;
        $this->studio->assertFits($content->type, $template);
        $design = ContentDesign::normalize($request->validated('design'), $template->layout);
        $ratio = ContentStudioService::ratio($template->layout, PromoRatio::from($request->validated('ratio')));

        return $this->picture($pictures->draw($template->layout, $content->snapshot->payload, $design, $ratio, 'jpg', ContentPictures::PREVIEW_WIDTH, (int) ($request->validated('slide') ?? 1)), 'image/jpeg');
    }

    /** A caption in another style, from the stored data and the texts on the screen. Nothing is saved. */
    public function caption(Request $request, GeneratedContent $content): JsonResponse
    {
        $input = $request->validate(['style' => ['required', Rule::enum(CaptionStyle::class)], 'headline' => ['nullable', 'string', 'max:'.ContentDesign::LIMITS['headline']], 'subtitle' => ['nullable', 'string', 'max:'.ContentDesign::LIMITS['subtitle']]]);
        $design = array_replace($content->design, array_map(fn ($text) => trim((string) $text), array_intersect_key($input, ['headline' => 1, 'subtitle' => 1])));

        return response()->json(['data' => [
            'caption' => CaptionWriter::write($content->type, $content->snapshot->payload, $design, CaptionStyle::from($input['style'])),
            'hashtags' => CaptionWriter::hashtags($content->type, $content->snapshot->payload),
        ]]);
    }

    /** Lists: approved posts show their stored picture, others the current draft. */
    public function thumbnail(GeneratedContent $content, ContentPictures $pictures): Response
    {
        $bytes = $content->status->isFrozen()
            ? $pictures->shrink($this->studio->asset($content, $content->ratio, 1))
            : $pictures->thumbnail($content->template->layout, $content->snapshot->payload, $content->design, $content->ratio, $content->ulid);

        return $this->picture($bytes, 'image/jpeg', 'private, max-age=300');
    }

    /** An approved picture on the screen, or with `format` as a file to save. */
    public function image(Request $request, GeneratedContent $content, string $ratio, string $slide, ContentPictures $pictures, AuditLogger $audit): Response
    {
        $format = $request->validate(['format' => ['nullable', Rule::in(['png', 'jpg'])]])['format'] ?? null;
        $shape = PromoRatio::tryFrom($ratio) ?? abort(404);
        $slide = (int) $slide;
        // The picture on the screen can be saved as well, so it stops with the consent too.
        $this->studio->assertAvailable($content);
        if ($format === null) {
            return $this->picture($this->studio->asset($content, $shape, $slide), 'image/png');
        }
        $bytes = $this->studio->asset($content, $shape, $slide);
        $audit->record('content.downloaded', $request->user(), $content, changes: ['ratio' => $ratio, 'slide' => $slide, 'format' => $format]);
        $name = Str::slug(Str::limit($content->title, 60, '')) ?: 'post';

        return $this->picture($format === 'jpg' ? $pictures->toJpeg($bytes) : $bytes, $format === 'jpg' ? 'image/jpeg' : 'image/png')
            ->header('Content-Disposition', "attachment; filename=\"{$name}-{$ratio}".($slide > 1 || $content->template->layout->ratios() === [PromoRatio::Square] ? "-{$slide}" : '').".{$format}\"");
    }

    public function submit(Request $request, GeneratedContent $content): JsonResponse
    {
        return $this->answer($this->studio->submit($request->user(), $content, $this->version($request)));
    }

    public function approve(Request $request, GeneratedContent $content): JsonResponse
    {
        return $this->answer($this->studio->approve($request->user(), $content, $this->version($request), $this->note($request, 'nullable')));
    }

    public function return(Request $request, GeneratedContent $content): JsonResponse
    {
        return $this->answer($this->studio->return($request->user(), $content, $this->version($request), $this->note($request, 'required')));
    }

    public function reopen(Request $request, GeneratedContent $content): JsonResponse
    {
        return $this->answer($this->studio->reopen($request->user(), $content, $this->version($request), $this->note($request, 'required')));
    }

    /** Manila time, like every date an admin types. */
    public function schedule(Request $request, GeneratedContent $content): JsonResponse
    {
        $at = $request->validate(['scheduled_for' => ['present', 'nullable', 'date_format:Y-m-d\TH:i']])['scheduled_for'];
        $at = $at === null ? null : Carbon::parse($at, LocalDate::TIMEZONE)->utc();
        if ($at?->isPast()) {
            throw ValidationException::withMessages(['scheduled_for' => 'Choose a time in the future.']);
        }

        return $this->answer($this->studio->schedule($request->user(), $content, $this->version($request), $at));
    }

    public function publish(Request $request, GeneratedContent $content): JsonResponse
    {
        $input = $request->validate(['published_at' => ['required', 'date_format:Y-m-d\TH:i', 'before_or_equal:'.LocalDate::now()->format('Y-m-d\TH:i')], 'url' => ['nullable', 'string', 'max:500', 'url:https', self::facebook()]], [
            'published_at.required' => 'Enter when it was published.', 'published_at.before_or_equal' => 'This time is in the future. Record a post after it is published.', 'url.url' => 'Enter the full link, starting with https://.',
        ]);

        return $this->answer($this->studio->publish($request->user(), $content, $this->version($request), Carbon::parse($input['published_at'], LocalDate::TIMEZONE)->utc(), $input['url'] ?? null));
    }

    public function archive(Request $request, GeneratedContent $content): JsonResponse
    {
        return $this->answer($this->studio->archive($request->user(), $content, $this->version($request)));
    }

    public function restore(Request $request, GeneratedContent $content): JsonResponse
    {
        return $this->answer($this->studio->restore($request->user(), $content, $this->version($request)));
    }

    private static function facebook(): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail): void {
            $url = is_string($value) ? (parse_url($value) ?: []) : [];
            $host = preg_replace('/^(www|m|web)\./', '', strtolower($url['host'] ?? ''));
            // facebook.com@evil.example opens evil.example.
            if (! in_array($host, ['facebook.com', 'fb.com', 'fb.watch'], true) || isset($url['user']) || isset($url['port'])) {
                $fail('Enter the link of the post on Facebook.');
            }
        };
    }

    /** The version the admin was looking at. */
    private function version(Request $request): int
    {
        return (int) $request->validate(['version' => ['required', 'integer']])['version'];
    }

    private function note(Request $request, string $presence): ?string
    {
        return $request->validate(['note' => [$presence, 'string', 'min:3', 'max:500']], ['note.required' => 'Write a short note.', 'note.min' => 'Write a short note.'])['note'] ?? null;
    }

    private function picture(string $bytes, string $type, string $cache = 'private, no-store'): Response
    {
        return response($bytes, 200, ['Content-Type' => $type, 'Cache-Control' => $cache]);
    }

    private function answer(GeneratedContent $content, int $status = 200): JsonResponse
    {
        return (new GeneratedContentDetailResource($content->load(GeneratedContentDetailResource::RELATIONS)))->response()->setStatusCode($status);
    }
}
