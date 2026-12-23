<?php

namespace App\Http\Controllers;

use App\Models\PromoTemplate;
use App\Services\Promo\PromoStudioService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * The library picture of a template: small, with placeholder content. For suppliers while the template is live or
 * used by one of their designs, and for admins always. The address carries a version, so browsers may keep it.
 */
class PromoSampleController extends Controller
{
    public function __invoke(Request $request, string $template, PromoStudioService $studio): Response
    {
        $item = PromoTemplate::query()->where('ulid', $template)->firstOrFail();
        $user = $request->user();
        abort_unless($user->can('promo-templates.manage') || ($user->suppliers()->exists()
            && ($item->isLive() || $item->designs()->whereIn('supplier_id', $user->suppliers()->select('suppliers.id'))->exists())), 404);

        return response($studio->sample($item), 200, ['Content-Type' => 'image/jpeg', 'Cache-Control' => 'private, max-age=604800']);
    }
}
