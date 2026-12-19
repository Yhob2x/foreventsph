<?php

namespace App\Http\Controllers\Api\Auth;

use App\Actions\Auth\RegisterSupplier;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Auth\RegisterSupplierRequest;
use App\Http\Resources\MeResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;

class RegisterController extends Controller
{
    public function __invoke(RegisterSupplierRequest $request, RegisterSupplier $register): JsonResponse
    {
        $user = $register->handle($request->safe()->only(['name', 'email', 'password', 'business_name']));

        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return MeResource::make($user->load(['roles', 'suppliers']))->response()->setStatusCode(201);
    }
}
