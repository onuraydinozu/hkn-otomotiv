#!/usr/bin/env bash
# HKN Portal - macOS Tek Tıkla Canlı Başlatıcı
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "HKN Portal Başlatılıyor..."

# Port 3000 kontrolü
if ! lsof -i :3000 >/dev/null 2>&1; then
    echo "Yerel Next.js sunucusu başlatılıyor..."
    cd "$DIR"
    export PATH="/Users/onuraydin/.nvm/versions/node/v24.15.0/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
    nohup npm run start > /tmp/hkn-portal-server.log 2>&1 &
    sleep 1.5
fi

# Native macOS uygulamasını aç
open "$DIR/HKN Portal.app"
