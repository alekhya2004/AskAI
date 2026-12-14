# AskAI

**One AI. Endless Possibilities.**

AskAI is a BCA project with 20 entries in a searchable tool directory. The React frontend calls a Node.js server that manages authentication, history, usage and Gemini requests. The presenter edition serves the frontend and API from one address.

## Chat and study features

- **Chat** displays the reply as it arrives. Select the square Stop button to cancel a response and keep your question for editing.
- **Study studio** accepts pasted and dropped files. Document chat keeps the follow-up field at the bottom of the discussion.
- **Review queue** schedules missed quiz questions and flashcards for practice. Reveal an answer and choose Again, Good or Easy.
- **Export** a quiz or flashcard set for Anki, Quizlet, CSV or printing.
- **Code Generator** opens web projects in Live Preview. Use **Try calculator** without a model call.

## New in AskAI 2

- Open **Study studio** to chat with a document, summarize it, generate timed quizzes and flashcards, practice viva answers with a microphone or keyboard, explore a mind map or outline an assignment. The tabs reuse the same source. The dashboard shows your latest results. Use Save PDF and choose the browser's PDF printer.
- Open **AI tools** for image analysis, optional image generation and editing, SQL generation, code conversion, resume feedback and translation.
- These features use live Gemini except for the dashboard, scoring controls and exports. The original local examples are still available. See [deployment and presentation instructions](PRESENTATION.md) for privacy, pricing controls and optional PostgreSQL storage.
- Run `npm ci` and `npm run build` for the local version after editing source. Run `node scripts/build-live.mjs` to rebuild the Render edition and `npm test` to run the automated suite.

## Present online with Render

Follow [the live presentation guide](PRESENTATION.md) to deploy the protected presenter workspace. It requires a server-side Gemini key and a separate password. Test a new question before class. Use the local edition below for guest examples and account registration.

## Start on Windows

1. Extract the entire ZIP into a normal folder. Keep its contents together.
2. Double-click **Start-AskAI.cmd**. The packaged app needs Node.js 24 or later and opens at **http://127.0.0.1:4173**. Keep the terminal window open while using it.
3. Choose **Study studio**, open **Summarize** and paste a few sentences. In the local demo you can also try the example in **Code Generator**.

The compiled frontend, backend and fonts are included. The local demo starts without an npm install, database service or API key. Type **Ctrl+C** in the server window to stop. On macOS or Linux, run `node start.mjs` in the extracted folder and open the same address.

## Connect Gemini for your own questions

