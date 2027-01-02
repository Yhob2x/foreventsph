<?php

namespace App\Console\Commands;

use App\Services\Proposals\ProposalService;
use App\Support\EachRow;
use Illuminate\Console\Command;

/** BR-184 / US-M23-01: sent or viewed proposals expire once their valid-until date has passed. */
class ExpireProposals extends Command
{
    protected $signature = 'proposals:expire';

    protected $description = 'Expire sent proposals whose valid-until date has passed';

    public function handle(ProposalService $proposals): int
    {
        $rows = new EachRow;
        $this->info('Expired '.$proposals->expireDue($rows).' proposal(s).');

        return $rows->exitCode();
    }
}
