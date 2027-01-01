<?php

namespace App\Services\Quotations;

use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\SupplierPackage;
use App\Models\SupplierProposal;
use App\Models\SupplierQuotation;
use App\Services\Entitlements\EntitlementService;
use App\Services\Proposals\ProposalService;
use App\Support\LocalDate;
use App\Support\Media\DrivePhotos;
use App\Support\ShareCards\QuotationCard;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/**
 * Quotations with the business's logo (WP-4.8). Anyone who can edit the business may fill one in and see it with a
 * watermark; saving and downloading need the plan. Never an invoice or a receipt, and it changes no offer or inquiry.
 */
final class QuotationService
{
    public const FEATURE = 'quotations.branded';

    public const MAX_SAVED = 200;

    public function __construct(private readonly EntitlementService $entitlements, private readonly QuotationCard $card) {}

    public function canUse(Supplier $supplier): bool
    {
        return $supplier->status !== SupplierStatus::Suspended && $this->entitlements->allows($supplier, self::FEATURE);
    }

    private function assertUsable(Supplier $supplier): void
    {
        if ($supplier->status === SupplierStatus::Suspended) {
            throw ApiException::supplierSuspended();
        }
        if (! $this->entitlements->allows($supplier, self::FEATURE)) {
            throw ApiException::premiumRequired('Saving and downloading quotations come with a paid plan. You can still see a preview.');
        }
    }

    /**
     * What a new quotation starts with; nothing is saved. The customer's name only where this business may see it.
     *
     * @param  array{inquiry?: ?string, proposal?: ?string, package?: ?string}  $from
     * @return array<string, mixed>
     */
    public function start(Supplier $supplier, array $from): array
    {
        $empty = [
            'customer_name' => null, 'event_name' => null, 'event_date' => null, 'event_time' => null, 'lines' => [], 'inclusions' => null, 'note' => null,
            'valid_until' => null, 'inquiry' => null, 'proposal' => null,
        ];
        if (isset($from['proposal'])) {
            $proposal = $this->proposal($supplier, $from['proposal'])->load(['items', 'eventRequest.eventType', 'lead.eventRequest.customer']);
            $lead = $proposal->lead;

            return [
                ...$empty,
                'proposal' => $proposal->ulid,
                'customer_name' => $lead?->showsContact() && ! $supplier->hidesCustomerContact() ? self::short($lead->eventRequest->customer->name) : null,
                'event_name' => $proposal->eventRequest?->eventType?->name,
                'event_date' => $proposal->eventRequest?->event_date?->toDateString(),
                'event_time' => $proposal->eventRequest?->event_time,
                'lines' => $proposal->items->map->only(['description', 'quantity', 'unit_price'])->values()->all(),
                // An offer from last month would give a date that has passed.
                'valid_until' => $proposal->valid_until?->toDateString() >= LocalDate::today() ? $proposal->valid_until->toDateString() : null,
            ];
        }
        if (isset($from['inquiry'])) {
            $inquiry = $this->inquiry($supplier, $from['inquiry'])->load(['eventType', 'package']);

            return [
                ...$empty,
                ...$this->fromPackage($inquiry->package),
                'inquiry' => $inquiry->ulid,
                'customer_name' => $supplier->hidesCustomerContact() || $inquiry->anonymized_at !== null ? null : self::short($inquiry->contact_name),
                'event_name' => $inquiry->eventType?->name,
                'event_date' => $inquiry->event_date?->toDateString(),
                'event_time' => $inquiry->event_time,
            ];
        }
        if (isset($from['package'])) {
            return [...$empty, ...$this->fromPackage($supplier->packages()->where('ulid', $from['package'])->firstOrFail())];
        }

        return $empty;
    }

