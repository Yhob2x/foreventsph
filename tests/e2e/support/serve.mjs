// Starts PHP's built-in server for the browser tests (webServer in playwright.config.ts), as `php artisan serve` does.
// Usage: node serve.mjs <host:port> <Playwright process id>; run it from public/.
import { execFileSync, spawn } from 'node:child_process'

const [address, runnerPid] = process.argv.slice(2)

// PHP 8.5 always has opcache built in; PHP 8.4 ships it as a separate file that php.ini may not load.
// Loading it a second time only prints a warning, so ask PHP first.
const hasOpcache = execFileSync('php', ['-r', 'echo (int) extension_loaded("Zend OPcache");'], { encoding: 'utf8' }).trim() === '1'

const php = spawn('php', [
  ...(hasOpcache ? [] : ['-d', 'zend_extension=opcache']),
  '-d', 'opcache.enable_cli=1',
  '-S', address,
  '../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php',
], { stdio: 'inherit' })
php.on('error', (error) => { throw error })
php.on('exit', (code) => process.exit(code ?? 1))

// Playwright stops this server itself, unless Playwright is killed (a closed terminal, a timeout). Then PHP would keep
// the port and the next run would fail with "port already used", so stop it once Playwright is gone.
setInterval(() => {
  try {
    process.kill(Number(runnerPid), 0) // signal 0 only checks that the process exists
  } catch {
    php.kill()
  }
}, 1000)
