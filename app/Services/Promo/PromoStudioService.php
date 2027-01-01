<?php

namespace App\Services\Promo;

use App\Enums\PromoEventType;
use App\Enums\PromoPalette;
use App\Enums\PromoRatio;
use App\Enums\PromoTemplateStatus;
use App\Enums\PromoTier;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\PromoDesign;
use App\Models\PromoTemplate;
use App\Models\PromoTemplateEvent;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Notifications\InAppNotice;
use App\Services\Billing\SubscriptionService;
use App\Services\Entitlements\EntitlementService;
use App\Services\Rankings\SupplierRankingService;
use App\Support\Promo\PromoContent;
use App\Support\Promo\PromoLook;
use App\Support\Promo\PromoRenderer;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Storage;

/**
 * Promo Studio rules (WP-2.15). Every picture is drawn here, on the server, after the plan check: a supplier
 * without premium access can only get a small, watermarked preview of a premium template.
 */
final class PromoStudioService
{
    public const FEATURE = 'promo.premium_templates';

    public const MAX_DESIGNS = 100;

    /** Premium templates by ranking: this rank or better, in a list of at least this many suppliers (owner 2026-12-25). */
    public const RANK_FOR_TEMPLATES = 3;

    public const LIST_FOR_TEMPLATES = 20;

    private const PREVIEW_WIDTH = 720;

    private const SAMPLE_WIDTH = 540;

    public function __construct(
        private readonly EntitlementService $entitlements,
        private readonly PromoContentBuilder $contents,
        private readonly PromoRenderer $renderer,
        private readonly SupplierRankingService $rankings,
    ) {}

    /** The plan includes premium templates, or the supplier holds a high enough rank right now. */
    public function hasPremium(Supplier $supplier): bool
    {
        return $this->planHasPremium($supplier) || $this->unlockedByRanking($supplier);
    }

    public function planHasPremium(Supplier $supplier): bool
    {
        return $this->entitlements->allows($supplier, self::FEATURE);
    }

    /**
     * Premium templates open while such a rank is held, computed live: losing the rank closes them for new use, and
     * designs already made are kept (locked like after a plan ends). Never touches search or rankings.
     */
    public function unlockedByRanking(Supplier $supplier): bool
    {
        // Once per request (request attributes, not this object: a route keeps its controller and services between requests).
        $key = "promo.ranked.{$supplier->id}";
        if (! request()->attributes->has($key)) {
            request()->attributes->set($key, $this->rankings->holdsTop($supplier, self::RANK_FOR_TEMPLATES, self::LIST_FOR_TEMPLATES));
        }

        return (bool) request()->attributes->get($key);
    }

    public function allows(Supplier $supplier, PromoTemplate $template): bool
    {
        return $template->tier === PromoTier::Free || $this->hasPremium($supplier);
    }

    /** Saving, changing and exporting: the business is not suspended and its plan covers the template. */
    public function assertUsable(Supplier $supplier, PromoTemplate $template): void
    {
        if ($supplier->status === SupplierStatus::Suspended) {
            throw ApiException::supplierSuspended();
        }
        if (! $this->allows($supplier, $template)) {
            throw ApiException::premiumRequired();
        }
    }

    /** Templates suppliers can start with today. @return Collection<int, PromoTemplate> */
    public function library(): Collection
    {
        // shortcut: the whole library in one answer, filtered in the browser; add paging past a few hundred templates.
        return PromoTemplate::query()->where('status', PromoTemplateStatus::Published)->with(['categories', 'collection'])
            ->orderBy('sort_order')->orderBy('id')->get()->filter->isLive()->values();
    }

    /** One live template by its public id, or 404. */
    public function liveTemplate(string $ulid): PromoTemplate
    {
        $template = PromoTemplate::query()->where('ulid', $ulid)->with(['categories', 'collection'])->firstOrFail();
        abort_unless($template->isLive(), 404);

        return $template;
    }

    public function record(PromoTemplate $template, Supplier $supplier, PromoEventType $type): void
    {
        (new PromoTemplateEvent)->forceFill(['promo_template_id' => $template->id, 'supplier_id' => $supplier->id, 'type' => $type])->save();
    }