1. Create or copy a Gemini key in [Google AI Studio](https://aistudio.google.com/apikey).
2. Double-click **Connect-Gemini.cmd** in the extracted folder. Paste your key at the hidden prompt and press Enter. This saves the key in `backend/.env` on your computer.
3. Return to the AskAI tab. If you are a guest, choose **Sign in** or **Create an account**. Registering from a guest workspace keeps those chats. The server reads key changes from this project's configuration on the next request. Returning to the tab or refreshing it updates the status to **Gemini** for a signed-in user.
4. Ask **“Explain how React props work using a shopping cart example.”** Follow up with **“Now give me a code example.”** Open **Usage** to see the request and the token count reported by Gemini.

For manual setup, create `backend/.env` locally and set `GEMINI_API_KEY`. With `GEMINI_MODEL=auto`, the backend lists available models and prefers a stable Flash-Lite text model. Set an explicit model ID from your AI Studio account to override this choice. Existing process environment variables take precedence over the file. The interface, exported chats and logs do not contain the configured API key.

| Activity | Local demo | Signed in with Gemini configured |
| --- | --- | --- |
| Chat | Three sample topics, shorter versions and a binary-search code follow-up | Open-ended questions and follow-ups grounded in the current chat |
| Study summaries | Extract important sentences, key points or study notes from supplied text | Overview, five key points, plain-language explanation or study notes |
| Five example tools | Each form has a worked example. Choose **Use example**, then its action button. | Use your own instructions, code or text and adjust the settings for that tool |
| History | Guest history belongs to this browser session. Register to keep access through a login | Save, reopen, search titles and messages, rename, delete and export |
| Preferences | Brief length affects example replies | Personality, length, occupation and interests guide the model |
| Usage | Local requests count against the app's daily limit and use zero model tokens | The dashboard records the count returned by the provider |

## Selected tools

Choose **AI tools** in the sidebar or **Explore AI tools** on the welcome screen.

| Tool | What you can do |
| --- | --- |
| Study summaries | Choose a format and summarize your source. |
| Interactive quiz | Set a question count and difficulty, play a timed or untimed round and review answers. |
| Code Generator | Generate code in your chosen language. Open Live Preview to edit and test browser projects. |
| Code Explainer | Paste a snippet and choose an explanation level. Follow an example through the code. |
| Bug Fixer | Paste code and optionally add the error or expected behaviour. Get a diagnosis, a correction and a check. |
| Email Generator | Describe the purpose, add a recipient and set the tone. Get a subject and an email draft. |
| Text Rewriter | Paste a passage and choose a goal, such as clarity, grammar or concision. |
| AI Chat | Ask questions and continue the same conversation by typing or dictating. |

## Try Live Preview in Code Generator

1. Open **AI tools** and choose **Code Generator**. Select **HTML + CSS + JavaScript**.
2. Click **Try calculator** to open a working example without a Gemini request. For a new project, describe what you want, click **Generate code**, then click **Live Preview** under the answer.
3. Edit the page and click **Run** or press Ctrl+Enter (Cmd+Enter on Mac). On narrow screens, switch between **Editor** and **Output**. Try desktop, tablet and mobile widths, check the console, or stop the preview.
4. Copy the code or download the HTML before leaving the conversation. Editor changes are temporary and do not overwrite the original answer.

The preview supports self-contained HTML, CSS and browser JavaScript. It combines the first matching code block for each language. Other languages still generate code. The browser runs preview code inside a restricted frame with external requests blocked by default. Avoid entering secrets. Review downloaded HTML before opening it outside AskAI, where those restrictions no longer apply.

## Present the features

- In **Study studio**, open **Summarize** and paste notes or upload a file. Choose **Quiz** to reuse the same material. The interactive quiz requires a Gemini connection.
- Click the **microphone** in the message box, allow microphone access and speak. Review the transcript before sending. Dictation depends on browser support, microphone access and, in some browsers, the browser's speech service. The speaker button reads an answer aloud when speech synthesis is available.
- Use **Show** or **Hide** in the password field when signing in or creating an account.
- To delete a conversation, select the trash icon beside its title in **Recent chats**, or open it and choose **Delete chat**. Check the title in the confirmation. On phones, open the navigation menu to see **Recent chats**.
- Use **Ctrl+K** or **Search chats** to find a conversation. In an open chat, use the three-dot menu to rename it, download a TXT file or print a PDF.
- Open **Settings** to save the tutor personality or choose a preferred answer length. The moon button switches themes.
- Read **docs/AskAI-Project-Report.pdf** for the architecture, functional requirements, diagrams, validation results and a short demonstration sequence. The companion HTML is editable.

## Data and accounts

By default, the first launch creates `data/askai.sqlite` inside the extracted project. Restart the same copy to reopen previous accounts and chats. To back up the SQLite workspace, stop the server before copying its `data` folder. Start a separate copy with a separate data directory for an independent workspace.

The server issues a 14-day HTTP-only session cookie. It stores salted scrypt password hashes and a hash of each session token. Owner checks apply to conversation reads, edits, exports and the context sent to Gemini. User prompts, model answers and uploaded text are stored in the selected database. With live AI, the relevant prompt, preferences and recent chat context are sent to Gemini.

### Use MySQL

1. Install and start MySQL 8 or later. Create a database using `CREATE DATABASE askai CHARACTER SET utf8mb4;`. Use a local database account with access to create tables and read and write records in that database.
2. In the extracted project folder, run `npm run setup:mysql` once with internet access to install the optional mysql2 driver.
3. In `backend/.env`, set `DB_DRIVER=mysql` and fill in `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER` and `MYSQL_PASSWORD`.
4. Restart the app. It creates its tables from `backend/schema.sql`. Each database holds its own accounts and conversations. Switching drivers selects a different dataset.

### Plans and administrator view

Free accounts have 25 requests per UTC day and Pro accounts have 250 by default. Set `FREE_DAILY_LIMIT` and `PRO_DAILY_LIMIT` to change the allowances. The college build uses owner-assigned plans. Billing is outside this build.

After registering, find the account ID under **Settings → Preferences**. The server owner can add registered account IDs to the comma-separated `PRO_USER_IDS` or `ADMIN_USER_IDS` in `backend/.env`, then restart. The **Usage** page shows administrators aggregate account, chat and request counts. An administrator sees totals across the installation while conversation contents stay owner-scoped.

## Work on the source

Run these commands from the folder containing `package.json`. Installing the development dependencies requires npm registry access.

~~~text
npm ci
npm test
npm run build
npm start
~~~

For hot reload, run `npm run dev:api` and `npm run dev:ui` in separate terminals. Open the Vite URL printed in the second terminal. Its proxy targets port 4173 by default.

| Location | Purpose |
| --- | --- |
| `frontend/src/` | React views, chat composer, accessible dialogs, speech controls and Tailwind/CSS styling |
| `backend/app.js` | Express endpoints for accounts, sessions, preferences, history and usage |
| `backend/turns.js` | Ownership, limits, retry handling and atomic storage of each exchange |
| `backend/assistant.js` | Gemini REST integration, context selection, local examples and extractive summaries |
| `shared/tools.js`, `backend/tool-tasks.js` | Tool fields and choices, server-side validation, task instructions and demo answers |
| `backend/database.js`, `backend/schema.sql` | SQLite and MySQL data access and table definitions |
| `tests/` | Automated API, provider-contract and key-setup tests |
| `dist/` | Ready-to-run server bundle, frontend and fonts |

## If something goes wrong

| Symptom | What to check |
| --- | --- |
| Browser shows Local demo after adding a key | Check that the sidebar shows your account name. Return to the tab or press Ctrl+R. If the badge still says Local demo, compare the project folder and URL printed by the running launcher with the folder where you ran Connect-Gemini.cmd. Each copy reads its own configuration. |
| Gemini rejects a request or returns a quota message | Check the key and the model's access or quota in Google AI Studio. A failed request leaves the draft available and releases the app's allowance. |
| The address is already in use | Close the previous AskAI server or set another `PORT` in `backend/.env` and restart. The launcher displays the active address. |
| The microphone is unavailable | Open the local address in a browser with speech recognition, grant microphone access, or type in the same input. |
| MySQL startup fails | Check that MySQL is running, the database exists, credentials match and the optional driver is installed. |

The default host is the loopback interface on your laptop. A public deployment needs HTTPS, appropriate access controls, persistent database storage and its own operational testing. Set `COOKIE_SECURE=true` behind HTTPS.

**Technical references**

- [Gemini content generation](https://ai.google.dev/api/generate-content)
- [Gemini model discovery](https://ai.google.dev/api/models)
- [Browser speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)
- [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
