<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Http\Requests\Supplier\StoreSupplierImageRequest;
use App\Http\Resources\Supplier\PortfolioItemResource;
use App\Models\Supplier;
use App\Services\Suppliers\PortfolioService;
use App\Support\Media\VideoLink;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PortfolioController extends Controller
{
    /** §5.6 (OD-11 legal item, copy only): rights to the work and consent from the people shown. */
    private const RIGHTS_MESSAGES = [
        'rights_attested.required' => 'Confirm that you own or may use this work and have consent from the people shown to publish it.',
        'rights_attested.accepted' => 'Confirm that you own or may use this work and have consent from the people shown to publish it.',
    ];

    public function __construct(private readonly PortfolioService $portfolio) {}

    public function index(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $items = $supplier->portfolioItems()->with(['mediaAsset', 'album'])->orderBy('sort_order')->orderBy('id')->get();

        return response()->json(['data' => PortfolioItemResource::collection($items)]);
    }

    public function store(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $data = $request->validate([
            'image' => StoreSupplierImageRequest::imageRules(),
            'caption' => ['nullable', 'string', 'max:300'],
            'alt_text' => ['nullable', 'string', 'max:300'],
            'rights_attested' => ['required', 'accepted'],
        ], self::RIGHTS_MESSAGES + StoreSupplierImageRequest::IMAGE_MESSAGES);

        $item = $this->portfolio->upload(
            $supplier,
            $request->user(),
            $data['image'],
            $data['caption'] ?? null,
            $data['alt_text'] ?? null,
        );

        return response()->json(['data' => new PortfolioItemResource($item)], 201);
    }

    /** A YouTube, Vimeo or Facebook link (BR-068); stored normalized, never downloaded. */
    public function storeVideo(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $data = $request->validate([
            'url' => ['bail', 'required', 'string', 'max:500', function (string $attribute, mixed $value, Closure $fail) {
                if (VideoLink::parse($value) === null) {
                    $fail(is_string($value) && preg_match('#facebook\.com/share/#i', $value)
                        ? 'Open the video on Facebook, then copy the address from your browser. Share links do not say which video it is.'
                        : 'Paste a YouTube, Vimeo or Facebook video link.');
                }
            }],
            'caption' => ['nullable', 'string', 'max:300'],
            'rights_attested' => ['required', 'accepted'],
        ], self::RIGHTS_MESSAGES);

        $item = $this->portfolio->addVideo($supplier, $request->user(), VideoLink::parse($data['url'])['url'], $data['caption'] ?? null);

        return response()->json(['data' => new PortfolioItemResource($item)], 201);
    }

    public function update(Request $request, Supplier $supplier, string $item): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $record = $supplier->portfolioItems()->where('ulid', $item)->firstOrFail();
        $data = $request->validate([
            'caption' => ['sometimes', 'nullable', 'string', 'max:300'],
            'alt_text' => ['sometimes', 'nullable', 'string', 'max:300'],
            'visibility' => ['sometimes', Rule::in(['visible', 'hidden'])],
            'album' => ['sometimes', 'nullable', 'string', 'size:26'],
        ]);
        if (array_key_exists('album', $data)) {
            // Only this business's own albums; another supplier's album id is refused like an unknown one.
            $albumId = $data['album'] === null ? null : $supplier->portfolioAlbums()->where('ulid', $data['album'])->value('id');
            if ($data['album'] !== null && $albumId === null) {
                throw ValidationException::withMessages(['album' => 'Choose one of your albums.']);
            }
            unset($data['album']);
            $data['portfolio_album_id'] = $albumId;
        }

        return response()->json([
            'data' => new PortfolioItemResource($this->portfolio->update($supplier, $record, $request->user(), $data)),
        ]);
    }

    public function reorder(Request $request, Supplier $supplier): Response
    {
        Gate::authorize('update', $supplier);
        $data = $request->validate([
            // Every photo is sent, so this must stay above the most a business can keep (twice its plan's photo limits).
            'items' => ['required', 'array', 'min:1', 'max:1000'],
            'items.*' => ['required', 'string', 'size:26', 'distinct'],
        ]);
        $this->portfolio->reorder($supplier, $request->user(), $data['items']);

        return response()->noContent();
    }

    public function destroy(Request $request, Supplier $supplier, string $item): Response
    {
        Gate::authorize('update', $supplier);
        $record = $supplier->portfolioItems()->where('ulid', $item)->firstOrFail();
        $this->portfolio->delete($supplier, $record, $request->user());

        return response()->noContent();
    }
}
