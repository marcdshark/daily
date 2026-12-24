#!/usr/bin/env bash
# Fetches Besley (SIL Open Font License), the on-screen font, from Google Fonts.
set -euo pipefail
cd "$(dirname "$0")"; mkdir -p fonts
U=https://fonts.gstatic.com/s/besley/v22/PlIhFlO1MaNwaNGWUC92IOH_mtG4f
curl -sfL "${U}YTBedNiFdGg4-AM4w.woff2" -o fonts/besley-500.woff2
curl -sfL "${U}WjGedNiFdGg4-AM4w.woff2" -o fonts/besley-600.woff2
curl -sfL "${U}VHGedNiFdGg4-AM4w.woff2" -o fonts/besley-700.woff2
curl -sfL "${U}TbGedNiFdGg4-AM4w.woff2" -o fonts/besley-800.woff2
curl -sfL "${U}R_GedNiFdGg4-AM4w.woff2" -o fonts/besley-900.woff2
