<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/** One line of a proposal (WP-3.3). `line_total` = quantity × unit_price, computed on the server (BR-183). */
#[Fillable(['description', 'quantity', 'unit_price', 'line_total', 'sort_order'])]
class ProposalItem extends Model
{
    protected function casts(): array
    {
        return ['quantity' => 'decimal:2', 'unit_price' => 'decimal:2', 'line_total' => 'decimal:2'];
    }
}
