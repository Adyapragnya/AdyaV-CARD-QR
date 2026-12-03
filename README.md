# AdyaVCard

Open `index.html` to create a card. Use **Import JSON** and select the Desktop copy of `starter-library.json` to load Srikantha Mandagere’s card. Use **New card** for any other contact.

- **Direct contact** embeds the vCard in the QR. Compatible scanners offer to add it. This mode can work offline and cannot be disabled remotely.
- **Hosted page** is available when the editor is opened on its published HTTPS URL. Recipients see the services line and tap **Save contact**. If their browser downloads a VCF file, they can open it to import the contact. Phones require user confirmation before saving.
- Choose **Download PNG** to get a print-ready QR image with a white quiet zone. Scan it with the actual phones you expect to use before printing.
- Cards are saved in the current browser. Export the library to JSON for a durable backup, and import it on another browser when needed. The starter library and exported backups are kept out of Git.

## Publish with GitHub Pages

Push the source to the target repository. In **Settings → Pages**, select **Deploy from a branch**, then the source branch and **/(root)**. Open the published HTTPS URL to generate hosted QRs.

Hosted QR details are encoded in the link itself. Anyone with the QR can read those details. Editing a card requires a new QR. Keep the published URL stable and unpublish the site to take the hosted QR pages offline.

QR encoding uses Kazuhiko Arase’s qrcode-generator 2.0.4 under the MIT license. The vendored source includes its original copyright notice.
