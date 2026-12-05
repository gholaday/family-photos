# Family Photos

A small, private photo archive for the NAS. Browse everything by month, filter by person or year, view full screen, download originals (one, or several as a zip) and upload from any browser. It is only reachable on the home network, behind one shared password.

The photos stay as plain folders on the NAS. The app never changes, moves or deletes them: it keeps a small index and a thumbnail cache next to them, both safe to delete.

```
/volume1/Photos/
  Person1/2019/06/IMG_1234.HEIC      ← from iCloud (icloudpd)
  Person1/2019/06/IMG_1234_HEVC.MOV  ← its Live Photo video, shown with the photo
  Person2/…
  Uploads/2024/03/…                  ← added through the web page
```

Each top folder is a person in the filter. HEIC, JPEG, PNG, GIF, WebP, MOV and MP4 are supported.

## Set up on the Asustor

1. **Docker:** in App Central, install **Portainer CE**.
2. **Folders:** in File Explorer, create the share `Photos` (with a folder per person inside) and `Docker/family-photos` for the app's index.
3. **Image access:** the image is private on GitHub. On the NAS, sign in once:
   `docker login ghcr.io -u gholaday` with a GitHub token that has `read:packages`.
   (Or make the package public in GitHub → Packages; it contains no photos or passwords.)
4. **Stack:** in Portainer, go to Stacks, then Add stack, and paste [`docker-compose.yml`](docker-compose.yml). Under environment variables add:
   - `APP_PASSWORD`: the family password
   - `TZ`: your time zone, for example `America/Chicago`
5. Open `http://<nas-address>:8080`.

The first start indexes the library and makes thumbnails in the background, which can take a few hours for a large library. Browsing works while it runs.

**Keep it on the home network:** don't forward port 8080 on the router, and leave the Asustor's EZ-Connect off.

## Import from iCloud

On each phone, turn on **Settings → [name] → iCloud → Access iCloud Data on the Web**. If Advanced Data Protection is on, add `--adp-web-access` to the command below.

Then, over SSH on the NAS (turn SSH on in ADM under Services), run this once per person, with their folder name and Apple ID:

```sh
docker run -it --rm \
  -v /volume1/Photos/NAME:/data \
  -v /volume1/Docker/icloudpd/NAME:/config \
  -e TZ=America/Chicago \
  icloudpd/icloudpd:latest \
  icloudpd --directory /data --cookie-directory /config \
    --username APPLE_ID --folder-structure "{:%Y/%m}"
```

It asks for the Apple ID password and the 2FA code, then downloads originals into `Photos/<Person>/<year>/<month>/` and skips what it already has, so running it again later only fetches new photos. Press the refresh icon in the app (or wait up to 6 hours) to see them.

A first import can take hours, and closing SSH stops it. To avoid that, sign in first by running the command above with `--auth-only` added. Then run it again with `-d` in place of `-it --rm`, so it keeps going in the background. `docker logs -f <container>` shows progress, and `docker rm <container>` cleans up once it's done.

## Freeing up iCloud

1. Import both accounts.
2. Compare counts: the phone shows them at the bottom of the Library.
3. Open a few videos and Live Photos in the app.
4. **Back up the NAS** (below) before deleting anything.
5. Delete the old photos on the phone. They stay in Recently Deleted for 30 days.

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
| `UPLOAD_FOLDER` | `Uploads` | Folder in the library for web uploads. |
| `THUMB_CONCURRENCY` | `2` | Thumbnails made at once. |
| `TZ` | UTC | Time zone, used for upload folders. |

## Develop

Needs Node 22+, pnpm, ffmpeg and libheif (`heif-dec` or `heif-convert`).

```sh
pnpm install
cp .env.example .env    # set APP_PASSWORD
pnpm dev                # http://localhost:3000, library in ./library, index in ./data
pnpm test               # Live Photo pairing
```

Pushing to `main` builds `ghcr.io/gholaday/family-photos:latest`. To update the NAS, re-pull the stack in Portainer.
