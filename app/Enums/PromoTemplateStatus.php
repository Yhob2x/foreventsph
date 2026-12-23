<?php

namespace App\Enums;

/** Draft templates are seen by admins only. Unpublishing returns a template to draft. */
enum PromoTemplateStatus: string
{
    case Draft = 'draft';
    case Published = 'published';
}
