# Shri Sai Cashew Products — Frontend

A responsive React + Vite storefront with a cream, forest-green and gold bright theme, an optional dark mode and a WhatsApp enquiry/order flow.

## Run locally
1. Install Node.js (LTS).
2. Extract this folder and open it in VS Code.
3. Run `npm install`.
4. Run `npm run dev`.
5. Open the local URL printed by Vite.

## Offers spreadsheet (local development)
When the local dev server starts, it creates `local-data\offers.xlsx` in the project folder. Submitting the offers form appends the submission time, name, contact number, email, address and consent status to the `Offers` worksheet. The form requires consent and saves only on this computer; the development server blocks direct web access to the spreadsheet.

Keep the workbook closed in Excel while entries are being submitted. To choose another local workbook path, set `OFFERS_WORKBOOK_PATH` in the terminal before running `npm run dev`. The local form writes only to this workbook. The local offers API is available only through the development server and must not be exposed publicly.

## Cloudflare Pages and Google Sheets
The production offers form uses the Cloudflare Pages Function at `functions\api\offers.js`. Set the Pages build command to `npm run build` and the output directory to `dist`. The `Offers` tab must use these row-one headers, in order: `Received at (UTC)`, `Name`, `Contact number`, `Email`, `Address`, `Offers consent`. If the tab is empty, the function creates this header row; if existing headers differ, it rejects the submission rather than writing into unknown columns.

Enable the Google Sheets API for a Google Cloud service account, then share the Sheet as an editor with that service account. Keep the Sheet restricted: only your two human accounts and the server-side service account should have access. Configure these Cloudflare Pages Function variables:
- `GOOGLE_SHEET_ID` — the ID in the Sheet URL.
- `GOOGLE_SERVICE_ACCOUNT_EMAIL` — the service account email.
- `GOOGLE_PRIVATE_KEY` — secret containing the service account private key.
- `TURNSTILE_SECRET_KEY` — secret from the Cloudflare Turnstile widget.

Set `VITE_TURNSTILE_SITE_KEY` as a Cloudflare Pages build variable (the public site key is not a secret). Configure the Turnstile widget for the live website hostname. Never put the Google private key or Turnstile secret in frontend code, `.env.example`, or GitHub. The live form remains disabled until its public Turnstile site key is configured. Local development continues to use `local-data\offers.xlsx` and does not require Google credentials.

## Replacing product images
The replaceable images are in `public\images`. The homepage banner and product galleries use these files:
- `logo.png` — transparent brand logo used in the header and footer.
- `cashew-brand-banner.jpeg` — full-width home-page banner; its cream, green and gold colors guide the bright theme.
- `owner\gopinath-gurav.jpeg` — owner portrait shown prominently in the contact section.
- `banners\owner-delivery-banner.jpeg` and `banners\product-range-banner.jpeg` — supplied owner/delivery and packaged-product banners displayed with the owner details.
- `products\assortment\assortment-tray.png` — customer-provided six-variety photo beside the product collection heading.
- `products\whole-cashews`, `products\premium-cashews`, `products\roasted-salted-cashews`, `products\masala-cashews`, `products\garam-masala-cashews`, `products\peri-peri-cashews`, `products\pudina-mirchi-cashews`, `products\kaju-modak`, `products\cashew-splits`, `products\cashew-pieces` — each folder contains that product's slideshow images. Replace images using the same filenames.
- `farm-processing\cashew-orchard.png`, `cashew-blossoms.png`, `cashew-fruit.png`, `cashew-processing.png` — customer-provided photos used in the farm and processing section.

Product slideshows advance automatically and include previous/next controls; they pause while hovered or focused and respect reduced-motion settings. The Kaju Modak gallery now uses the two customer-provided Modak photos, and the flavoured-cashew cards use their matching customer-provided product photos. Additional Unsplash photos are credited here: [Emma Miller](https://unsplash.com/photos/a-pile-of-cashews-sitting-on-top-of-a-wooden-table-J_glDv0TF8I), [Kischmisch](https://unsplash.com/photos/a-pile-of-cashews-sitting-on-top-of-a-table-Su__nb7MsEo), [Sahand Babali](https://unsplash.com/photos/a-pink-bowl-filled-with-cashews-on-top-of-a-yellow-table-JDJpAEaV5MQ), [Zoshua Colah](https://unsplash.com/photos/shelves-of-roasted-cashews-at-a-market-DuekXh1hrGg), [Syed Hussaini](https://unsplash.com/photos/food-on-white-ceramic-plate-KuOzz5kosgM) and [David Gabrielyan](https://unsplash.com/photos/brown-bread-on-white-ceramic-plate-iNBoy0g7GVQ). Original sample photos were also sourced from Unsplash: Emma Miller, Kischmisch, Mockup Graphics and Jenn Kosar.

## Before publishing — confirm these details
- Confirm `WHATSAPP_NUMBER` in `src/App.jsx` is your full Indian number with country code and no plus sign.
- Prices are shared with customers on WhatsApp; the order selector supports 250 g through 10 kg and custom quantities.
- Confirm delivery locations, courier charges, estimated delivery time, return/refund and payment policies.
- Add any social links you want to show in the contact section.

## WhatsApp flow
Each product's order button opens WhatsApp with the product name, selected pack size and a request to confirm price, availability and shipping. The footer map and contact location link use the supplied Google Maps location. The delivery PIN form is an enquiry helper only; it does not calculate live courier rates.

## Build for deployment
Run `npm run build`. Deploy the generated `dist` folder to Vercel, Netlify or another static host.
