<?php

// Local development only: runs the API server and the queue worker together (`composer dev`).
// Ctrl+C stops both. The worker processes portfolio, logo and cover images.

require __DIR__.'/../vendor/autoload.php';

use Symfony\Component\Process\Process;

chdir(__DIR__.'/..');

$processes = [
    'server' => new Process([PHP_BINARY, 'artisan', 'serve', '--port=8000']),
    'queue' => new Process([PHP_BINARY, 'artisan', 'queue:listen', '--tries=1']),
];

foreach ($processes as $name => $process) {
    $process->setTimeout(null);
    $process->start(function (string $type, string $output) use ($name): void {
        foreach (preg_split('/\R/', rtrim($output)) as $line) {
            echo "[{$name}] {$line}".PHP_EOL;
        }
    });
}

// Stop everything as soon as one process exits, so a failed server does not leave a lone worker.
while (true) {
    foreach ($processes as $name => $process) {
        if (! $process->isRunning()) {
            echo "[{$name}] stopped (exit {$process->getExitCode()}); stopping the rest.".PHP_EOL;
            foreach ($processes as $other) {
                $other->stop(3);
            }
            exit($process->getExitCode() ?? 1);
        }
    }
    usleep(200_000);
}
