# YIJIAN / AI restoration import (pilot)

## User flow
1. Use your own Gemini/ChatGPT or any external AI to restore the exact garment. Approve the result, record the garment in the 24-column Wardrobe Database, and keep original and restored images with matching names.
2. In 衣见 > 添加衣服 > 导入 AI 修整图, use **从文件导入**. Download the Sheet as CSV (first tab with standard headers) and select the matching restored PNG and original image files. Select the correct existing local profile first.
3. Review filename, category, status, and optional PNG transparency preview. Unknown subcategories require a manual type selection. Confirm selected rows. The app checks actual PNG signature and alpha, stores the PNG unchanged and preserves the original when supplied. All images, source metadata and item record are saved in a single IndexedDB transaction. Repeated UUID or Item ID within the profile is skipped.
4. The wardrobe and Wishlist contain the respective items. Back up using the existing settings tool. External metadata is retained in the item and backup. No independent JSON upload is needed.

## Optional Google Drive pilot
This feature is **read-only** and requires an existing Google Cloud web OAuth client owned by the tester. No client secret, paid service, API key or backend is needed in the code. Enable the Drive API and configure a Web application OAuth client, approved test account(s), and the exact site origin (for production GitHub Pages: https://yh-xd.github.io; local testing: http://localhost:5310). Set the authorized OAuth scope to https://www.googleapis.com/auth/drive.readonly. Read-only is a restricted scope covering account Drive files; the application only lists the selected root, its known clothing folders and one level of subcategory folders, exports the first Sheet tab as CSV, and reads matching selected image files. Do not enable general-public use before Google's verification requirements and any applicable costs are assessed. In case of any costs, keep using the local import.
Input client ID and private root folder link, consent, prepare login, connect and then review. Do not share folders publicly. The access token is session-memory only and is cleared from the import UI on reset/unmount (Google authorization itself can be revoked in Google Account). No Drive write, move, delete, continuous sync or Sheet write is implemented in this pilot.
References: https://developers.google.com/workspace/drive/api/guides/api-specific-auth ; https://developers.google.com/identity/oauth2/web/guides/use-token-model

## Validation and known limits
- Run `node --test tests/external-record.test.mjs` and `npm run build` on a complete checkout.
- Node tests cover parsing, approved rows, mapping, filename duplicates, alpha statistics and mocked read-only Drive scan. TypeScript check passed in the source-only working copy. Full build assets, real browser import and live OAuth require a complete checkout/test account; not yet verified.
- Transparent pixel detection is not a visual design-fidelity test; compare the original before approval. Geometry, material and color palette used for current 3D display are approximate, not scan-based reconstruction. The Sheet values are preserved verbatim in external.fields; current UI maps known categories and uses rendering defaults for unknown material.
- A failed row is not written. Local import is not multi-device sync. No changes to the original photo or the existing AI restoration engine. No public data from the owner's private Drive should be committed.
