# Bench

An offline workshop inventory for iPhone. No account, no server: the data lives on the phone.

## Install on iPhone
1. Open the app link in **Safari**.
2. Share → **Add to Home Screen**.
3. Open Bench from the Home Screen. After the first open it works without internet.

## Backup
Your inventory is stored only on the phone. Use **Backup → Save backup file** now and then and keep the file in iCloud Drive or Files. **Restore from file** loads it back.

## Updating the app
Change the files, bump `VERSION` in `sw.js`, push to `main`. Phones pick up the new version the next time Bench is opened online.

`data.js` is only the starting list for a brand-new install. Changing it does not touch inventories already on a phone.
