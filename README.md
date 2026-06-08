# Starstell Payout Pipeline

Static browser prototype for running payout helper reports from CSV uploads.

## Current Features

- Upload `service_booking.csv`, `call_chat_success_data.csv`, and `astrologer.csv`.
- Run human astrologer ASKAQ follow-up incentive logic.
- Run AI ASKAQ repeat inspection.
- Preview result tables in the browser.
- Download both result tables as CSV.

## How To Run Locally

Open `index.html` in a browser.

For a local server:

```powershell
cd C:\Users\pc\Downloads\pipeline
python -m http.server 5173
```

Then open:

```text
http://localhost:5173
```

## Deploy To Vercel

This is a static app, so it can be deployed as-is.

```powershell
cd C:\Users\pc\Downloads\pipeline
vercel
```

## Important Notes

- The app runs fully inside the browser. Uploaded CSVs are not sent to a backend by this code.
- For accurate ASKAQ incentive matching, call/chat CSV must include raw `created_at`.
- Very large CSVs can be slow in the browser. If this becomes painful, the next version should use a Python backend with pandas.

## Next Useful Upgrades

- Add Puja and Dakshina report modules.
- Add validation checks from the notebook.
- Add Excel export with multiple sheets.
- Add saved presets for month, incentive base, and payout rules.
- Add a Python API backend for faster processing of large files.
