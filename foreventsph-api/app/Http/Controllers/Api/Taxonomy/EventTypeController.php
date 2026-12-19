<?php

namespace App\Http\Controllers\Api\Taxonomy;

use App\Http\Controllers\Controller;
use App\Http\Resources\Taxonomy\EventTypeResource;
use App\Models\EventType;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/** Public event types (Wedding, Birthday, …). */
class EventTypeController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return EventTypeResource::collection(EventType::query()->active()->orderBy('name')->get());
    }
}
