<?php

namespace App\Services\Billing;

use App\Models\PlatformSetting;
use App\Models\SubscriptionPayment;
use App\Models\Supplier;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The QR picture suppliers pay with and the receipts they send (WP-4.10). On the private disk, which has no public address. */
class PaymentFiles
{
    public const QR_KEY = 'payment_qr_path';

    private const DISK = 'local';

    /** What a file may be, and what the browser is told it is. */
    private const TYPES = ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];

    public const RULES = ['bail', 'required', 'file', 'mimes:jpg,jpeg,png,webp', 'mimetypes:image/jpeg,image/png,image/webp', 'max:10240'];

    /** @return array<string, string> */
    public static function messages(string $field): array
    {
        $type = 'Choose a JPG, PNG or WebP picture.';

        return ["{$field}.required" => 'Attach a picture.', "{$field}.mimes" => $type, "{$field}.mimetypes" => $type, "{$field}.max" => 'The picture can be up to 10 MB.'];
    }

    public static function keepReceipt(UploadedFile $file, Supplier $supplier): string
    {
        return self::keep($file, "payment-receipts/{$supplier->ulid}");
    }

    public static function keepQr(UploadedFile $file): string
    {
        return self::keep($file, 'payment-qr');
    }

    /** Call it in the transaction that saves the path. The name is random and the ending follows the content, not the sender's name. */
    private static function keep(UploadedFile $file, string $folder): string
    {
        $path = $file->store($folder, self::DISK) ?: throw new RuntimeException('Unable to store a payment picture.');
        DB::afterRollBack(fn () => Storage::disk(self::DISK)->delete($path));

        return $path;
    }

    /** The receipt of a withdrawn payment proves nothing. Call it in the transaction that clears the path. */
    public static function deleteReceipt(SubscriptionPayment $payment): void
    {
        if (($path = $payment->receipt_path) !== null) {
            DB::afterCommit(fn () => self::delete($path));
        }
    }

    public static function delete(string $path): void
    {
        Storage::disk(self::DISK)->delete($path);
    }

    public static function qrPath(): ?string
    {
        return PlatformSetting::valueOf(self::QR_KEY) ?: null;
    }

    /** Changes with the picture, so a browser never shows an old QR code. */
    public static function qrVersion(): ?string
    {
        return ($path = self::qrPath()) === null ? null : substr(hash('sha256', $path), 0, 12);
    }

    /** Shown in the page, only as a picture, and never kept by a shared cache. */
    public static function show(?string $path): StreamedResponse
    {
        $type = self::TYPES[pathinfo((string) $path, PATHINFO_EXTENSION)] ?? null;
        abort_unless($path !== null && $type !== null && Storage::disk(self::DISK)->exists($path), 404);

        return Storage::disk(self::DISK)->response($path, headers: ['Content-Type' => $type, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store']);
    }
}
