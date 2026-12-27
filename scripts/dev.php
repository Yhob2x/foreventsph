<?php

// Local development only: runs the app server, the queue worker and Vite together (`composer dev`).
// Ctrl+C stops all three. The worker processes portfolio, logo and cover images; Vite serves the
// React pages with hot reload (open http://localhost:8000, not Vite's own port).

require __DIR__.'/../vendor/autoload.php';

use Symfony\Component\Process\Process;

chdir(__DIR__.'/..');

// The server `php artisan serve` starts, with opcache on: without it PHP compiles the framework again for every request
// (about 210 ms instead of 50 ms). PHP 8.5 has opcache built in; PHP 8.4 ships it as a file that php.ini may not load.
$opcache = [...(extension_loaded('Zend OPcache') ? [] : ['-d', 'zend_extension=opcache']), '-d', 'opcache.enable_cli=1', '-d', 'opcache.revalidate_freq=0'];

$processes = [
    'server' => new Process([PHP_BINARY, ...$opcache, '-S', '127.0.0.1:8000', '../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php'], 'public'),
    'queue' => new Process([PHP_BINARY, 'artisan', 'queue:listen', '--tries=1']),
    'vite' => Process::fromShellCommandline('npm run dev'), // a shell finds npm.cmd on Windows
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
