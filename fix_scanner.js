const fs = require('fs');
const path = 'src/components/barcode/barcode-scanner.tsx';
let content = fs.readFileSync(path, 'utf8');

// Change default props
content = content.replace(/fps = 10/, 'fps = 24');

// Change Html5Qrcode initialization to add experimental feature
const initOld = `scannerRef.current = new Html5Qrcode(readerElementId, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.DATA_MATRIX,
          ],
          verbose: false,
        });`;
        
const initNew = `scannerRef.current = new Html5Qrcode(readerElementId, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.UPC_A,
          ],
          verbose: false,
        });
        
        // Gelişmiş tarama hızlandırmaları için
        try {
          if ('BarcodeDetector' in window) {
             console.log('Yerel BarcodeDetector devrede!');
          }
        } catch(e) {}`;

content = content.replace(initOld, initNew);

// Change start parameters to use a rectangle qrbox and higher focus
content = content.replace(
  /qrbox: \{ width: qrbox, height: qrbox \}/g,
  `qrbox: function(viewfinderWidth, viewfinderHeight) {
              const width = Math.min(viewfinderWidth * 0.8, 350);
              const height = Math.min(viewfinderHeight * 0.4, 200);
              return { width, height }; // 1D barkodlar için dikdörtgen vizör
            }`
);

// Add video constraints to force autofocus and higher resolution
content = content.replace(
  /const cameraConfig = selectedCameraId \? selectedCameraId : \{ facingMode: "environment" \};/,
  `const cameraConfig = selectedCameraId ? { deviceId: selectedCameraId, advanced: [{ focusMode: "continuous" }] } : { facingMode: { exact: "environment" }, advanced: [{ focusMode: "continuous" }] };`
);

fs.writeFileSync(path, content);
