<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\HomeHeroPhotoRequest;
use App\Http\Requests\Admin\UpdateHomeHeroRequest;
use App\Services\Discovery\HomeHero;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Texts, switches and photos of the hero guests see on Home (WP-9.39). Every change is audited. */
class HomeHeroController extends Controller
{
    public function __construct(private readonly HomeHero $hero) {}

    public function show(): JsonResponse
    {
        return response()->json(['data' => ['slides' => $this->hero->slides(), 'photos' => $this->hero->photos(), 'max_photos' => HomeHero::MAX_PHOTOS]]);
    }

    public function update(UpdateHomeHeroRequest $request): JsonResponse
    {
        if ($request->has('slides')) {
            $this->hero->saveSlides($request->user(), $request->validated('slides'));
        }
        if ($request->has('photos')) {
            $this->hero->orderPhotos($request->user(), $request->validated('photos'));
        }

        return $this->show();
    }

    public function storePhoto(HomeHeroPhotoRequest $request): JsonResponse
    {
        $this->hero->addPhoto($request->user(), $request->file('photo'));

        return $this->show();
    }

    public function destroyPhoto(Request $request, string $photo): JsonResponse
    {
        $this->hero->removePhoto($request->user(), $photo);

        return $this->show();
    }
}