    /** @param array<string, mixed> $data checked by QuotationRequest */
    public function create(Supplier $supplier, array $data): SupplierQuotation
    {
        return DB::transaction(function () use ($supplier, $data) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            $this->assertUsable($locked);
            if ($locked->quotations()->count() >= self::MAX_SAVED) {
                throw new ApiException(409, 'QUOTATION_LIMIT_REACHED', 'You have '.self::MAX_SAVED.' saved quotations. Delete one you no longer need, then save again.');
            }
            $quotation = $this->fill(new SupplierQuotation, $data);
            $quotation->supplier()->associate($locked);
            $quotation->inquiry()->associate(isset($data['inquiry']) ? $this->inquiry($locked, $data['inquiry']) : null);
            $quotation->proposal()->associate(isset($data['proposal']) ? $this->proposal($locked, $data['proposal']) : null);
            $quotation->save();

            return $quotation;
        });
    }

    /** @param array<string, mixed> $data */
    public function update(SupplierQuotation $quotation, array $data): SupplierQuotation
    {
        $this->assertUsable($quotation->supplier);
        $this->fill($quotation, $data)->save();

        return $quotation;
    }

    /** The full-size PNG to send. */
    public function export(SupplierQuotation $quotation): string
    {
        $this->assertUsable($quotation->supplier);

        return $this->draw($quotation, watermark: false);
    }

    /** For the screen: watermarked while the business could not download it. */
    public function preview(SupplierQuotation $quotation): string
    {
        return $this->draw($quotation, watermark: ! $this->canUse($quotation->supplier));
    }

    /** A quotation that is not saved, for the preview. @param array<string, mixed> $data */
    public function unsaved(Supplier $supplier, array $data): SupplierQuotation
    {
        return $this->fill(new SupplierQuotation, $data)->setRelation('supplier', $supplier);
    }

    /** @param array<string, mixed> $data */
    private function fill(SupplierQuotation $quotation, array $data): SupplierQuotation
    {
        [$items, $total] = ProposalService::priced($data['lines'], 'lines');
        $lines = array_map(fn (array $item) => ['description' => $item['description'], 'quantity' => $item['quantity'], 'unit_price' => $item['unit_price'], 'line_total' => $item['line_total']], $items);

        return $quotation->fill([...Arr::except($data, ['inquiry', 'proposal']), 'lines' => $lines])->forceFill(['total_amount' => $total]);
    }

    private function draw(SupplierQuotation $quotation, bool $watermark): string
    {
        // shortcut: drawn in the web request (throttled), like Promo Studio; move to the queue if hosting memory is small.
        $limit = ini_parse_quantity((string) ini_get('memory_limit'));
        if ($limit > 0 && $limit < 512 * 1024 * 1024) {
            ini_set('memory_limit', '512M');
        }
        $supplier = $quotation->supplier->loadMissing(['logo', 'baseLocation']);
        $path = $supplier->logo?->visibility?->value === 'public' ? ($supplier->logo->publicVariants()['card'] ?? $supplier->logo->publicVariants()['large'] ?? null)['path'] ?? null : null;
        $bytes = app(DrivePhotos::class)->read($path);
        $logo = $bytes === null ? null : (@imagecreatefromstring($bytes) ?: null);

        return $this->card->render($supplier, $quotation->shown(), $logo, $watermark);
    }

    private function inquiry(Supplier $supplier, string $ulid): SupplierInquiry
    {
        return $supplier->inquiries()->where('ulid', $ulid)->firstOrFail();
    }

    private function proposal(Supplier $supplier, string $ulid): SupplierProposal
    {
        return SupplierProposal::query()->where('supplier_id', $supplier->id)->where('ulid', $ulid)->firstOrFail();
    }

    /** @return array{lines?: list<array<string, ?string>>, inclusions?: ?string} */
    private function fromPackage(?SupplierPackage $package): array
    {
        if ($package === null) {
            return [];
        }
        $inclusions = implode(', ', array_filter($package->inclusions ?? [], is_string(...)));

        return [
            // The price stays empty when the package has none: the supplier fills it in.
            'lines' => [['description' => $package->hasTotalPrice() ? $package->name : "{$package->name} ({$package->priceBasis()})", 'quantity' => '1.00', 'unit_price' => $package->price_from]],
            'inclusions' => $inclusions === '' ? null : mb_substr($inclusions, 0, 1000),
        ];
    }

    private static function short(?string $name): ?string
    {
        return $name === null ? null : mb_substr($name, 0, 120);
    }
}
