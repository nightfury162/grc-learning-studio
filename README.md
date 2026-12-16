# GRC Learning Studio — deployment guide

A static, mobile-friendly learning tracker with 156 existing curriculum topics, Google sign-in, per-user Firestore progress, local queued edits, JSON backups, and an installable PWA shell. No backend server or build command is needed. Curriculum and topic IDs are preserved from the previous HTML. This is a hosting upgrade, not a new verification of the learning materials.

## 1. Create a Firebase project (no-cost Spark plan)

1. Visit https://console.firebase.google.com/ and create a project, e.g. `grc-learning-studio`. The project ID must be globally unique. Google Analytics is optional; turn it off for this personal app.
2. In Project overview, click the web app icon (`</>`), register an app, and copy the `firebaseConfig` object. Do not select Firebase Hosting when registering; GitHub Pages will serve the site.
3. Open `firebase-config.js` in VS Code. Replace its object (not the `window.FIREBASE_CONFIG =` prefix) with the copied web configuration. Save. Web config is public client configuration; do not use an Admin SDK key, service account JSON or private key.
4. Open Build > Authentication > Get started > Sign-in method > Google. Enable Google, choose the support email, and save.
5. Open Build > Firestore Database > Create database. Choose Standard edition if prompted, default database ID `(default)`, and a nearby location (Mumbai `asia-south1` if available). Start in production mode. Location may not be changeable later. Stay on Spark; do not enable billing.
6. In Firestore > Rules, replace the contents with all of `firestore.rules` from this package and Publish. The rules restrict access to the signed-in user's own topic records and validate the field types. Do not use test-mode rules. No collections need to be manually created.

## 2. Publish to GitHub Pages

1. Create a **public** repository named `grc-learning-studio` at https://github.com/new (GitHub Free supports Pages in public repositories). Your learning curriculum and web config will be public, while progress is protected by Firestore rules. Do not upload progress backups, credentials, client data or service account keys.
2. Extract the ZIP and upload the **contents** of the `grc-learning-studio` folder into the repository root: `index.html`, `app.js`, `curriculum.js`, `styles.css`, `firebase-config.js`, `manifest.webmanifest`, `sw.js`, `firestore.rules`, `README.md`, `.nojekyll`, and `icons/`. `index.html` must be in the repository root, not nested under another folder. Use Add file > Upload files (drag the files and icons folder) > Commit changes, or Git on Windows.
3. Repository Settings > Pages > Build and deployment > Deploy from a branch > `main` > `/ (root)` > Save. If the repo's default branch has another name, select it. GitHub will publish the URL in Pages settings when ready.
4. Expected URL shape: `https://YOUR-USERNAME.github.io/grc-learning-studio/`. Use the actual URL from Pages settings. Enable Enforce HTTPS if available.
5. In Firebase Authentication > Settings > Authorized domains > Add domain, enter `YOUR-USERNAME.github.io` (your actual GitHub username; hostname only, no protocol, path or slash). Google login uses a popup, not a redirect. Open the hosted site in Chrome or Edge rather than an in-app browser.

Optional Windows Git upload instead of browser (run from the extracted folder, after editing firebase-config.js; create an empty repo first):

```powershell
git init
git add .
git commit -m "Deploy GRC Learning Studio"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/grc-learning-studio.git
git push -u origin main
```

## 3. Verify before relying on cloud sync

- Open the published URL. Google sign-in should be enabled. Sign in with your own Google account.
- Check a topic, bookmark it, and enter a sample note. Wait for **Cloud synced**. In Firestore Data, verify a document appears at `users/<your UID>/topics/<encoded topic key>`.
- Open the same URL on your phone in Chrome and sign in using the same account. Verify the completed topic, bookmark, and note are present. Uncheck it on the phone; confirm the laptop updates.
- Optional: with the page already loaded, disconnect the internet, check a topic, reconnect and verify it syncs. Try closing and reopening offline after the first successful installation. The app shell is cached; externally hosted study materials and first sign-in need internet. Firebase SDK caching is best-effort; if auth cannot initialize offline, guest mode is available but account progress may be unavailable until reconnection.
- Test account isolation: sign in with another account and ensure it cannot see the first account's progress. For stronger validation, use the Firebase Rules Playground/emulator with an authenticated UID different from the target path; reads and writes must be denied.
- Export backups periodically; local browser storage can be cleared by the OS/browser. Do not store client/confidential audit information in personal study notes.

## 4. Import your old progress

In the previous HTML, click Export progress. On the hosted studio, sign in first, choose Restore backup and select that JSON. Confirm merging. Matching included fields overwrite cloud fields; omitted fields remain unchanged. If you studied as a guest on the hosted site, use Merge guest progress after signing in. No automatic guest-to-account merging occurs. Verify the count and cloud sync before deleting the old backup.

## 5. Install on devices

- Android Chrome: open the live URL > menu (three dots) > Add to Home screen / Install app. Use the app's Install app button if displayed.
- Windows Edge/Chrome: use the address-bar install icon or browser menu > Install app, if available.
- Offline access requires an initial successful online load on that browser. Sign in while online; authentication and external learning links are not guaranteed offline.

## Updates, sync and limits

- Update the files in GitHub and commit. When changing app assets, increment the cache version in `sw.js`; refresh the live site. Keep the existing topic group names and positions to preserve topic IDs; if changing the curriculum structure, add a migration mapping first.
- The app saves individual topic fields, batches queued edits, and listens for remote changes. Offline edits are saved in local storage and uploaded on reconnection once authenticated. Edits to different fields merge; if the same field is edited on two devices, the last cloud write wins. This is intended for one person's study, not collaborative editing or simultaneous multi-tab use.
- Login and cloud sync require your own configured project; no live credentials are supplied. Free tiers have quotas; Spark avoids paid usage but may suspend service if quotas are exceeded.
- In case of `auth/unauthorized-domain`, add the exact GitHub Pages hostname in Firebase Authentication settings. For `permission-denied`, publish the provided rules and verify the account and project config. For a disabled sign-in button, inspect `firebase-config.js` on GitHub and refresh after deployment. If login popups are blocked, use a regular desktop/mobile browser and permit popups for the site.

Official references:
- https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- https://firebase.google.com/docs/auth/web/google-signin
- https://firebase.google.com/docs/firestore/security/get-started
- https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- https://firebase.google.com/docs/firestore/quotas