    /** After a plan starts: a notice that leads back to the premium template the supplier asked for in the last three months. */
    public function leadBack(Supplier $supplier): void
    {
        if (! $this->planHasPremium($supplier)) {
            return;
        }
        $wanted = PromoTemplateEvent::query()->where('supplier_id', $supplier->id)->where('type', PromoEventType::Upgrade)
            ->where('created_at', '>=', now()->subMonths(3))->latest('id')->with('template')->first()?->template;
        if ($wanted === null) {
            return;
        }
        $live = $wanted->isLive(); // it may have been unpublished or gone out of season meanwhile
        InAppNotice::toSupplier($supplier, 'promo_premium_ready', 'Premium templates are ready',
            $live ? "Continue with \"{$wanted->name}\" in Promo Studio." : 'Open Promo Studio to use every premium template.',
            'promo', $live ? ['template' => $wanted->ulid] : []);
    }

    /** Where premium templates can be bought, or null while no offered plan includes them or payments are not open. */
    public function checkoutUrl(Supplier $supplier): ?string
    {
        $offered = SubscriptionPlan::query()->where('is_active', true)->where('is_public', true)->where('is_default', false)
            ->whereHas('limits', fn ($limit) => $limit->whereIn('value', ['true', '1'])->whereRelation('feature', 'feature_key', self::FEATURE))->exists();

        return $offered && SubscriptionService::paymentInstructions() !== '' ? '/supplier/plan?business='.$supplier->ulid : null;
    }

    /** Small JPEG for the screen, watermarked when the supplier could not export it. @param array<string, mixed> $content */
    public function preview(Supplier $supplier, PromoTemplate $template, PromoRatio $ratio, array $content): string
    {
        $this->makeRoom();
        $clean = $supplier->status !== SupplierStatus::Suspended && $this->allows($supplier, $template);
        $drawn = $this->contents->build($supplier, $template, $content);

        return $this->draw($template, $drawn, $ratio, 'jpg', $content, self::PREVIEW_WIDTH, $clean ? null : 'PREVIEW');
    }

    /** The full-size picture. @param 'jpg'|'png' $format */
    public function export(PromoDesign $design, string $format): string
    {
        $this->assertUsable($design->supplier, $design->template);
        $this->makeRoom();
        $content = $this->contents->build($design->supplier, $design->template, $design->content);
        $bytes = $this->draw($design->template, $content, $design->ratio, $format, $design->content);
        $this->record($design->template, $design->supplier, PromoEventType::Export);

        return $bytes;
    }

    /** Library picture: the admin's upload, or the template drawn with placeholder content and kept on the private disk. */
    public function sample(PromoTemplate $template): string
    {
        $disk = Storage::disk('local');
        if ($template->preview_path !== null && ($bytes = $disk->get($template->preview_path)) !== null) {
            return $bytes;
        }
        // Named after what it shows, so copies share one file. shortcut: pictures of older settings stay (about 40 KB each).
        $path = "promo/samples/{$this->version($template)}.jpg";
        if ($disk->exists($path) && ($bytes = $disk->get($path)) !== null) {
            return $bytes;
        }
        $bytes = $this->drawSample($template);
        $disk->put($path, $bytes);

        return $bytes;
    }

    /** The template with placeholder content; also for admins trying settings that are not saved yet. */
    public function drawSample(PromoTemplate $template, ?PromoRatio $ratio = null): string
    {
        $this->makeRoom();
        $ratio ??= PromoRatio::from($template->ratios[0]);

        return $this->draw($template, $this->contents->sample($template), $ratio, 'jpg', [], self::SAMPLE_WIDTH);
    }

    /** Changes whenever the library picture does. */
    public function version(PromoTemplate $template): string
    {
        return substr(hash('sha256', json_encode([PromoRenderer::VERSION, config('app.url'), $template->composition, $template->look, $template->copy, $template->ratios[0], $template->preview_path, $template->artwork_path], JSON_THROW_ON_ERROR)), 0, 12);
    }

    /** @param array<string, mixed> $choices the supplier's colours */
    private function draw(PromoTemplate $template, PromoContent $content, PromoRatio $ratio, string $format, array $choices, ?int $width = null, ?string $watermark = null): string
    {
        return $this->renderer->render($template->composition, PromoLook::from($template->look, $choices['accent'] ?? null, PromoPalette::tryFrom($choices['palette'] ?? '')), $content, $ratio, $format, $width, $watermark);
    }

    /** Before the photos are opened: full size is drawn at twice the size, next to up to five decoded photos. */
    private function makeRoom(): void
    {
        // shortcut: drawn in the web request (throttled), move to the queue if hosting memory is small.
        $limit = ini_parse_quantity((string) ini_get('memory_limit'));
        if ($limit > 0 && $limit < 512 * 1024 * 1024) {
            ini_set('memory_limit', '512M');
        }
    }
}
