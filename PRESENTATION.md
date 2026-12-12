# AskAI live presentation

Use this update with [alekhya2004/AskAI](https://github.com/alekhya2004/AskAI) at revision 172195f. It adds a separate, password-protected version for a classroom presentation. The original Windows launchers and npm start still run the local edition.

## Upload once

1. Extract AskAI-Live-Update.zip into a new folder. Open it until render.yaml and the live folder are visible together.
2. Open https://github.com/alekhya2004/AskAI/upload/main while signed into GitHub. Drag the files and folders inside the extracted folder into the uploader. Keep the folder structure. Don't upload the ZIP, its outer folder, a real .env, a database or node_modules.
3. Check the changed paths, then commit the update to main. On the repository home page, confirm that render.yaml sits beside package.json. Check that live/server.mjs and live/web/index.html are present.
4. If you have modified the same files since 172195f, review those differences before merging.

## Deploy on Render

1. Open https://dashboard.render.com/ and choose New → Blueprint. Connect the GitHub repository alekhya2004/AskAI. Grant access only to this repository if asked.
2. Name the Blueprint AskAI, select main and leave the Blueprint path as render.yaml. The Blueprint defines one free Node web service using the prebuilt live folder.
3. Provide GEMINI_API_KEY from https://aistudio.google.com/apikey and a different, unique PRESENTER_PASSWORD of 12 to 128 characters. Do this privately in Render. Never add either value to GitHub, a public screenshot, the browser's frontend code or a chat. Use the value only, without quotes or a variable name.
4. Check the plan, select Deploy Blueprint and wait for Live. Open the web service's HTTPS link. Bookmark that link. The service logs only confirm startup. They do not verify Gemini.
5. Sign in with your presenter password. There's no registration for this version. The workspace belongs to one presenter and anyone who knows this password can see its chats and consume your API quota.
6. If you already created a Render Web Service for this project, you can reuse it instead of deploying a second service. Keep the repository root as the working directory, use Node version 24.x, set the two secrets above, set the build command to node --check live/server.mjs and the start command to node live/server.mjs. Save and redeploy. Do not leave a duplicate service running with your key.

## Rehearse on another device

Open the HTTPS site from a phone using mobile data. Your own laptop can be off. Test again 5–10 minutes before presenting. On a borrowed computer, use a private window, decline password saving, sign out and close the window after the session.

1. Ask a fresh question such as "Explain a database transaction using a college library example." Then ask "What could go wrong if two people borrow the last copy at once?"
2. Go to AI tools → Quiz Generator. Enter a topic supplied by the teacher and choose five intermediate questions. Check the answer key.
3. Open Summariser. Paste a new, non-sensitive paragraph. Select Plain language. Text and Markdown files are supported up to 24,000 characters and 100 KiB.
4. Try Code Generator with Java and a new task. Review the output before treating it as correct. This tool generates code and does not run it.
5. A fresh successful response shows "Gemini replied" in the header. Check Usage for provider token counts. Refreshing clears the in-page reply indicator. A Gemini label alone means a key is configured.
6. Never use confidential documents. The server sends prompts, relevant history and preferences to Gemini. The app stores messages and responses in its own database.

## If something goes wrong

- Local demo or a guest workspace means you opened the original edition. Check the deployed URL and the Render start command. The presentation uses node live/server.mjs.
- A missing setting in Render logs means you need to open Environment, correct the named variable and redeploy. The presentation requires both secrets.
- HTTP 400, 401 or 403 from Google means you should check the key, project and model access in AI Studio. For a missing or unsuitable model, set GEMINI_MODEL to a text model ID available to the project. The default auto setting discovers a Flash-Lite or Flash model.
- A Google 429 means that Google is limiting requests. Check the project quota and try later. The app's separate allowance is 25 successful requests per UTC day by default. FREE_DAILY_LIMIT changes the app allowance only.
- For HTTP 503 or a timeout, retry once after a short pause. An unavailable Gemini service cannot produce a live answer. The app keeps failed drafts while the page stays open.
- If the service sleeps, reopen the link and allow time for startup. Free Render instances sleep after 15 minutes idle and lose SQLite changes on sleep, restart or redeploy. A fresh instance recreates the presenter login from the Render password. Old chats can disappear. Export important work before leaving.
- For durable SQLite storage, use a service plan with a persistent disk and set SQLITE_PATH to a file on that mounted disk. Suspend the service after your presentation if you no longer need it.

## Developer notes

The backend entry is backend/live.js. It reads only server environment settings, serves live/web and uses a separate SQLite database. The health endpoint /api/health only checks server readiness. No test or health check in the supplied package uses your real key. The frontend and server are prebuilt with Node 24. After source edits, run node scripts/build-live.mjs with dependencies installed, then commit the refreshed live folder. Run node --test tests/*.test.js to test the source. Test responses use a simulated Google connection.

- https://render.com/docs/infrastructure-as-code
- https://render.com/docs/free
- https://ai.google.dev/gemini-api/docs/api-key
