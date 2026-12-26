<?php

namespace App\Models;

use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;

/** A private file sent with a support message (WP-9.18). It leaves the private disk only through a checked download. */
class SupportAttachment extends Model
{
    use HasPublicUlid;

    protected $fillable = ['uploaded_by_user_id', 'name', 'extension', 'path', 'size_bytes'];

    protected $hidden = ['path'];

    public function fileName(): string
    {
        return "{$this->name}.{$this->extension}";
    }
}
