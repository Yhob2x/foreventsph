<?php

namespace App\Console\Commands;

use App\Services\EventRequests\EventRequestService;
use App\Support\EachRow;
use Illuminate\Console\Command;

/** BR-134 / REQ-M17-03: live event requests expire once their event date has passed. */
class ExpireEventRequests extends Command
{
    protected $signature = 'event-requests:expire';

    protected $description = 'Expire event requests whose event date has passed';

    public function handle(EventRequestService $requests): int
    {
        $rows = new EachRow;
        $this->info('Expired '.$requests->expireDue($rows).' event request(s).');

        return $rows->exitCode();
    }
}
