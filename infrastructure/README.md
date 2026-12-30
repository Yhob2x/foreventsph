# Put foreventsPh online

Everything for one server is in this folder. **Nothing is online yet.** You need a server, a domain and a mail account first; the steps then take one evening.

The GitHub check "Server setup" builds a whole test server from these files: set up, deploy, back up, restore, go back. Do not start on a real server while that check is red.

| File | What it does |
|---|---|
| `setup-server.sh` | Prepares an empty server: web server, PHP, database, firewall, HTTPS, daily jobs |
| `deploy/deploy.sh` | Puts a version online, or goes back to the one before (`foreventsph-deploy`) |
| `backup/backup.sh` | Backup every night (`foreventsph-backup`) |
| `backup/restore-test.sh` | Proves that a backup can be read (`foreventsph-restore-test`) |
| `deploy/production.env.example` | The settings of the live site |
| other files in `deploy/` and `nginx/` | Settings that `setup-server.sh` installs |

## 1. Decide and get these first

| What | Advice | Decision |
|---|---|---|
| Server | A VPS with **Ubuntu 24.04**, 2 processors, **4 GB memory**, 80 GB disk, in Singapore (close to Negros). Not shared hosting: the site needs a program that always runs | OD-09 |
| Domain | One name, for example `foreventsph.com` or `foreventsph.ph` | OD-01 |
| Mail | A mail service that sends from your domain is best. Gmail works for a small beta, with a daily limit | OD-16 |
| A place for backups outside the server | Google Drive or any storage `rclone` knows | OD-09 |
| A watcher | A free service that opens `https://<domain>/api/v1/health` every 5 minutes and emails you | OD-12 |
| Lawyer | The Terms, the Privacy Notice and the consent texts are still drafts | OD-11 |

## 2. Point the domain to the server

At the domain company, add an `A` record: name `@`, value: the address of the server. Wait until `ping <domain>` shows that address.

In Google Cloud, open the OAuth client that the app uses. Add `https://<domain>` to **Authorized JavaScript origins**. Without it nobody can sign in with Google.

## 3. Prepare the server

Sign in with an SSH key, as a user that can use `sudo`.

```bash
git clone https://github.com/Yhob2x/foreventsph.git
cd foreventsph
sudo bash infrastructure/setup-server.sh <domain> <your email>
```

Then turn off signing in with a password. First check in a **second** window that your key works, or you can lock yourself out.

```bash
echo -e 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin prohibit-password' | sudo tee /etc/ssh/sshd_config.d/00-keys-only.conf
sudo systemctl reload ssh
```

## 4. Fill in the settings

```bash
sudo nano /var/www/foreventsph/shared/.env
```

Fill in the lines marked `TODO`: `GOOGLE_CLIENT_ID` and `MAIL_*`. The passwords and keys are already there, made new for this server. Do not copy them from your own computer. Save the whole file in your password manager.

After a later change to this file, deploy the same version again.

## 5. Turn on the backups

On **your own computer**, not on the server, make a key with [age](https://github.com/FiloSottile/age): `age-keygen -o foreventsph-backup-key.txt`. Keep that file in your password manager. **Without it no backup can be opened.** On the server, save only the public line that starts with `age1`:

```bash
echo 'age1...' | sudo tee /etc/foreventsph/backup.pub
```

Connect the second place with `sudo rclone config`. Make two entries: the storage itself, and one of the type `crypt` on top of it, because the files include private proof of suppliers. Save the two crypt passwords in your password manager too. Then:

```bash
echo 'REMOTE=<name of the crypt entry>:' | sudo tee /etc/foreventsph/backup.env
sudo foreventsph-backup
```

It must end with `backup finished`. It runs every night at 01:00. Photos that were moved to Google Drive are no longer on the server, so this backup does not hold them.

## 6. Put the site online

Only deploy a version whose GitHub checks are green.

```bash
sudo foreventsph-deploy main
cd /var/www/foreventsph/current
sudo -u www-data php8.4 artisan app:create-admin <your email> --super
```

The script makes a backup, asks before it changes the database, and checks the settings. The old version stays online until everything has passed. It goes back by itself when the new version does not answer.

| Later | Command |
|---|---|
| New version | `sudo foreventsph-deploy main` |
| Go back one version | `sudo foreventsph-deploy --rollback` (the database stays as it is) |
| Is it working? | `https://<domain>/api/v1/health` shows `ok`; the admin overview shows no warning |
| Errors | `/var/www/foreventsph/shared/storage/logs/` |

## 7. Try it before you invite people

Go through `docs/pre-launch-audit/13_LAUNCH_READINESS_CHECKLIST.md`. Most important: sign in with Google, reset an admin password by email, send one inquiry from a phone, and test one backup:

```bash
sudo foreventsph-restore-test /var/backups/foreventsph/<file> <key file>
```

Copy the key file to the server only for this test and remove it afterwards.

Search engines stay out until you set `SEARCH_ENGINES_ALLOWED=true`. Do that at the real launch, after the lawyer approved the texts.

## If the server is lost

New server, steps 2 to 4. Put the saved `.env` back, but keep the new `DB_PASSWORD`. Run steps 5 and 6. Then stop the site, load the newest backup and copy the files back:

```bash
sudo systemctl stop foreventsph-queue php8.4-fpm
age -d -i <key file> <backup file> | gunzip | sudo mysql foreventsph
sudo rclone copy <crypt entry>:files /var/www/foreventsph/shared/storage/app
sudo chown -R www-data:www-data /var/www/foreventsph/shared/storage
sudo systemctl start php8.4-fpm foreventsph-queue
```
