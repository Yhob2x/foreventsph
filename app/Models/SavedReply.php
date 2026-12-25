<?php

namespace App\Models;

use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/** A text a business uses again and again to answer customers (WP-4.8), shared by everyone who can edit it. */
#[Fillable(['title', 'body'])]
class SavedReply extends Model
{
    use HasPublicUlid;

    protected $table = 'supplier_saved_replies';
}
