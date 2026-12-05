# Family Photos

A small, private photo archive for the NAS. Browse everything by month, filter by year, view full screen, download originals (one, or several as a zip) and upload from any browser. It is only reachable on the home network, behind one shared password.

The photos stay as plain folders on the NAS. The app never changes, moves or deletes them: it keeps a small index and a thumbnail cache next to them, both safe to delete.

```
/volume1/Photos/
  2019/06/IMG_1234.HEIC        ← from iCloud (icloudpd), the original as shot
  2019/06/IMG_1234_HEVC.MOV    ← its Live Photo video, shown with the photo
  2024/03/IMG_0042-2.HEIC      ← added through the web page (renamed if the name was taken)
```

Folders are the year and month the photo was taken; file names are the iPhone's own. Any other top folder (say `Scans/`) shows up as a choice in a folder filter. HEIC, JPEG, PNG, GIF, WebP, MOV and MP4 are supported.

## Set up on the Asustor

1. **Docker:** in App Central, install **Portainer CE**.
2. **Folders:** in File Explorer, create the share `Photos` and `Docker/family-photos` for the app's index.
3. **Stack:** in Portainer, go to Stacks, then Add stack, and paste [`docker-compose.yml`](docker-compose.yml). Under environment variables add:
   - `APP_PASSWORD`: the family password
   - `TZ`: your time zone, for example `America/Chicago`
4. Open `http://<nas-address>:8080`.

The first start indexes the library and makes thumbnails in the background, which can take a few hours for a large library. Browsing works while it runs.

**Keep it on the home network:** don't forward port 8080 on the router, and leave the Asustor's EZ-Connect off.

## Import from iCloud

On the phone, turn on **Settings → [name] → iCloud → Access iCloud Data on the Web**. If Advanced Data Protection is on, add `--adp-web-access` to the commands below.

Then, over SSH on the NAS (turn SSH on in ADM under Services), sign in once. It asks for the Apple ID password and the 2FA code, and remembers the session for a couple of months:

```sh
docker run -it --rm   -v /volume1/Photos:/data   -v /volume1/Docker/icloudpd:/config   -e TZ=America/Chicago   icloudpd/icloudpd:latest   icloudpd --directory /data --cookie-directory /config     --username APPLE_ID --folder-structure "{:%Y/%m}" --auth-only
```

Then start the import in the background, so closing SSH doesn't stop it. It is the same command with `-d --name icloud` in place of `-it --rm` and without `--auth-only`:

```sh
docker run -d --name icloud   -v /volume1/Photos:/data   -v /volume1/Docker/icloudpd:/config   -e TZ=America/Chicago   icloudpd/icloudpd:latest   icloudpd --directory /data --cookie-directory /config     --username APPLE_ID --folder-structure "{:%Y/%m}" --no-progress-bar
```

`docker logs -f icloud` shows progress, and `docker rm icloud` cleans up once it's done. A first import can take many hours. It downloads originals into `Photos/<year>/<month>/` and skips what it already has, so running it again later only fetches new photos. Press the refresh icon in the app (or wait up to 6 hours) to see them.

Keep `--folder-structure` as it is: icloudpd recognises what it already has by path, so changing it would download everything again.

## Freeing up iCloud

Once photos are off iCloud, the NAS holds the only copy, so back it up first (below).

1. **Compare counts.** The phone shows them at the bottom of the Library; the app should show about the same.
2. **Check a few** videos and Live Photos in the app.
3. **Dry run.** The import command (the `-it --rm` form) with these added deletes nothing and lists what would go:
   `--keep-icloud-recent-days 90 --dry-run`
4. **Delete.** Run it again without `--dry-run`. It downloads anything still missing, then deletes from iCloud every photo older than 90 days that is on the NAS. Use `0` to delete everything. With iCloud Photos on, this also removes them from the phone, so the last 90 days stay there.
5. **Empty Recently Deleted** (Photos → Albums) to get the space back. Deleted items stay there for 30 days, which is your undo, so wait until you're happy.

Don't use `--auto-delete`: it deletes NAS copies of photos deleted in iCloud.

## Backups

Once photos are off iCloud, the NAS holds the only copy, and RAID is not a backup.

- **USB drive:** Backup & Restore in ADM, weekly, copying the `Photos` share.
- **Off-site (recommended):** DataSync Center to Backblaze B2, or a second drive kept elsewhere.

The `Docker/family-photos` folder doesn't need a backup: it is rebuilt from the photos.

## Settings

| Variable | Default | |
| --- | --- | --- |
| `APP_PASSWORD` | (required) | The password. Changing it signs everyone out. |
| `PHOTOS_DIR` | `/photos` | The library. |
| `DATA_DIR` | `/data` | Index and thumbnails. |
| `UPLOAD_FOLDER` | (library root) | Folder in the library for web uploads, if not the year folders. |
| `THUMB_CONCURRENCY` | `2` | Thumbnails made at once. |
| `TZ` | UTC | Time zone, used for upload folders. |

## Develop

Needs Node 22+, pnpm, ffmpeg and libheif (`heif-dec` or `heif-convert`).

```sh
pnpm install
cp .env.example .env    # set APP_PASSWORD
pnpm dev                # http://localhost:3000, library in ./library/<year>/<month>, index in ./data
pnpm test               # Live Photo pairing
```

Pushing to `main` builds `ghcr.io/gholaday/family-photos:latest`. To update the NAS, re-pull the stack in Portainer.
