# AskAI 2 | Presenting from another computer

## Update the existing Singapore service

1. Extract AskAI-Team-Update.zip. It contains the changes for alekhya2004/AskAI from revision d550c49. If your copy has newer edits, compare them before merging. Keep a copy of anything you need from the current workspace since redeployment can reset the default SQLite database.
2. Open [Upload files](https://github.com/alekhya2004/AskAI/upload/main) while signed in to the correct account. Drag the extracted contents together into the repository root. Include the folders with their inner structure intact. Do not upload the ZIP itself, an enclosing folder, passwords, API keys, databases or node_modules.
3. Confirm the paths include live/server.mjs, live/web/index.html, live/web/assets, frontend/src, backend and dist. Commit to main. The update includes prebuilt files for Render and the local launcher. Old files with different hashes can be left alone because each index references its new assets.
4. In [Render](https://dashboard.render.com/) open your existing Singapore Web Service. Keep the repository root, Node 24, main branch and the same private GEMINI_API_KEY and PRESENTER_PASSWORD. Leave those values in Environment. Do not post them to GitHub. You do not need a new Blueprint.
5. If necessary, use the following commands in Settings.

**Build Command**

    node --check live/server.mjs && test -s live/web/index.html && test -s backend/schema.sql

**Start Command**

    node live/server.mjs

6. Check Events for the new commit. If it did not start automatically, use Manual Deploy and Deploy latest commit. When the status reads Live, open [AskAI](https://askai-presentation-sg.onrender.com/) in a private browser window. Sign in with your presenter password. Check for Study studio in the sidebar. Open AI tools and check that it lists 20 entries across Study, Visual, Developer, Professional and General. A green service status confirms startup only. Send a new question and check for a real answer.
7. If deployment fails, check the first error under Logs. Missing files usually mean the contents were nested inside another folder. Use a previous successful deployment to roll back if needed. Never include credentials in shared screenshots.

## Verify the combined build

1. After signing in with your usual presenter password, look for **Review queue** in the sidebar. Check that **AI tools** has 20 entries.
2. Ask for a detailed explanation in **AI Chat**. During the response, press **Stop generating**. Edit the retained question and send again.
3. Paste or drop a short text file into **Study studio**. Open **Document chat**, ask about the source and send a follow-up in the field at the bottom.
4. Create a quiz. Export a CSV. Miss one question, finish the quiz, then open **Review queue**. Reveal the answer and grade your recall. Quiz and flashcard exports also include Anki, Quizlet and a printable sheet.
5. Check **Code Generator** using the example below.

The Render service uses the prebuilt files under live/. For future edits, merge the source first and run the local and hosted builds described in the README. Commit both builds together. The old standalone signup form in frontend/src/auth.jsx is unused. Keep using the presenter password on Render.

## Test the new preview

Choose **AI tools → Code Generator → Try calculator**. Enter 7 + 5 and press =. The result should be 12. This example works without a Gemini request.

For a live generation, select **HTML + CSS + JavaScript** and ask for a study timer with Start, Pause and Reset buttons. Choose **Generate code** and then **Live Preview** under the response. Test a button, edit the title and click **Run** again. Switch to mobile width and download the page if you want to keep the changes.

## Five-minute demo

1. On your friend's computer, use the HTTPS link in a private window. No Node installation or API key entry is needed. Wake the site and test it before class.
2. Open Study studio. Upload a sample PDF or paste the following material.

> A queue removes the oldest waiting item first. A stack removes the most recently added item first. Breadth-first search uses a queue to visit one level at a time. Depth-first search explores a path before backtracking, using a stack or recursion. In an unweighted graph, breadth-first search finds a shortest path in number of edges. A visited set helps avoid repeated work on cyclic graphs.

3. Ask "Why does breadth-first search find a shortest path here?" Follow up with "What changes if some edges are more expensive?" Show the answer, then use Summarize and choose Five key points.
4. Switch to Quiz. Choose three questions, start the timer, answer and review explanations. Open Dashboard. Try Cards, Map and Viva using the same material. Speech requires browser support and permission. Typing works without a microphone.
5. Open AI tools. Try Image analyzer with a diagram, Code converter with a Python function, or SQL generator with a sample table. Choose Save PDF where available and select Save as PDF in your print dialog.
6. Sign out, close the private window and remove any downloaded files from the borrowed computer.

## Usage and privacy

- Use sample material. Gemini receives submitted text and attachments. PDF and image files up to 6 MB are sent again for each related request. TXT and MD files are limited to 100 KB and 24,000 characters.
- Chat history includes submitted text, filenames and generated text. The server does not save uploaded binary files or generated image bytes in the chat database. Download images immediately. Use Document chat in the same tab for file follow-ups. Refreshing clears active files and interactive states. Saved chats retain text versions.
- The presenter account is shared by anyone with its password. Scores are practice records, including self-rated flashcards, and are stored separately from chats. The dashboard uses the latest 100 sessions. Deleting a chat does not remove a score. Free Render instances use temporary local storage. Export important results before restarting or redeploying.
- The default application limit is 25 successful or pending requests per day for a free account unless overridden by FREE_DAILY_LIMIT. Each viva answer uses a request. Google has separate model and project limits and may charge for requests. Check the [pricing page](https://ai.google.dev/gemini-api/docs/pricing) and your quota before presenting. A provider failure is shown as an error. There is no silent switch to sample answers.
- A 429 error indicates a quota or rate limit. For a model error check model availability, file compatibility and billing. GEMINI_MODEL defaults to auto. An explicit supported model ID can be supplied in Render.

## Optional image generation and editing

Image analysis uses your multimodal text model. Image generation and editing use a separate paid model with the same server-side key. The default model is gemini-nano-banana-2.1. Leave generation off to avoid image generation costs.

1. Confirm you want paid usage and your Google project has billing and access to the image model. Check [image documentation](https://ai.google.dev/gemini-api/docs/image-generation).
2. In Render open the existing service, select Environment, then add ENABLE_IMAGE_GENERATION with value true. Optionally set IMAGE_DAILY_LIMIT to 1 for a single demonstration. The default is 3 per account per UTC day. This app limit is not a provider spending cap. GEMINI_IMAGE_MODEL can override the default with a compatible Interactions image model.
3. Save and redeploy. Open AI tools, then Image generator. Enter your description, optionally attach a reference image, choose a style and ratio and accept the charge notice. Download the output. Regenerating makes another request. Set ENABLE_IMAGE_GENERATION to false and redeploy to disable this tool again.

## Optional persistent PostgreSQL storage

SQLite works without extra installation. For permanent storage, provision a PostgreSQL database you control and review any costs. Use a new empty database and keep its URL private. In Render set DB_DRIVER to postgres and DATABASE_URL to the connection string provided by your database host. Configure TLS as required by the host. Prepend the driver installation to the build command.

    npm install --prefix backend/postgres && node --check live/server.mjs && test -s live/web/index.html && test -s backend/schema.sql

Keep the same start command. The app creates tables at startup. Switching databases does not copy previous records. This optional path needs a real database test before use. Sign in, generate a result, restart and check it persists. For the normal presentation leave DB_DRIVER unset.
